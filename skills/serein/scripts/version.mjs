import { validVersion, newer } from './versions.mjs'
import { join } from 'node:path'
import { applyFiles, planSwitch, readHistory, readEditableJSON } from './changes.mjs'
import { tmpdir } from 'node:os'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, lstatSync, readFileSync, writeFileSync, rmSync, existsSync } from 'node:fs'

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

// The portable Skill carries the pinned ESM distribution and license.
const bundled = new URL('./vendor/js-yaml.mjs',import.meta.url)
const {load,JSON_SCHEMA} = await import(existsSync(bundled)?bundled.href:'js-yaml')
function readLock(text) {
  let lock
  try { lock=load(text,{schema:JSON_SCHEMA}) }
  catch { throw Error('Invalid pnpm-lock.yaml syntax. Restore a valid lockfile before continuing.') }
  const record=value=>value&&typeof value==='object'&&!Array.isArray(value)
  check(lock?.lockfileVersion==='9.0' && record(lock.importers?.['.']?.dependencies) &&
    record(lock.packages) && record(lock.snapshots) && record(lock.overrides),
    'Unexpected pnpm-lock.yaml structure. Check the importer, packages, snapshots and overrides.')
  return lock
}
function verify(dir,files,incoming={}){
  const pkg=readEditableJSON(files[names[0]])
  const lock=readLock(files[names[2]])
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
    const body=incoming[ref.slice(5)]
    check(body||lstatSync(file).isFile(),'Expected a local package for '+name)
    const hash=digest(body??readFileSync(file),'sha512','base64')
    const id='@serein/'+name
    const specifier=lock.importers['.'].dependencies[id]
    const resolved=lock.packages[id+'@'+ref]?.resolution
    const pinned=specifier?.version
    check(lock.overrides[id]===ref && specifier?.specifier===ref && typeof pinned==='string' &&
      (pinned===ref || pinned.startsWith(ref+'(')) && lock.snapshots[id+'@'+pinned] &&
      resolved?.tarball===ref && resolved.integrity==='sha512-'+hash,
      'Locked package does not match '+ref.slice(5)+' in pnpm-lock.yaml')
  }
  return pkg
}
export function readProject(dir){
  const files=state(dir)
  return {dir,files,pkg:verify(dir,files)}
}

// Only migrate exact stock files from known releases. The same allowlist
// protects rollback, including edits made after an upgrade.
const stock = {
  'vite.config.mjs': ['2beee00590c8035998a57fe8d122f5683c23b665b44becb83f91e8a0a489f652'],
  'tools/portable.mjs': [
    '99d5db2997c5ff806e4d896005c405cd897706902e61d1de467d4b7e2e36858b', // 1.0.0
    '455d0088c5e26dd7b11e618f71a7fb23303aff5baf85d1753a8ce4a94a617841', // 2.6.0
  ],
}
const original = (name,body) => stock[name].includes(digest(body.replaceAll('\r\n','\n')))
function migrateBuild(dir, pkg, files, next, kit, plan) {
  for (const name of Object.keys(stock)) {
    if (!kit.map.has(name)) continue
    const desktop = name === 'tools/portable.mjs'
    if (!desktop && pkg.serein.version !== '1.0.0') continue
    if (desktop) under(dir, 'tools')
    const before = existsSync(join(dir,name)) ? text(dir,name) : ''
    if (before === kit.map.get(name).toString()) continue
    const deps = ['png-to-ico','resedit']
    if (!original(name,before) || (desktop && (!pkg.devDependencies?.typescript || deps.some(dep =>
      pkg.dependencies[dep] || (pkg.devDependencies[dep] && pkg.devDependencies[dep] !== kit.pkg.devDependencies[dep]))))) {
      plan.warnings.push('Preserved customized build. Review and merge manually: '+name)
      continue
    }
    if (desktop) plan.warnings.push('打包只收集主进程入口和静态依赖。请将通过路径加载的资源列入 package.json 的 sereinRuntimeFiles，并在工程外试运行。')
    if (desktop) for (const dep of deps) {
      if(pkg.devDependencies[dep]!==kit.pkg.devDependencies[dep])plan.dependencies.push(dep)
      pkg.devDependencies[dep] = kit.pkg.devDependencies[dep]
    }
    files[name] = before
    next[name] = kit.map.get(name).toString()
  }
}

