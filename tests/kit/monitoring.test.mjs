import assert from 'node:assert/strict'
import test from 'node:test'
import {execFileSync} from 'node:child_process'
import {appendFileSync,existsSync,mkdtempSync,readFileSync,readdirSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'

const root=resolve(import.meta.dirname,'../..')
const scratch=mkdtempSync(join(tmpdir(),'Serein-monitoring-'))
const text=(dir,file)=>readFileSync(join(dir,file),'utf8')
const json=(dir,file)=>JSON.parse(text(dir,file))
const kit=join(root,json(root,'.cache/serein-kit.json').folder)
const run=(...args)=>execFileSync(process.execPath,[join(kit,'scripts/serein.mjs'),...args],
  {cwd:scratch,encoding:'utf8',windowsHide:true,stdio:'pipe'})
const lookup=(term,dir)=>JSON.parse(run('components',term,'--project',dir,'--json'))

for(const target of ['native','desktop','react','tauri']){
  test(target+' · monitoring is opt-in, portable and inspectable',()=>{
    const native=target==='native'
    const base=join(scratch,target+'-base'), app=join(scratch,target+'-charts')
    run('create',base,'--target',target,...(native?[]:['--layout','dashboard']))
    assert.equal(JSON.parse(run('inspect',base)).charts,undefined)
    assert.equal(lookup('环图',base).items[0].componentStatus,'optional')
    assert.doesNotMatch(text(base,native?'Cargo.lock':'pnpm-lock.yaml'),/serein-charts|egui_plot|echarts@/)
    assert.ok(!existsSync(join(base,'src/monitoring.json')))
    run('create',app,'--target',target,'--layout','monitoring')
    const pin=JSON.parse(run('inspect',app))
    assert.equal(pin.target,target)
    assert.equal(pin.charts,true)
    assert.deepEqual(json(app,'src/monitoring.json'),json(root,'examples/fixtures/monitoring.json'))
    assert.match(text(app,native?'Cargo.lock':'pnpm-lock.yaml'),native?/egui_plot/:/echarts@/)
    assert.doesNotMatch(text(app,native?'src/monitor_data.rs':'src/monitor-data.ts'),/examples\/fixtures/)
    assert.match(run('upgrade',app),/Already using/)
    const charts=lookup('实时监控',app)
    assert.equal(charts.match,'related')
    for(const item of charts.items){
      assert.equal(item.componentStatus,'available')
      assert.equal(item.package,native?'serein-charts':'@serein/charts')
      assert.ok(text(kit,item.example).includes(item.symbol))
    }
    assert.ok(charts.items.some(i=>i.symbol==='TimeRangePicker'))
    const changed=native?'serein-native-'+pin.version+'/charts/src/lib.rs':readdirSync(join(app,'vendor')).find(v=>v.startsWith('serein-charts-'))
    appendFileSync(join(app,'vendor',changed),' ')
    assert.throws(()=>run('inspect',app),/library changed|package does not match/)
  })
}
