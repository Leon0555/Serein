import test from 'node:test'
import assert from 'node:assert/strict'
import { join, resolve, relative, dirname, sep } from 'node:path'
import { mkdtempSync, renameSync, readFileSync, writeFileSync, existsSync, appendFileSync, readdirSync, cpSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'

const root=resolve(import.meta.dirname,'../..')
const scratch=mkdtempSync(join(tmpdir(),'Serein-contract-'))
const from=(dir,key)=>readFileSync(join(dir,key),'utf8')
const json=(dir,key)=>JSON.parse(from(dir,key))
const build=json(root,'.cache/serein-kit.json')
const kit=join(scratch,'standalone skill')
cpSync(join(root,build.folder),kit,{recursive:true})
const tool=join(kit,'scripts','serein.mjs')
const runner=(script,ok,...args)=>{
  const r=spawnSync(process.execPath,[script,...args],{cwd:scratch,windowsHide:true,encoding:'utf8',timeout:25000})
  if(r.error)throw r.error
  assert.equal(r.status,ok?0:1,(r.stderr||r.stdout).slice(-1000))
  return ok?r.stdout:r.stderr
}
const good=(...args)=>runner(tool,true,...args)
const bad=(...args)=>runner(tool,false,...args)
const sha=data=>createHash('sha256').update(data).digest('hex')
function fileHashes(directory){
  return Object.fromEntries(readdirSync(directory,{recursive:true,withFileTypes:true}).filter(entry=>entry.isFile()).map(entry=>{
    const file=join(entry.parentPath,entry.name)
    return [relative(directory,file),sha(readFileSync(file))]
  }))
}
test('skill works without its repository, exact inputs and hashes travel with it',()=>{
  assert.equal(good('version').trim(),json(root,'package.json').version)
  const manifest=json(kit,'assets/index.json')
  assert.equal(from(kit,'LICENSE.md'),from(root,'LICENSE.md'))
  assert.equal(from(kit,'TRADEMARKS.md'),from(root,'TRADEMARKS.md'))
  assert.ok(!existsSync(join(kit,'references/private-use.md')))
  assert.equal(json(root,'package.json').license,'Apache-2.0')
  assert.match(from(kit,'SKILL.md'),/^license: Apache-2\.0$/m)
  assert.ok(existsSync(join(kit,'agents/openai.yaml')))
  for(const [file,digest] of Object.entries(manifest.files)){
    assert.equal(sha(readFileSync(join(kit,'assets',file))),digest,file)
  }
  for (const path of ['SKILL.md','references/react.md','references/ui.md','references/maintenance.md','references/tauri.md','references/native.md','references/browse.md','references/monitoring.md',
    ...readdirSync(join(kit,'references/tasks')).filter(f=>f.endsWith('.md')).map(f=>'references/tasks/'+f)]){
    for(const [,link] of from(kit,path).matchAll(/\]\(([^)]+)\)/g)){
      if (link.startsWith('https://') || link.startsWith('#')) continue
      const location=resolve(kit,dirname(path),link.split('#')[0])
      assert.ok(location.startsWith(kit+sep) && existsSync(location),path+' → '+link)
    }
  }
})
test('the standalone Skill and repository carry the same bilingual maintainer statement',()=>{
  const text=(dir,file)=>from(dir,file).replaceAll('\r\n','\n')
  const heading='## 维护者声明 · No Anthropic'
  const readme=text(root,'README.md')
  assert.ok(readme.includes(heading))
  const statement=readme.slice(readme.indexOf(heading)).trim()
  assert.ok(statement.includes('## Maintainer Statement · No Anthropic'))
  for(const file of ['AGENTS.md','CLAUDE.md'])assert.ok(text(root,file).includes(statement),file)
  assert.ok(text(kit,'SKILL.md').includes(statement))
  assert.ok(!text(kit,'LICENSE.md').includes('No Anthropic'))
  const note=text(root,'templates/serein-note.md').trim()
  for(const target of ['desktop','tauri','react','native']){
    for(const suffix of ['','-monitoring']){
      assert.ok(text(kit,'assets/'+target+suffix+'/README.md').includes(note))
    }
  }
  assert.ok(text(kit,'assets/library/native.md').includes(note))
})
test('portable Agent Skill creates all targets without Codex metadata or a repository',()=>{
  const plain=join(scratch,'通用 Agent Skill','serein')
  cpSync(kit,plain,{recursive:true,filter:src=>src!==join(kit,'agents')})
  assert.ok(!existsSync(join(plain,'agents')))
  const cli=join(plain,'scripts/serein.mjs')
  for(const target of ['desktop','tauri','react','native']){
    const dir=join(scratch,'standalone '+target)
    runner(cli,true,'create',dir,'--target',target,'--id','demo-'+target)
    assert.equal(JSON.parse(runner(cli,true,'inspect',dir)).version,target==='native'?build.nativeVersion:build.version)
    assert.equal(from(dir,'SEREIN-LICENSE.md'),from(plain,'LICENSE.md'))
    for(const file of ['agents','AGENTS.md','CLAUDE.md','.codex','.claude','SKILL.md']) assert.ok(!existsSync(join(dir,file)),file)
  }
})
for(const target of ['desktop','react']) test(target+' · independent manifest, portable overrides and distinct brand',()=>{
  const dir=join(scratch,'已有 空文件夹 '+target)
  mkdirSync(dir)
  good('create',dir,'--target',target,'--name','秋 & 冬 <试用>','--id','autumn-'+target,
    '--theme','nocturne','--layout','dashboard','--locale','en','--no-settings','--no-commands')
  const p=json(dir,'package.json'),config=json(dir,'project.json')
  assert.equal(p.serein.version,build.version)
  assert.equal(p.version,'0.1.0')
  assert.equal(from(dir,'SEREIN-LICENSE.md'),from(root,'LICENSE.md'))
  assert.equal(p.name,'autumn-'+target)
  assert.equal(config.locale,'en')
  assert.equal(config.theme,'nocturne')
  assert.equal(config.layout,'dashboard')
  assert.deepEqual(config.features,{settings:false,commands:false,tray:false})
  assert.match(from(dir,'index.html'),/<title>秋 &amp; 冬 &lt;试用&gt;<\/title>/)
  assert.equal(readdirSync(join(dir,'vendor')).length,target==='desktop'?5:4)
  const before=fileHashes(dir)
  const lock=from(dir,'pnpm-lock.yaml')
  assert.doesNotMatch(lock,/workspace:|link:|[A-Z]:\\|github\.com\/Leon0555|_authToken|Atelier/)
  if(target==='react'){
    assert.doesNotMatch(lock,/@serein\/electron|electron@/)
    assert.equal(existsSync(join(dir,'electron')),false)
  }
  assert.equal(JSON.parse(good('inspect',dir)).version,build.version)
  assert.match(good('upgrade',dir),/Already using/)
  assert.deepEqual(before,fileHashes(dir))
  assert.match(bad('create',dir),/empty/)
  assert.deepEqual(before,fileHashes(dir))
})
test('invalid flags, a Windows device name, traversal and a fake image never create the project',()=>{
  for(const args of [['--id','con'],['--id','../escape'],['--target','react','--tray'],['--theme','purple'],
    ['--tray','--no-settings'],['--layout','other'],['--icon',tool],['--locale','other']]){
    bad('create','rejected',...args)
    assert.equal(existsSync(join(scratch,'rejected')),false)
  }
  assert.match(bad('inspect',scratch),/package\.json/)
})
test('reject changed vendor packages, even before pnpm or the application starts',()=>{
  const dir=join(scratch,'damaged')
  good('create',dir)
  const name=readdirSync(join(dir,'vendor'))[0]
  appendFileSync(join(dir,'vendor',name),'damaged')
  assert.match(bad('inspect',dir),/Locked package/)
})
test('kit integrity checked before writing a destination',()=>{
  const broken=join(scratch,'modified skill')
  cpSync(kit,broken,{recursive:true})
  appendFileSync(join(broken,'assets/desktop/src/main.tsx'),'changed')
  assert.match(runner(join(broken,'scripts/serein.mjs'),false,'create','empty'),/Kit file changed/)
  assert.equal(existsSync(join(scratch,'empty')),false)
})
test('older project · application edits preserved, manual dependency edits protected', ()=>{
  const previous=json(root,'.cache/serein-test-kit.json')
  assert.equal(previous.version,'1.0.0')
  const oldTool=join(root,previous.folder,'scripts','serein.mjs')
  const dir=join(scratch,'upgrade')
  runner(oldTool,true,'create',dir,'--target','react','--theme','turquoise','--name','独立项目')
  const file=join(dir,'src/workspace.tsx')
  appendFileSync(file,'\n// local application change\n')
  const saved=from(dir,'src/workspace.tsx')
  const before=fileHashes(dir)
  good('upgrade',dir)
  assert.equal(JSON.parse(good('inspect',dir)).version,build.version)
  assert.equal(saved,from(dir,'src/workspace.tsx'))
  const manifest=from(dir,'package.json')
  appendFileSync(join(dir,'package.json'),'\n')
  assert.match(bad('rollback',dir),/has changed/)
  assert.equal(from(dir,'package.json'),manifest+'\n')
  writeFileSync(join(dir,'package.json'),manifest)
  good('rollback',dir)
  assert.equal(JSON.parse(good('inspect',dir)).version,previous.version)
  for(const [name,value] of Object.entries(before))assert.equal(sha(readFileSync(join(dir,name))),value,name)
  good('upgrade',dir)
  assert.equal(JSON.parse(good('inspect',dir)).version,build.version)
})

