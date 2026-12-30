// Run with the path of an unpacked unmodified 2.3.0 Skill as the first argument.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {readFileSync} from 'node:fs'
import {resolve,join} from 'node:path'

const root=resolve(import.meta.dirname,'../..')
const kit=JSON.parse(readFileSync(join(root,'.cache/serein-kit.json'),'utf8'))
const cli=join(root,kit.folder,'scripts/serein.mjs')
const previous=resolve(process.argv[2])
for(const target of ['react','desktop','tauri','native']){
  for(const layout of ['','-monitoring']){
    const project=join(previous,'assets',target+layout)
    const run=(word)=>JSON.parse(execFileSync(process.execPath,
      [cli,'components',word,'--project',project,'--json'],{windowsHide:true,encoding:'utf8'}))
    const settings=run('设置卡片')
    assert.equal(settings.version,'2.3.0')
    assert.equal(settings.target,target)
    assert.equal(settings.items[0].componentStatus,'available')
    assert.equal(settings.items[0].exampleStatus,'available')
    assert.ok(settings.items[0].exampleVerified.includes('2.3.0'))
    assert.equal(run('指标卡').items[0].componentStatus,layout?'available':'optional')
    assert.equal(run('进度条').items[0].componentStatus,'available')
    const task=run('设置页，修改后自动保存')
    assert.match(task.note,/保留/)
    assert.equal(task.starter,settings.items[0].example)
  }
}
console.log('2.3.0 · settings, sample compatibility and optional charts · all four hosts')
