import test from 'node:test'
import assert from 'node:assert/strict'
import { join, resolve, relative, dirname, sep } from 'node:path'
import { mkdtempSync, readFileSync, writeFileSync, existsSync, appendFileSync, readdirSync, cpSync, mkdirSync } from 'node:fs'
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
  for (const path of ['SKILL.md','references/react.md','references/ui.md','references/maintenance.md','references/tauri.md','references/native.md','references/browse.md','references/monitoring.md']){
    for(const [,link] of from(kit,path).matchAll(/\]\(([^)]+)\)/g)){
      if (link.startsWith('https://') || link.startsWith('#')) continue
      const location=resolve(kit,dirname(path),link.split('#')[0])
      assert.ok(location.startsWith(kit+sep) && existsSync(location),path+' → '+link)
    }
  }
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
