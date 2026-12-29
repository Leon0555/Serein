import { validVersion, newer } from './versions.mjs'
import { join } from 'node:path'
import { createHash, randomUUID } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, lstatSync, readFileSync, writeFileSync, renameSync, existsSync } from 'node:fs'

const names=['package.json','pnpm-workspace.yaml','pnpm-lock.yaml']
const json=data=>JSON.stringify(data,null,2)+'\n'
const digest=(data,algo='sha256',enc='hex')=>createHash(algo).update(data).digest(enc)
const check=(v,msg)=>{if(!v)throw Error(msg)}
export const parts=(target,charts=false)=>['tokens','motion','ui','layouts',...(target==='desktop'?['electron']:target==='tauri'?['tauri']:[]),...(charts?['charts']:[])]
const spec=(part,version)=>'file:vendor/serein-'+part+'-'+version+'.tgz'
const under=(dir,name)=>{
  const path=join(dir,name)
  check(!existsSync(path)||lstatSync(path).isDirectory(),'Expected a real directory: '+name)
  return path
}
function text(dir,name) {
  const file=join(dir,name)
  check(lstatSync(file).isFile(),'Expected a regular file: '+name)
  return readFileSync(file,'utf8')
}
function state(dir) {
  check(lstatSync(dir).isDirectory(),'Expected a project directory')
  return Object.fromEntries(names.map(n=>[n,text(dir,n)]))
}

function verify(dir,files){
  const pkg=JSON.parse(files[names[0]])
  const {target,version,charts}=pkg.serein??{}
  check(charts===undefined||charts===true,'Invalid chart option.')
  check(['desktop','tauri','react'].includes(target)&&validVersion(version),'Expected an independent Serein project.')
  for (const adapter of ['electron','tauri','charts']) {
    check(Object.hasOwn(pkg.dependencies ?? {}, '@serein/'+adapter) === parts(target,charts).includes(adapter),
      'Project host and framework dependencies differ. Restore the original project target.')
  }
  const vendor=under(dir,'vendor')
  for(const name of parts(target,charts)){
    const ref=spec(name,version)
    const file=join(vendor,ref.slice('file:vendor/'.length))
    check(pkg.dependencies?.['@serein/'+name]===ref&&files[names[1]].split(/\r?\n/).includes("  '@serein/"+name+"': '"+ref+"'"),
      'Framework references changed for '+name+'. Review them before switching.')
    check(lstatSync(file).isFile(),'Expected a local package for '+name)
    const hash=digest(readFileSync(file),'sha512','base64')
    check(files[names[2]].includes('integrity: sha512-'+hash+', tarball: '+ref+'}'),'Locked package does not match '+name)
  }
  return pkg
}
export function readProject(dir){
  const files=state(dir)
  return {dir,files,pkg:verify(dir,files)}
}

function swap(path,data){
  const tmp=path+'.'+randomUUID()+'.tmp'
  writeFileSync(tmp,data,{flag:'wx'})
  renameSync(tmp,path)
}
// The 1.0.0 generator copied these two build files into the user's project.
// Only migrate pristine copies. Never merge changes into product code.
const stock100 = {
  'vite.config.mjs': '2beee00590c8035998a57fe8d122f5683c23b665b44becb83f91e8a0a489f652',
  'tools/portable.mjs': '99d5db2997c5ff806e4d896005c405cd897706902e61d1de467d4b7e2e36858b',
}
const original = (name,body) => digest(body.replaceAll('\r\n','\n')) === stock100[name]
function migrateBuild(dir, pkg, files, next, kit) {
  if (pkg.serein.version !== '1.0.0') return
  for (const name of Object.keys(stock100)) {
    if (!kit.map.has(name)) continue
    const desktop = name === 'tools/portable.mjs'
    if (desktop) under(dir, 'tools')
    const before = existsSync(join(dir,name)) ? text(dir,name) : ''
    const deps = ['png-to-ico','resedit']
    if (!original(name,before) || (desktop && (!pkg.devDependencies || deps.some(dep =>
      pkg.dependencies[dep] || (pkg.devDependencies[dep] && pkg.devDependencies[dep] !== kit.pkg.devDependencies[dep]))))) {
      console.warn('Preserved customized build. Review and merge manually: '+name)
      continue
    }
    if (desktop) for (const dep of deps) pkg.devDependencies[dep] = kit.pkg.devDependencies[dep]
    files[name] = before
    next[name] = kit.map.get(name).toString()
  }
}

