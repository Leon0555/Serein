import { randomUUID } from 'node:crypto'
import { dirname,join } from 'node:path'
import { lstatSync,readFileSync,renameSync,writeFileSync,unlinkSync } from 'node:fs'

// Replace generated files, or create new ones exclusively when before[key] is null. Only undo writes still owned by this operation.
export function applyFiles(dir,before,after,changes,verify=()=>{}) {
  const done=[]
  function unchanged(file,expected) {
    return lstatSync(dirname(file)).isDirectory() && lstatSync(file).isFile()
      && readFileSync(file).equals(Buffer.from(expected))
  }
  function swap(file,body) {
    const tmp=file+'.'+randomUUID()+'.tmp'
    writeFileSync(tmp,body,{flag:'wx'})
    try{renameSync(tmp,file)}catch(e){unlinkSync(tmp); throw e}
  }
  try {
    for(const key of changes) {
      const file=join(dir,key)
      if(before[key]===null) {
        if(!lstatSync(dirname(file)).isDirectory())throw Error('Check directory: '+key)
        writeFileSync(file,after[key],{flag:'wx'})
      } else {
        if(!unchanged(file,before[key]))throw Error('Concurrent edit: '+key)
        swap(file,after[key])
      }
      done.push(key)
    }
    verify()
  } catch(err) {
    for(const key of done.reverse()) {
      const file=join(dir,key)
      if(unchanged(file,after[key])) {
        if(before[key]===null)unlinkSync(file)
        else swap(file,before[key])
      }
    }
    throw err
  }
}

// The plan names only files owned by this switch. Dry runs stop before mkdir,
// staging a library or replacing the single recovery point.
export function planSwitch(action, target, from, to, dependencies, dryRun) {
  return {action,target,from,to,dryRun,status:from===to?'unchanged':'ready',
    dependencies:from===to?[]:dependencies,changes:[],warnings:[],
    restorePoint:target==='native'?'.serein/native-rollback.json':'.serein/rollback.json'}
}

export function recoveryStatus(plan,preview) {
  if(plan.status!=='unchanged')return {status:plan.dryRun?'after-upgrade':'ready',to:plan.from}
  try {return {status:'ready',to:preview().to}}
  catch(error) {
    if(error.message.startsWith('No matching'))return {status:'none'}
    return {status:'blocked',reason:error.message}
  }
}

export function describeSwitch(plan) {
  const {from,to,target,status,dependencies,changes,warnings,restorePoint}=plan
  if(status==='unchanged'){
    const undo=plan.rollback
    const summary=undo.status==='ready'?'可回退至 '+undo.to:undo.status==='blocked'?'回退需先处理冲突。'+undo.reason:'没有可用的回退记录。'
    return 'Already using '+from+' · '+target+'。没有文件需要修改。\n'+summary
  }
  const lines=[target+' · '+from+' → '+to+' · '+(status==='ready'?'预检通过，未写入项目':'已切换'),
    '依赖 '+dependencies.join('、'), '改动文件',...changes.map(name=>'  '+name),
    (plan.action==='upgrade'?'回退记录 ':'还原依据 ')+restorePoint, ...warnings]
  if(plan.rollback)lines.push((status==='ready'?'升级后可回退至 ':'可回退至 ')+plan.rollback.to+'，请保留旧依赖和回退记录。')
  if(status==='applied')lines.push(target==='native'?'请运行 cargo build --locked。':'请运行 pnpm install --frozen-lockfile 和 pnpm build。')
  return lines.join('\n')
}

export function readHistory(dir,plan) {
  const file=join(dir,plan.restorePoint)
  const folder=lstatSync(dirname(file),{throwIfNoEntry:false})
  if(folder && !folder.isDirectory())throw Error('Expected a real directory: .serein')
  const stat=folder && lstatSync(file,{throwIfNoEntry:false})
  if(!stat) {
    if(plan.action==='rollback')throw Error('No matching upgrade to roll back: '+plan.restorePoint)
    return null
  }
  if(!stat.isFile())throw Error('Expected a regular file: '+plan.restorePoint)
  if(plan.action==='upgrade')plan.warnings.push('本次升级会替换上一次的回退记录。')
  return readFileSync(file,'utf8')
}