test('desktop upgrade · stock packaging follows the kit, custom builds and edits survive',()=>{
  const oldTool=join(root,json(root,'.cache/serein-test-kit.json').folder,'scripts/serein.mjs')
  const dir=join(scratch,'packaging')
  runner(oldTool,true,'create',dir,'--name','拾光')
  const file='tools/portable.mjs'
  const vite='vite.config.mjs'
  const original=fileHashes(dir)
  good('upgrade',dir)
  for (const name of [file,vite]) assert.equal(from(dir,name),from(kit,'assets/desktop/'+name))
  const updated=from(dir,file)
  assert.equal(json(dir,'package.json').devDependencies.resedit,json(kit,'assets/desktop/package.json').devDependencies.resedit)
  appendFileSync(join(dir,file),'\n// edited after upgrade\n')
  assert.match(bad('rollback',dir),/portable\.mjs has changed/)
  writeFileSync(join(dir,file),updated)
  good('rollback',dir)
  for(const [name,value] of Object.entries(original))assert.equal(sha(readFileSync(join(dir,name))),value,name)

  const custom=join(scratch,'custom build')
  runner(oldTool,true,'create',custom)
  appendFileSync(join(custom,vite),'\n// custom config\n')
  const saved=from(custom,vite)
  good('upgrade',custom)
  assert.equal(from(custom,vite),saved)
  good('rollback',custom)
  assert.equal(from(custom,vite),saved)
})