// Resolve in an isolated, temporary folder. Preflight never creates a project cache.
function supplementLock(next,kit,online){
  const stage=mkdtempSync(join(tmpdir(),'serein-lock-'))
  try {return resolveLock(stage,next,kit,online)}
  finally {rmSync(stage,{recursive:true,force:true})}
}
function resolveLock(stage,next,kit,online){
  const data=JSON.parse(next[names[0]])
  const {dependencies,devDependencies,optionalDependencies,peerDependencies}=data
  const extra={dependencies,devDependencies,optionalDependencies,peerDependencies}
  for(const deps of Object.values(extra))for(const [name,value] of Object.entries(deps||{})){
    if(name.startsWith('@serein/')&&value===kit.pkg.dependencies[name])continue
    check(typeof value==='string'&&!/[:/\\]/.test(value),'Update local or custom dependencies manually: '+name)
  }
  writeFileSync(join(stage,names[0]),json({name:'serein-lock',private:true,...extra,packageManager:kit.pkg.packageManager}))
  // Start from the verified target kit, never mix new archives and an old set of overrides.
  writeFileSync(join(stage,names[1]),next[names[1]])
  writeFileSync(join(stage,names[2]),kit.map.get(names[2]))
  mkdirSync(join(stage,'vendor'))
  for(const [file,contents] of kit.map)if(file.startsWith('vendor/'))writeFileSync(join(stage,file),contents)
  const args=['install',online?'--prefer-offline':'--offline','--ignore-scripts','--lockfile-only','--no-frozen-lockfile','--ignore-pnpmfile']
  const opts={cwd:stage,windowsHide:true,stdio:'pipe'}
  try {
    if(process.platform==='win32')execFileSync(process.env.ComSpec||'cmd.exe',['/d','/s','/c','pnpm.cmd '+args.join(' ')],opts)
    else execFileSync('pnpm',args,opts)
  } catch(err) {
    // Registry diagnostics can contain credentials. Only emit the code and
    // public dependency names already present in the consumer's manifest.
    const log=String(err.stdout??'')+' '+String(err.stderr??'')
    const code=log.match(/\bERR_PNPM_[A-Z0-9_]+\b/)?.[0]??(err.code==='ENOENT'?'PNPM_NOT_FOUND':'PNPM_RESOLUTION_FAILED')
    const names=Object.entries(extra).flatMap(([group,deps])=>Object.keys(deps??{}).filter(name=>
      !name.startsWith('@serein/')&&/^(@[\w.-]+\/)?[\w.-]+$/.test(name)&&
      (log.includes(name)||deps[name]!==kit.pkg[group]?.[name])))
    const hint=online?'检查 pnpm 版本、源和网络。':'确认 pnpm 已安装并预热离线缓存。经授权后可使用 upgrade <project> --dry-run --allow-network 重试。'
    throw Object.assign(Error(code+' · '+(names.length?'请核对 '+names.slice(0,8).join('、')+' · ':'')+hint),{diagnostic:code})
  }
  const written=text(stage,names[2])
  // If adding the new kit would also move a project-owned dependency, require explicit review.
  const direct=raw=>{
    const importer=readLock(raw).importers['.']
    const list=new Map()
    for(const entries of [importer.dependencies,importer.devDependencies,importer.optionalDependencies]){
      for(const [name,entry] of Object.entries(entries??{})){
        if(!name.startsWith('@serein/'))list.set(name,entry.version.split('(')[0])
      }
    }
    return list
  }
  const previous=direct(next[names[2]])
  const after=direct(written.replaceAll('\r\n','\n'))
  for(const [name,value] of previous)check(after.get(name)===value,'Would change a direct dependency: '+name)
  return written
}
// A display-name change is independent of dependencies. Compare against the exact
// original bytes after substituting only the managed field. All other edits block.
function retainedName(current, previous, expected) {
  const old=readEditableJSON(previous), now=readEditableJSON(current)
  if(!old.productName || typeof now.productName!=='string' || now.productName===old.productName || json(now)!==current)return
  const restored=json({...now,productName:old.productName})
  if(digest(restored)===expected || restored===previous)return now.productName
}

