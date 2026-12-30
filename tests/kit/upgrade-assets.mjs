// Pass the path to the previous release's scripts/serein.mjs. Never operate on a user project.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { appendFileSync, mkdtempSync, readFileSync, readdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { createHash } from 'node:crypto'

const root=resolve(import.meta.dirname,'../..')
const kit=JSON.parse(readFileSync(join(root,'.cache/serein-kit.json'),'utf8'))
const area=mkdtempSync(join(tmpdir(),'Serein-compat-'))
const cli=tool=>(...args)=>execFileSync(process.execPath,[tool,...args],{cwd:area,encoding:'utf8',windowsHide:true}).trim()
const previous=cli(resolve(process.argv[2]))
const current=cli(join(root,kit.folder,'scripts/serein.mjs'))
assert.equal(previous('version'),'2.1.0')

function fingerprint(dir) {
  const hash=createHash('sha256')
  for (const name of readdirSync(dir,{recursive:true,withFileTypes:true}).filter(f=>f.isFile()).map(f=>join(f.parentPath,f.name)).sort())
    hash.update(name).update(readFileSync(name))
  return hash.digest('hex')
}
for(const target of ['react','desktop','tauri','native']){
  const dir=join(area,target)
  previous('create',dir,'--layout','assets','--target',target,'--name','旧素材库','--theme','ocean')
  const native=target==='native'
  const src=join(dir,'src')
  appendFileSync(join(src,native?'assets.rs':'workspace.tsx'),'\n// local business change\n')
  const business=fingerprint(src)
  const state=()=>JSON.parse(current('inspect',dir))
  const old=state()
  assert.equal(old.version,'2.1.0')
  const pins=(native?['Cargo.toml','Cargo.lock','serein.lock']:['package.json','project.json','pnpm-lock.yaml','pnpm-workspace.yaml']).map(file=>join(dir,file))
  const original=pins.map(file=>readFileSync(file))
  const lookup=(...args)=>JSON.parse(current('components',...args,'--project',dir,'--json'))
  const before=fingerprint(dir)
  const grid=lookup('给旧项目增加批量操作').items[0]
  assert.equal(grid.symbol,'DataGrid')
  assert.equal(grid.componentStatus,'available')
  assert.equal(grid.exampleStatus,'upgrade-required')
  const prefs=lookup('设置卡片')
  assert.equal(prefs.items[0].componentStatus,'unverified')
  assert.equal(prefs.items[0].exampleStatus,'unverified')
  assert.match(prefs.note,/inspect/)
  assert.equal(lookup('开关和自动保存').starter,undefined)
  const tools=lookup('批量操作')
  assert.equal(tools.items[0].componentStatus,'upgrade-required')
  assert.match(tools.note,/数据表格/)
  assert.equal(lookup().items.filter(i=>i.componentStatus==='available').length,18)
  assert.equal(fingerprint(dir),before)
  current('upgrade',dir)
  assert.equal(state().version,native?kit.nativeVersion:kit.version)
  assert.equal(state().target,target)
  assert.equal(fingerprint(src),business)
  assert.equal(lookup().items.filter(i=>i.componentStatus==='available' && i.exampleStatus==='available').length,36)
  current('rollback',dir)
  assert.deepEqual(state(),old)
  assert.equal(fingerprint(src),business)
  for(const [i,pin] of pins.entries())assert.ok(readFileSync(pin).equals(original[i]),pin)
  console.log(target,'read-only discovery, upgrade, source preservation and rollback OK')
}