test('one PNG and display name travel with each independent app without changing its identity',()=>{
  const icon=join(root,'apps/atelier/assets/brand/app.png')
  for (const target of ['native','desktop','tauri','react']) {
    const dir=join(scratch,'brand '+target)
    good('create',dir,'--target',target,'--name','雾岸 & Pine','--id','mist-bay','--theme','ocean','--icon',icon)
    assert.deepEqual(readFileSync(join(dir,'public/app.png')),readFileSync(icon))
    assert.equal(json(dir,'project.json').name,'雾岸 & Pine')
    assert.equal(json(dir,'project.json').theme,'ocean')
    assert.equal(JSON.parse(good('inspect',dir)).name,'mist-bay')
  }
  const broken=join(scratch,'truncated.png')
  writeFileSync(broken,readFileSync(icon).subarray(0,40))
  const dest=join(scratch,'invalid brand')
  assert.match(bad('create',dest,'--target','native','--icon',broken),/PNG/)
  assert.equal(existsSync(dest),false)
})

test('brand previews and synchronizes the displayed name, icon and theme without editing identity, preferences or business files',()=>{
  const icon=join(root,'apps/atelier/assets/brand/app.png')
  for(const target of ['desktop','tauri','react','native']){
    const dir=join(scratch,'rename '+target)
    good('create',dir,'--target',target,'--id','harbour','--name','旧港')
    writeFileSync(join(dir,'my-settings.json'),'{"mode":"dark"}')
    const before=fileHashes(dir)
    const args=['brand',dir,'--name','潮汐 & <灯塔>','--theme','iris','--icon',icon,'--json']
    const plan=JSON.parse(good(...args,'--dry-run'))
    assert.equal(plan.id,'harbour')
    assert.equal(plan.target,target)
    assert.ok(plan.changes.includes('project.json'))
    assert.deepEqual(fileHashes(dir),before)
    const result=JSON.parse(good(...args))
    assert.deepEqual(result.changes,plan.changes)
    const after=fileHashes(dir)
    for(const [key,value] of Object.entries(before)){
      if(!plan.changes.includes(key.split(sep).join('/')))assert.equal(after[key],value,key)
    }
    assert.equal(JSON.parse(good('inspect',dir)).name,'harbour')
    assert.equal(json(dir,'project.json').name,'潮汐 & <灯塔>')
    assert.equal(json(dir,'project.json').theme,'iris')
    assert.equal(after[join('public','app.png')],sha(readFileSync(icon)))
    if(target!=='native')assert.match(from(dir,'index.html'),/<title>潮汐 &amp; &lt;灯塔&gt;<\/title>/)
    if(['desktop','tauri'].includes(target))assert.equal(json(dir,'package.json').productName,'潮汐 & <灯塔>')
    if(target==='tauri'){
      const conf=json(dir,'src-tauri/tauri.conf.json')
      assert.equal(conf.identifier,'local.serein.harbour')
      assert.equal(conf.productName,'潮汐 & <灯塔>')
      assert.equal(conf.app.windows[0].title,'潮汐 & <灯塔>')
    }
    const check=JSON.parse(good('brand',dir,'--json'))
    assert.deepEqual(check.issues,[])
    assert.deepEqual(JSON.parse(good(...args)).changes,[])
    assert.deepEqual(fileHashes(dir),after)
  }
})

