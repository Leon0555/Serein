import { createHash, randomUUID } from 'node:crypto'
import { dirname, join } from 'node:path'
import { constants, copyFileSync, linkSync, lstatSync, mkdirSync, readFileSync, readdirSync, renameSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs'

const stat=file=>lstatSync(file,{throwIfNoEntry:false})
const digest=data=>createHash('sha256').update(data).digest('hex')
const pending='.serein-pending.json'
const marker='.serein-write.lock'
const busy=()=>Object.assign(Error('另一个 Serein 操作正在写入，结束后请重试。'),{status:'busy'})
const check=(ok,msg)=>{if(!ok)throw Error(msg)}
const real=dir=>check(stat(dir)?.isDirectory(),'Expected a real directory: '+dir)

// Publish a nonempty directory atomically. A stale contender may remove only
// the exact dead owner's marker it observed, never a replacement owner's.
function owner(lock) {
  if(!stat(lock))return
  real(lock)
  const entries=readdirSync(lock)
  if(!entries.length)return
  const match=/^([1-9]\d{0,9})-[a-f0-9-]{36}$/.exec(entries[0])
  check(entries.length===1 && match,'Unexpected lock contents. Review '+lock)
  try {process.kill(Number(match[1]),0)}
  catch(e){if(e.code==='ESRCH')return entries[0]; throw busy()}
  throw busy()
}
function release(folder,name) {
  if(name)rmdirSync(join(folder,name))
  rmdirSync(folder)
}
function acquire(dir) {
  real(dir)
  const lock=join(dir,marker)
  const name=process.pid+'-'+randomUUID()
  const stage=lock+'-'+name
  mkdirSync(stage)
  try {
    mkdirSync(join(stage,name))
    if(stat(lock)){
      const stale=owner(lock)
      try{release(lock,stale)}catch{throw busy()}
    }
    try {renameSync(stage,lock)}
    catch(e){if(stat(lock))throw busy();throw e}
  } catch(e){
    release(stage,stat(join(stage,name))?name:undefined)
    throw e
  }
  return ()=>release(lock,name)
}

const managed=new Set(['package.json','pnpm-workspace.yaml','pnpm-lock.yaml','vite.config.mjs','tools/portable.mjs',
  'Cargo.toml','Cargo.lock','serein.lock','.serein/rollback.json','.serein/native-rollback.json',
  'project.json','src-tauri/tauri.conf.json','index.html','public/app.png'])
const archive=/^vendor\/serein-(tokens|motion|ui|layouts|charts|electron|tauri)-[0-9][0-9A-Za-z.+-]*\.tgz$/
const validKey=key=>typeof key==='string'&&(managed.has(key)||archive.test(key))
const hashFile=file=>{
  real(dirname(file))
  const info=stat(file)
  if(!info)return null
  check(info.isFile(),'Expected a regular file: '+file)
  return digest(readFileSync(file))
}
const temp=(file,id)=>file+'.'+id+'.tmp'
const matches=(file,hash)=>hashFile(file)===hash
export function newFile(source,dest) {
  try{linkSync(source,dest)}
  catch(e){
    if(!['EPERM','ENOTSUP','EOPNOTSUPP','EXDEV','EINVAL','ENOSYS'].includes(e.code))throw e
    copyFileSync(source,dest,constants.COPYFILE_EXCL)
  }
}
function put(file,bytes,id,expected,mode) {
  const part=temp(file,id)
  if(stat(part)){
    check(matches(part,digest(bytes)),'Temporary file changed: '+part)
  } else writeFileSync(part,bytes,{flag:'wx',mode,flush:true})
  check(matches(file,expected),'Concurrent edit: '+file)
  if(expected===null) {
    newFile(part,file) // exclusive create, even when another writer appeared
    unlinkSync(part)
  } else renameSync(part,file)
}

function readJournal(dir) {
  const path=join(dir,pending)
  if(!stat(path))return
  const invalid='恢复记录损坏，请保留现场并人工核对 '+pending
  check(stat(path).isFile(),invalid)
  const {payload,checksum}=JSON.parse(readFileSync(path,'utf8'))
  check(typeof payload==='string'&&digest(payload)===checksum,invalid)
  const {id,files}=JSON.parse(payload)
  check(/^[0-9a-f-]{36}$/.test(id)&&Array.isArray(files)&&files.length>0&&new Set(files.map(f=>f.key)).size===files.length,invalid)
  for(const {key,old,from,to,mode} of files){
    check(validKey(key)&&/^[a-f0-9]{64}$/.test(to)&&Number.isInteger(mode)&&mode>=0&&mode<=511,invalid)
    check(old===null?from===null&&(archive.test(key)||['.serein/rollback.json','.serein/native-rollback.json','public/app.png'].includes(key)):
      typeof old==='string'&&!archive.test(key)&&digest(Buffer.from(old,'base64'))===from,invalid)
  }
  return {id,files}
}

// Dry-run and execution share the same all-file conflict check. During replay
// every entry can already be back at its original bytes, even after a second exit.
function restore(dir,record,dryRun){
  const {files,id}=record
  const changes=[],conflicts=[]
  for(const {key,from,to} of files){
    const file=join(dir,key)
    try{
      const now=hashFile(file),part=hashFile(temp(file,id))
      if((part!==null&&part!==from&&part!==to)||(now!==from&&now!==to))conflicts.push(key)
      else if(now!==from)changes.push(key)
    }catch{conflicts.push(key)}
  }
  const result={action:'recover',dryRun,changes,conflicts,status:conflicts.length?'conflict':'recoverable'}
  if(conflicts.length)result.reason='检测到后续改动，未覆盖文件。请备份并核对 '+conflicts.join('、')
  if(dryRun||conflicts.length)return result
  for(const {key,old,from,to,mode} of [...files].reverse()){
    const file=join(dir,key),part=temp(file,id)
    const hash=hashFile(part)
    if(hash!==null){
      check(hash===from||hash===to,'Temporary file changed: '+part)
      unlinkSync(part)
    }
    if(matches(file,from))continue
    check(matches(file,to),'Concurrent edit: '+key)
    if(old===null)unlinkSync(file)
    else put(file,Buffer.from(old,'base64'),id,to,mode)
  }
  for(const {key,from} of files)check(matches(join(dir,key),from),'Verify recovery: '+key)
  unlinkSync(join(dir,pending))
  return {...result,status:'recovered'}
}

export function withProject(dir,write,action,dryRun,run){
  real(dir)
  const unlock=write?acquire(dir):undefined
  try{
    if(!write)owner(join(dir,marker))
    const record=readJournal(dir)
    if(action==='recover'){
      if(!record)return {action,dryRun,status:'clean',changes:[],conflicts:[]}
      return restore(dir,record,dryRun)
    }
    if(record){
      const report=restore(dir,record,true)
      const message=report.reason||'上次操作未完成。请先运行 recover <project> --dry-run --json，确认后执行 recover <project>。'
      throw Object.assign(Error(message),{status:report.status,conflicts:report.conflicts,changes:report.changes})
    }
    return run()
  }finally{unlock?.()}
}

export function applyFiles(dir,before,after,changes,verify=()=>{}) {
  if(!changes.length)return
  const id=randomUUID()
  const files=changes.map(key=>{
    check(validKey(key),'Unexpected path: '+key)
    const file=join(dir,key)
    const body=before[key]===null?null:Buffer.from(before[key])
    const from=body===null?null:digest(body)
    check(matches(file,from),'Concurrent edit: '+key)
    return {key,old:body?.toString('base64')??null,from,to:digest(after[key]),mode:body===null?0o600:stat(file).mode&0o777}
  })
  const payload=JSON.stringify({id,files})
  const path=join(dir,pending)
  const staged=temp(path,id)
  writeFileSync(staged,JSON.stringify({payload,checksum:digest(payload)}),{flag:'wx',mode:0o600,flush:true})
  check(!stat(path),'Another recovery is pending.')
  renameSync(staged,path)
  try{
    for(const {key,from,mode} of files)put(join(dir,key),after[key],id,from,mode)
    verify()
    unlinkSync(path)
  }catch(error){
    const result=restore(dir,{id,files},false)
    if(result.status==='conflict')throw Error(error.message+' · '+result.reason)
    throw error
  }
}