export function upgrade({dir,pkg,files},kit,dryRun=false,online=false){
  const {version:current,target,charts}=pkg.serein
  check(kit.pkg.serein.charts===charts && kit.pkg.serein.target===target,'An upgrade must keep the current target and chart option.')
  const version=kit.pkg.serein.version
  const deps=parts(target,charts).map(part=>'@serein/'+part)
  const plan=planSwitch('upgrade',target,current,version,deps,dryRun)
  if(version===current){
    for(const [name,body] of kit.map)if(name.startsWith('vendor/'))
      check(readFileSync(join(dir,name)).equals(body),'Version collision. Refusing different content at '+version+': '+name)
    return plan
  }
  check(newer(version,current),'Select a newer kit or use rollback.')
  const next={...files}
  for(const part of parts(target,charts)){
    const key='@serein/'+part
    pkg.dependencies[key]=kit.pkg.dependencies[key]
    next[names[1]]=next[names[1]].replace(spec(part,current),spec(part,version))
  }
  if(target==='react' && newer('2.6.1',current))
    plan.warnings.push('保留 Web 业务源码。若仍使用 app.items.v1 或 app.preferences.v1，请先核对旧数据归属，再参照新模板迁移。')
  migrateBuild(dir,pkg,files,next,kit,plan)
  pkg.serein.version=version
  next[names[0]]=json(pkg)
  const history=readHistory(dir,plan)
  if(history!==null){
    const {before,expected}=JSON.parse(history)
    if(!names.every(n=>expected?.[n]===digest(files[n])||before?.[n]===files[n]||
      (n==='package.json'&&before?.[n]&&retainedName(files[n],before[n],expected?.[n]))))
      throw Error('Existing restore point diverged. Archive '+plan.restorePoint+' before proceeding.')
  }
  // A stock template uses the verified lock, without starting a subprocess.
  const sameDeps=['dependencies','devDependencies','optionalDependencies','peerDependencies'].every(key=>{
    const sorted=obj=>JSON.stringify(Object.entries(obj??{}).sort(([a],[b])=>a.localeCompare(b)))
    return sorted(pkg[key])===sorted(kit.pkg[key])
  })
  const stock=kit.map.get(names[1]).toString()
  check(next[names[1]].replaceAll('\r\n','\n')===stock,'Review custom workspace settings manually: pnpm-workspace.yaml. No config changed.')
  check(!pkg.pnpm && pkg.packageManager===kit.pkg.packageManager,'Review custom package manager settings manually: package.json.')
  if(sameDeps) next[names[2]]=kit.map.get(names[2]).toString()
  else {
    plan.warnings.push('含额外依赖。已在临时目录'+(online?'允许联网':'离线')+'解析，保留原有直接依赖版本。')
    next[names[2]]=supplementLock(next,kit,online)
  }
  const backup={before:{...files},expected:Object.fromEntries(Object.keys(next).map(n=>[n,digest(next[n])]))}
  // Check every incoming archive before touching the destination.
  const incoming={}
  for(const [file,data] of kit.map)if(file.startsWith('vendor/')){
    const dest=join(dir,file),stat=lstatSync(dest,{throwIfNoEntry:false})
    if(stat)check(stat.isFile()&&readFileSync(dest).equals(data),'Version collision: '+file)
    else incoming[file]=data
  }
  verify(dir,next,incoming)
  const edits=Object.keys(files).filter(key=>files[key]!==next[key])
  plan.changes=[...Object.keys(incoming),plan.restorePoint,...edits]
  if(dryRun)return plan
  mkdirSync(under(dir,'.serein'),{recursive:true})
  for(const key of Object.keys(incoming))files[key]=null
  files[plan.restorePoint]=history
  applyFiles(dir,files,{...next,...incoming,[plan.restorePoint]:json(backup)},plan.changes,()=>readProject(dir))
  plan.status='applied'
  return plan
}

export function rollback(dir,dryRun=false){
  const {files,pkg}=readProject(dir)
  const {target,version,charts}=pkg.serein
  const plan=planSwitch('rollback',target,version,undefined,parts(target,charts).map(part=>'@serein/'+part),dryRun)
  const {before,expected}=JSON.parse(readHistory(dir,plan))
  for(const name of Object.keys(stock)) {
    if(!Object.hasOwn(before,name))continue
    check(original(name,before[name]),'Invalid stock build restore point: '+name)
    if(name.startsWith('tools/'))under(dir,'tools')
    files[name]=text(dir,name)
  }
  const retained=retainedName(files[names[0]],before[names[0]],expected[names[0]])
  for(const name of Object.keys(files)){
    check(files[name]===before[name]||digest(files[name])===expected[name]||(name===names[0]&&retained),
      name+' has changed since upgrade. Review it before restoring.')
  }
  const old=verify(dir,before)
  check(target===old.serein.target && charts===old.serein.charts,
    'Restore point belongs to another host or chart configuration. No changes made.')
  check(newer(version,old.serein.version),'No matching upgrade to roll back.')
  if(retained){
    before[names[0]]=json({...old,productName:retained})
    plan.warnings.push('保留升级后修改的应用名称。')
  }
  for(const name of ['png-to-ico','resedit'])
    if(pkg.devDependencies?.[name]!==old.devDependencies?.[name])plan.dependencies.push(name)
  plan.to=old.serein.version
  plan.changes=Object.keys(files).filter(name=>files[name]!==before[name])
  if(dryRun)return plan
  applyFiles(dir,files,before,plan.changes,()=>readProject(dir))
  plan.status='applied'
  return plan
}