test('maintenance preflight is read-only through conflicts, upgrade, a later rename and rollback',()=>{
  const oldTool=join(root,json(root,'.cache/serein-test-kit.json').folder,'scripts/serein.mjs')
  const dir=join(scratch,'计划和还原')
  runner(oldTool,true,'create',dir,'--id','north','--name','北岸')
  const check=cmd=>JSON.parse(good(cmd,dir,'--dry-run','--json'))
  const before=fileHashes(dir)
  const plan=check('upgrade')
  assert.equal(plan.status,'ready')
  assert.equal(plan.from,'1.0.0')
  assert.equal(plan.to,build.version)
  assert.equal(plan.target,'desktop')
  assert.ok(plan.dependencies.includes('@serein/electron'))
  assert.ok(plan.dependencies.includes('resedit'))
  for(const name of ['package.json','pnpm-lock.yaml','tools/portable.mjs','.serein/rollback.json'])
    assert.ok(plan.changes.includes(name),name)
  assert.equal(existsSync(join(dir,'.serein')),false)
  assert.deepEqual(fileHashes(dir),before)
  const nextArchive=plan.changes.filter(n=>n.startsWith('vendor/')).at(-1)
  const blocked=join(scratch,'collision')
  cpSync(dir,blocked,{recursive:true})
  writeFileSync(join(blocked,nextArchive),'bespoke archive')
  const custom=fileHashes(blocked)
  for(const flags of [['--dry-run'],[]]){
    const conflict=spawnSync(process.execPath,[tool,'upgrade',blocked,'--json',...flags],{encoding:'utf8',windowsHide:true})
    assert.equal(conflict.status,1)
    const report=JSON.parse(conflict.stdout)
    assert.equal(report.status,'blocked')
    assert.ok(report.reason.includes(nextArchive))
    assert.deepEqual(fileHashes(blocked),custom)
    assert.equal(existsSync(join(blocked,'.serein')),false)
  }
  const applied=JSON.parse(good('upgrade',dir,'--json'))
  assert.deepEqual(applied.changes,plan.changes)
  assert.equal(applied.status,'applied')
  assert.equal(check('upgrade').status,'unchanged')
  good('brand',dir,'--name','南岸','--theme','ocean')
  const snapshot=fileHashes(dir)
  const revert=check('rollback')
  assert.equal(revert.from,build.version)
  assert.equal(revert.to,'1.0.0')
  assert.deepEqual(fileHashes(dir),snapshot)
  assert.equal(JSON.parse(good('rollback',dir,'--json')).status,'applied')
  assert.equal(json(dir,'package.json').productName,'南岸')
  assert.equal(json(dir,'project.json').theme,'ocean')
  assert.equal(json(dir,'package.json').name,'north')
  assert.equal(json(dir,'package.json').serein.version,'1.0.0')
  assert.match(bad('rollback',dir,'--dry-run'),/No matching/)
  assert.equal(check('upgrade').status,'ready')
})