function commit(dir,before,after){
  const changes=Object.keys(before).filter(name=>before[name]!==after[name])
  const done=[]
  try{
    for(const name of changes) {
      check(text(dir,name)===before[name],'Concurrent edit: '+name)
      swap(join(dir,name),after[name])
      done.push(name)
    }
    readProject(dir)
  }catch(err){
    for(const name of done.reverse()){
      if(text(dir,name)===after[name]) swap(join(dir,name),before[name])
    }
    throw err
  }
}
function supplementLock(folder,next,kit){
  // Re-resolve a project with its own registry dependencies offline, away from app code or hooks.
  const stage=mkdtempSync(join(folder,'lock-'))
  const data=JSON.parse(next[names[0]])
  const {dependencies,devDependencies,optionalDependencies,peerDependencies}=data
  const extra={dependencies,devDependencies,optionalDependencies,peerDependencies}
  for(const deps of Object.values(extra))for(const [name,value] of Object.entries(deps||{})){
    if(name.startsWith('@serein/'))continue
    check(typeof value==='string'&&!/[:/\\]/.test(value),'Update local or custom dependencies manually: '+name)
  }
  writeFileSync(join(stage,names[0]),json({name:'serein-lock',private:true,...extra,packageManager:kit.pkg.packageManager}))
  // Start from the verified target kit, never mix new archives and an old set of overrides.
  writeFileSync(join(stage,names[1]),next[names[1]])
  writeFileSync(join(stage,names[2]),kit.map.get(names[2]))
  mkdirSync(join(stage,'vendor'))
  for(const [file,contents] of kit.map)if(file.startsWith('vendor/'))writeFileSync(join(stage,file),contents)
  const args=['install','--offline','--ignore-scripts','--lockfile-only','--no-frozen-lockfile','--ignore-pnpmfile']
  const opts={cwd:stage,windowsHide:true,stdio:'inherit'}
  if(process.platform==='win32')execFileSync(process.env.ComSpec||'cmd.exe',['/d','/s','/c','pnpm.cmd '+args.join(' ')],opts)
  else execFileSync('pnpm',args,opts)
  const written=text(stage,names[2])
  // If adding the new kit would also move a project-owned dependency, require explicit review.
  const direct=lock=>{
    const list=new Map()
    const body=lock.split('\nimporters:\n')[1]?.split('\npackages:\n')[0]
    check(body && body.includes('  .:'),'Unexpected pnpm lockfile. Review the upgrade manually.')
    for(const [,name,entry] of body.matchAll(/^      '?([@/\w.-]+)'?:\n(?:^        specifier: .*\n)?^        version: ([^\n]+)/gm)){
      if (!name.startsWith('@serein/'))list.set(name,entry.split('(')[0])
    }
    return list
  }
  const previous=direct(next[names[2]].replaceAll('\r\n','\n'))
  const after=direct(written.replaceAll('\r\n','\n'))
  for(const [name,value] of previous)check(after.get(name)===value,'Would change a direct dependency: '+name)
  return written
}
export function upgrade({dir,pkg,files},kit){
  const {version:current,target,charts}=pkg.serein
  check(kit.pkg.serein.charts===charts && kit.pkg.serein.target===target,'An upgrade must keep the current target and chart option.')
  const version=kit.pkg.serein.version
  if(version===current){
    for(const [name,body] of kit.map)if(name.startsWith('vendor/'))
      check(readFileSync(join(dir,name)).equals(body),'Version collision. Refusing different content at '+version+'.')
    return console.log('Already using',current)
  }
  check(newer(version,current),'Select a newer kit or use rollback.')
  const next={...files}
  for(const part of parts(target,charts)){
    const key='@serein/'+part
    pkg.dependencies[key]=kit.pkg.dependencies[key]
    next[names[1]]=next[names[1]].replace(spec(part,current),spec(part,version))
  }
  migrateBuild(dir,pkg,files,next,kit)
  pkg.serein.version=version
  next[names[0]]=json(pkg)
  const store=under(dir,'.serein')
  mkdirSync(store,{recursive:true})
  // Keep custom dependencies. A stock template can use the already verified lock without running a subprocess.
  const sameDeps=['dependencies','devDependencies','optionalDependencies','peerDependencies'].every(key=>{
    const sorted=obj=>JSON.stringify(Object.entries(obj??{}).sort(([a],[b])=>a.localeCompare(b)))
    return sorted(pkg[key])===sorted(kit.pkg[key])
  })
  const stock=kit.map.get(names[1]).toString()
  check(next[names[1]].replaceAll('\r\n','\n')===stock,'Review custom workspace settings manually. No config changed.')
  check(!pkg.pnpm && pkg.packageManager===kit.pkg.packageManager,'Review custom package manager settings manually.')
  if(sameDeps) next[names[2]]=kit.map.get(names[2]).toString()
  else next[names[2]]=supplementLock(store,next,kit)
  for(const [file,data] of kit.map)if(file.startsWith('vendor/')){
    const dest=join(dir,file)
    if(existsSync(dest))check(lstatSync(dest).isFile()&&readFileSync(dest).equals(data),'Version collision: '+file)
    else writeFileSync(dest,data,{flag:'wx'})
  }
  verify(dir,next)
  const backup={before:files,expected:Object.fromEntries(Object.keys(next).map(n=>[n,digest(next[n])]))}
  const backupPath=join(store,'rollback.json')
  if(existsSync(backupPath)){
    const previous=JSON.parse(text(store,'rollback.json'))
    if(!names.every(n=>previous.expected?.[n]===digest(files[n])||previous.before?.[n]===files[n]))
      throw Error('Existing restore point diverged. Archive .serein/rollback.json before proceeding.')
  }
  swap(backupPath,json(backup))
  commit(dir,files,next)
  console.log('Serein',current,'→',version,'· run pnpm install --frozen-lockfile and pnpm build.')
}
export function rollback(dir){
  const files=state(dir)
  const {before,expected}=JSON.parse(text(under(dir,'.serein'),'rollback.json'))
  for (const name of Object.keys(stock100)) {
    if (!Object.hasOwn(before,name)) continue
    check(original(name,before[name]),'Invalid stock build restore point: '+name)
    if (name.startsWith('tools/')) under(dir,'tools')
    files[name]=text(dir,name)
  }
  for(const name of Object.keys(files)){
    check(files[name]===before[name]||digest(files[name])===expected[name],
      name+' has changed since upgrade. Review it before restoring.')
  }
  const old=verify(dir,before)
  check(JSON.parse(files[names[0]]).serein?.target === old.serein.target,
    'Restore point belongs to another host. No changes made.')
  commit(dir,files,before)
  console.log('Restored Serein',old.serein.version,'· run pnpm install --frozen-lockfile and pnpm build.')
}
