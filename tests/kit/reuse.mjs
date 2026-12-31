// Run against an unpacked, unmodified 2.5.1 Skill. Only temporary projects are written.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {appendFileSync, mkdtempSync, readdirSync, readFileSync, writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join,resolve,relative} from 'node:path'

const root=resolve(import.meta.dirname,'../..')
const build=JSON.parse(readFileSync(join(root,'.cache/serein-kit.json'),'utf8'))
const area=mkdtempSync(join(tmpdir(),'Serein-handoff-'))
const tool=dir=>(...args)=>execFileSync(process.execPath,[join(dir,'scripts/serein.mjs'),...args],
  {cwd:area,encoding:'utf8',windowsHide:true}).trim()
const previous=tool(resolve(process.argv[2]))
const current=tool(process.argv[3]?resolve(process.argv[3]):join(root,build.folder))
assert.equal(previous('version'),'2.5.1')
assert.equal(current('version'),build.version)

function snapshot(dir) {
  const files=readdirSync(dir,{recursive:true,withFileTypes:true}).filter(f=>f.isFile())
  return Object.fromEntries(files.map(entry=>{
    const file=join(entry.parentPath,entry.name)
    return [relative(dir,file),createHash('sha256').update(readFileSync(file)).digest('hex')]
  }))
}
for(const target of ['desktop','react','tauri','native'])for(const layout of ['assets','monitoring']){
  const dir=join(area,target+' '+layout)
  const native=target==='native',charts=layout==='monitoring'
  const from='2.5.1',to=native?build.nativeVersion:build.version
  const command=(cmd,...args)=>JSON.parse(current(cmd,dir,'--json',...args))
  const check=()=>JSON.parse(current('inspect',dir))
  previous('create',dir,'--target',target,'--layout',layout,'--id','harbour','--name','港湾')
  const src=join(dir,'src',native?'main.rs':'workspace.tsx')
  appendFileSync(src,'\n// Product change before upgrade\n')
  writeFileSync(join(dir,'user-prefs.json'),'{"mode":"dark"}')
  const inputs=snapshot(dir)
  const lookup=word=>JSON.parse(current('components',word,'--project',dir,'--brief','--json'))
  assert.equal(lookup('分段控制器').api.status,'available')
  assert.equal(lookup('指标卡').items[0].componentStatus,charts?'available':'optional')
  const plan=command('upgrade','--dry-run')
  assert.equal(plan.from,from)
  assert.equal(plan.to,to)
  assert.equal(plan.target,target)
  assert.equal(plan.dependencies.some(d=>d.includes('charts')),charts)
  assert.deepEqual(snapshot(dir),inputs)
  const ready=command('upgrade')
  assert.equal(ready.status,'applied')
  assert.deepEqual(ready.changes,plan.changes)
  assert.deepEqual(check(),{name:'harbour',version:to,target,...(charts?{charts:true}:{})})
  assert.equal(command('upgrade','--dry-run').status,'unchanged')
  const upgraded=snapshot(dir)
  for(const key in inputs)if(!plan.changes.includes(key.replaceAll('\\','/')))assert.equal(upgraded[key],inputs[key],key)
  appendFileSync(src,'// Product change after upgrade\n')
  const app=snapshot(dir)
  const undo=command('rollback','--dry-run')
  assert.deepEqual(snapshot(dir),app)
  assert.equal(undo.from,to)
  assert.equal(undo.to,from)
  assert.equal(command('rollback').status,'applied')
  assert.equal(check().version,from)
  const restored=snapshot(dir)
  for(const key in inputs)assert.equal(restored[key],key===relative(dir,src)?app[key]:inputs[key],key)
  console.log(target,layout,from,'→',to,'→',from,'| plan matched, original bytes and later edits preserved')
}
