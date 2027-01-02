// Run against an unpacked, unmodified previous Skill. Only temporary projects are written.
import assert from 'node:assert/strict'
import {execFileSync,spawnSync} from 'node:child_process'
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
const current=tool(join(root,build.folder))
const from=previous('version')
assert.equal(from,process.argv[3])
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
  const to=native?build.nativeVersion:build.version
  const command=(cmd,...args)=>JSON.parse(current(cmd,dir,'--json',...args))
  const check=()=>JSON.parse(current('inspect',dir))
  previous('create',dir,'--target',target,'--layout',layout,'--id','harbour','--name','港湾')
  const src=join(dir,'src',native?'main.rs':'workspace.tsx')
  appendFileSync(src,'\n// Product change before upgrade\n')
  writeFileSync(join(dir,'user-prefs.json'),'{"mode":"dark"}')
  const portable='tools/portable.mjs'
  const desktop=target==='desktop'
  if(desktop&&charts)appendFileSync(join(dir,portable),'\n// Product packaging changes\n')
  const inputs=snapshot(dir)
  const lookup=word=>JSON.parse(current('components',word,'--project',dir,'--brief','--json'))
  assert.equal(lookup('分段控制器').api.status,'available')
  assert.equal(lookup('指标卡').items[0].componentStatus,charts?'available':'optional')
  const plan=command('upgrade','--dry-run')
  assert.equal(plan.from,from)
  assert.equal(plan.to,to)
  assert.equal(plan.target,target)
  if(desktop) {
    const changed=!charts && !readFileSync(join(dir,portable)).equals(readFileSync(join(root,build.folder,'assets/desktop',portable)))
    assert.equal(plan.changes.includes(portable),changed,'Only a changed pristine script needs migration')
    if(charts)assert.ok(plan.warnings.some(text=>text.includes(portable)))
    if(changed)assert.ok(plan.warnings.some(text=>text.includes('sereinRuntimeFiles')))
  }
  if(target==='react')assert.equal(plan.warnings.some(text=>text.includes('app.items.v1')),from==='2.6.0')
  assert.equal(plan.dependencies.some(d=>d.includes('charts')),charts)
  assert.deepEqual(snapshot(dir),inputs)
  // Drop the writer between pin replacements, without throwing or cleanup.
  if(!charts){
    const stop=native?'Cargo.lock':'pnpm-lock.yaml'
    const hook=`import fs from 'node:fs'
      import {syncBuiltinESMExports} from 'node:module'
      import {basename} from 'node:path'
      const swap=fs.renameSync
      fs.renameSync=(a,b)=>{if(basename(b)==='${stop}')process.exit(73);return swap(a,b)}
      syncBuiltinESMExports()`
    const r=spawnSync(process.execPath,['--import','data:text/javascript,'+encodeURIComponent(hook),
      join(root,build.folder,'scripts/serein.mjs'),'upgrade',dir],{cwd:area,encoding:'utf8',windowsHide:true})
    assert.equal(r.status,73,r.stderr)
    assert.equal(command('recover','--dry-run').status,'recoverable')
    assert.equal(command('recover').status,'recovered')
    assert.equal(check().version,from)
    const recovered=snapshot(dir)
    for(const key in inputs)assert.equal(recovered[key],inputs[key],key)
    // Native upgrades cache the new, verified immutable library before changing pins.
    for(const key in recovered)if(!(key in inputs))
      assert.ok(native&&key.replaceAll('\\','/').startsWith('vendor/serein-native-'+to+'/'),key)
    plan.changes=command('upgrade','--dry-run').changes
    console.log(target,'interruption recovered')
  }
  const ready=command('upgrade')
  assert.equal(ready.status,'applied')
  assert.deepEqual(ready.changes,plan.changes)
  if(desktop&&!charts)assert.deepEqual(readFileSync(join(dir,portable)),readFileSync(join(root,build.folder,'assets/desktop',portable)))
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