test('version check separates a future recovery point from a verified rollback and a blocked one',()=>{
  const dir=join(scratch,'recovery')
  const previous=join(root,json(root,'.cache/serein-test-kit.json').folder,'scripts/serein.mjs')
  runner(previous,true,'create',dir,'--target','react')
  const preflight=()=>JSON.parse(good('upgrade',dir,'--json','--dry-run'))
  assert.deepEqual(preflight().rollback,{status:'after-upgrade',to:'1.0.0'})
  good('upgrade',dir)
  assert.deepEqual(preflight().rollback,{status:'ready',to:'1.0.0'})
  appendFileSync(join(dir,'package.json'),'\n')
  const changed=fileHashes(dir)
  const report=preflight()
  assert.equal(report.status,'unchanged')
  assert.equal(report.rollback.status,'blocked')
  assert.match(report.rollback.reason,/package.json/)
  assert.deepEqual(fileHashes(dir),changed)
})

test('brand diagnoses divergent titles and a missing icon without resetting a custom Tauri identifier',()=>{
  const dir=join(scratch,'tauri brand review')
  good('create',dir,'--target','tauri','--name','清川','--id','clear-water')
  const file='src-tauri/tauri.conf.json'
  const config=json(dir,file)
  config.identifier='org.example.product'
  config.app.windows[0].title='Old name'
  config.app.windows.push({label:'tools',title:'工具'})
  writeFileSync(join(dir,file),JSON.stringify(config))
  const asset=join(dir,'public/app.png'),original=join(dir,'public/saved.png')
  renameSync(asset,original)
  const before=fileHashes(dir)
  const report=JSON.parse(good('brand',dir,'--json'))
  assert.equal(report.issues.length,2)
  assert.match(report.issues.join(' '),/app.png/)
  assert.match(report.issues.join(' '),/标题/)
  assert.deepEqual(fileHashes(dir),before)
  good('brand',dir,'--name','清川','--icon',original)
  assert.deepEqual(JSON.parse(good('brand',dir,'--json')).issues,[])
  const after=json(dir,file)
  assert.equal(after.identifier,config.identifier)
  assert.deepEqual(after.app.windows[1],config.app.windows[1])
  assert.equal(after.app.windows[0].title,'清川')
  assert.deepEqual(readFileSync(asset),readFileSync(original))
})

test('an interrupted upgrade restores the original files and the previous recovery point',()=>{
  const dir=join(scratch,'interrupted')
  const previous=join(root,json(root,'.cache/serein-test-kit.json').folder,'scripts/serein.mjs')
  runner(previous,true,'create',dir,'--target','react')
  // A test-only child simulates a sharing violation after package.json has been replaced.
  const fault=`import fs from 'node:fs'
    import {syncBuiltinESMExports} from 'node:module'
    import {basename} from 'node:path'
    const rename=fs.renameSync
    fs.renameSync=function(from,to) {
      if(basename(to)==='pnpm-lock.yaml')throw Error('simulated file in use')
      return rename(from,to)
    }
    syncBuiltinESMExports()`
  function interrupted(){
    const snapshot=fileHashes(dir)
    const out=spawnSync(process.execPath,['--import','data:text/javascript,'+encodeURIComponent(fault),
      tool,'upgrade',dir,'--json'],{cwd:scratch,encoding:'utf8',windowsHide:true})
    assert.equal(out.status,1)
    assert.match(JSON.parse(out.stdout).reason,/simulated file in use/)
    assert.deepEqual(fileHashes(dir),snapshot)
    assert.equal(JSON.parse(good('inspect',dir)).version,'1.0.0')
  }
  interrupted()
  good('upgrade',dir)
  good('rollback',dir)
  interrupted()
})

test('brand inspection is byte-for-byte read-only, including untrimmed existing names',()=>{
  const dir=join(scratch,'whitespace brand')
  good('create',dir,'--target','desktop','--id','winter-port')
  const name='  冬港  '
  const config={...json(dir,'project.json'),name}
  writeFileSync(join(dir,'project.json'),JSON.stringify(config,null,'\t').replaceAll('\n','\r\n')+'\r\n')
  const before=fileHashes(dir)
  good('brand',dir)
  assert.deepEqual(fileHashes(dir),before)
  for(const flags of [['--json'],['--dry-run','--json']]){
    const report=JSON.parse(good('brand',dir,...flags))
    assert.deepEqual(report.changes,[])
    assert.equal(report.name,name)
    assert.ok(report.issues.length)
    assert.deepEqual(fileHashes(dir),before)
  }
  good('brand',dir,'--theme','ocean')
  assert.equal(json(dir,'project.json').name,name)
  good('brand',dir,'--name',name)
  assert.equal(json(dir,'project.json').name,name.trim())
})

test('broken lock syntax, importer, resolution or snapshot blocks inspection and upgrade without writes',()=>{
  const dir=join(scratch,'bad lock')
  good('create',dir,'--target','react')
  const raw=from(dir,'pnpm-lock.yaml')
  for(const text of [
    raw.replace('importers:','importers: ['),
    raw.replace('specifier: file:vendor/serein-tokens-','specifier: file:vendor/different-'),
    raw.replace('resolution: {integrity: sha512-','invalid-field: {integrity: sha512-').replace(/(serein-tokens-[^\n]*tgz':\r?\n    )resolution:/,'$1typo:'),
    raw.replace('snapshots:','unrelated:'),
  ]){
    assert.notEqual(text,raw)
    writeFileSync(join(dir,'pnpm-lock.yaml'),text)
    const before=fileHashes(dir)
    assert.match(bad('inspect',dir),/pnpm-lock|Locked package/)
    for(const flags of [['--dry-run'],[]])bad('upgrade',dir,...flags)
    assert.deepEqual(fileHashes(dir),before)
  }
})
test('broken lock in a restore point blocks both rollback paths and reports why',()=>{
  const dir=join(scratch,'bad restore')
  const previous=join(root,json(root,'.cache/serein-test-kit.json').folder,'scripts/serein.mjs')
  runner(previous,true,'create',dir,'--target','react')
  good('upgrade',dir)
  const history='.serein/rollback.json'
  const state=json(dir,history)
  state.before['pnpm-lock.yaml']=state.before['pnpm-lock.yaml'].replace('importers:','importers: [')
  writeFileSync(join(dir,history),JSON.stringify(state))
  const before=fileHashes(dir)
  const report=JSON.parse(good('upgrade',dir,'--json','--dry-run'))
  assert.equal(report.rollback.status,'blocked')
  assert.match(report.rollback.reason,/pnpm-lock\.yaml/)
  assert.match(bad('rollback',dir,'--dry-run'),/pnpm-lock\.yaml/)
  assert.match(bad('rollback',dir),/pnpm-lock\.yaml/)
  assert.deepEqual(fileHashes(dir),before)
})
test('extended JSON keeps exact large numeric identifiers through a brand edit',()=>{
  const dir=join(scratch,'integer identity')
  good('create',dir,'--target','tauri')
  const names=['project.json','package.json','src-tauri/tauri.conf.json']
  for(const name of names)writeFileSync(join(dir,name),from(dir,name).replace('{','{"externalId":9007199254740993,'))
  const before=fileHashes(dir)
  good('brand',dir,'--name','远帆','--dry-run')
  assert.deepEqual(fileHashes(dir),before)
  good('brand',dir,'--name','远帆')
  for(const name of names)assert.match(from(dir,name),/"externalId":\s*9007199254740993\b/)
})
