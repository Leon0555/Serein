import test from 'node:test'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {readFileSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'

const root=resolve(import.meta.dirname,'../..')
const read=p=>JSON.parse(readFileSync(p,'utf8'))
const kit=join(root,read(join(root,'.cache/serein-kit.json')).folder)
const cli=(query,target,...options)=>JSON.parse(execFileSync(process.execPath,[
  join(kit,'scripts/serein.mjs'),'components',query,'--target',target,'--brief','--json',...options
],{encoding:'utf8',windowsHide:true}))
const targets=['desktop','react','tauri','native']
const {components}=await import(pathToFileURL(join(kit,'scripts/components.mjs')))
const manifest=read(join(kit,'assets/index.json'))
const files=new Map(Object.keys(manifest.files).filter(f=>f.startsWith('library/'))
  .map(f=>[f.slice(8),readFileSync(join(kit,'assets',f))]))
const release={...manifest,library:()=>files}
const search=(query,target)=>components(release,query,{target,brief:true})

test('every component ID can be looked up without crossing into the symbol namespace',()=>{
  const field=cli('number','native')
  assert.equal(field.items[0].symbol,'Field::number')
  assert.equal(cli('serein_charts::number','native').api.path,'serein_charts::number')
  for(const target of targets){
    const all=search('',target).items
    assert.ok(all.length>40)
    for(const item of all){
      const result=search('id:'+item.id,target)
      assert.equal(result.match,'exact',item.id)
      assert.deepEqual(result.items,[item])
    }
    for(const q of ['id:nonexistent','@serein/ui.NotARealWidget','serein_native::ui::no_such_widget']){
      assert.equal(search(q,target).match,'none')
    }
  }
})

const scenarios=[
  ['desktop','做一个批量文件处理工具，支持拖入多个文件、处理进度、失败重试、历史记录、可保存的偏好',
   'sidebar',['import','progress','retry','history','preferences'],['file','progress','retry','activity-log','settings']],
  ['react','本地资源管理工具，支持本地文件导入、按目录浏览和筛选、详情预览、批量整理、误删恢复以及刷新后保留结果',
   'assets',['import','browse','preview','organize','restore','persist'],['file','tree','selection','drawer','toolbar','undo']],
  ['native','数据监控与设置面板，支持持续更新的指标和趋势、暂停恢复、阈值告警、调整刷新频率与阈值、设置保存并在重启后恢复',
   'monitoring',['metrics','pause','alert','interval','preferences'],['metric','trend','number','settings']]
]
test('three business requests lead to a host-specific starting point and explicit responsibilities',()=>{
  for(const [target,request,layout,steps,ids] of scenarios){
    const result=cli(request,target)
    assert.equal(result.plan?.layout,layout,request)
    for(const key of steps)assert.ok(result.plan.steps.some(s=>s.key===key && s.action),key)
    for(const id of ids)assert.ok(result.items.some(i=>i.id===id),id)
    assert.notEqual(result.starter,'assets/library/settings.tsx')
    assert.ok(result.plan.steps.some(s=>s.support==='custom'))
    assert.ok(result.plan.steps.every(s=>s.ids.every(id=>result.items.some(i=>i.id===id))))
  }
})

test('natural phrases find real components without inventing exports or ignoring unsupported operations',()=>{
  for(const target of targets){
    for(const [word,id] of [['处理进度','progress'],['可保存的偏好','autosave'],['按目录浏览和筛选','tree'],
      ['误删恢复','undo'],['持续更新的指标和趋势','trend'],['监控','metric'],['拖放','file'],
      ['把照片拖进来，转换完保留处理记录','activity-log'],['回收站里找回文件','undo']]){
      assert.ok(search(word,target).items.some(i=>i.id===id),target+' '+word)
    }
    assert.equal(search('FakeProgressBar',target).match,'none')
    const mixed=search('整理素材库，支持图片预览、移动端手势编排',target)
    assert.ok(mixed.plan.steps.some(s=>s.support==='unverified'&&s.title.includes('手势')))
    assert.ok(mixed.plan.steps.some(s=>s.key==='preview'))
    assert.equal(search('处理进度',target).plan.steps[0].support,'direct')
    assert.equal(search('暂不需要告警，只要监控趋势',target).plan.steps.some(s=>s.key==='alert'),false)
  }
  const web=search('导入文件，直接读取任意绝对路径', 'react')
  assert.ok(web.plan.steps.some(s=>s.support==='unsupported'))
  assert.match(web.plan.steps.find(s=>s.key==='import').action,/浏览器/)
  assert.match(search('拖入文件','desktop').plan.steps[0].action,/预加载/)
  const native=search('批量压缩文件，显示处理进度','native')
  assert.equal(native.plan.layout,null)
  assert.doesNotMatch(native.note,/--layout sidebar/)
  assert.match(native.plan.guide,/files\.md$/)
})
test('an existing app without charts is never told to use them as installed',()=>{
  const project=join(root,'.cache','task-fixture-'+process.pid)
  execFileSync(process.execPath,[join(kit,'scripts/serein.mjs'),'create',project,'--target','react','--id','plan-test'],{windowsHide:true})
  const result=JSON.parse(execFileSync(process.execPath,[join(kit,'scripts/serein.mjs'),'components',
    '延迟监控，实时趋势，超过阈值时报警','--project',project,'--json'],{encoding:'utf8',windowsHide:true}))
  assert.equal(result.plan.steps.find(s=>s.key==='metrics').status,'optional')
  assert.equal(result.items.find(i=>i.id==='trend').componentStatus,'optional')
  assert.match(result.note,/未引入图表/)
})

test('each plan links a shipped guide and distinguishes scaffold options from existing projects',()=>{
  for(const [target,request] of scenarios){
    const answer=cli(request,target)
    assert.ok(readFileSync(join(kit,answer.plan.guide),'utf8').length>250)
    assert.equal(answer.plan.mode,'create')
    assert.equal(answer.plan.steps.some(s=>s.key==='unknown'),false)
  }
  const general=search('给当前设置增加自动保存，刷新后保留结果','native')
  assert.doesNotMatch(general.plan.guide,/files\.md/)
  assert.equal(search('请帮我把文件拖进去，能看进度，出错再试一次','desktop').plan.steps.some(s=>s.key==='retry'),true)
  assert.equal(search('把设置画面切换为深色','react').plan,undefined)
  assert.equal(search('不要监控，只添加设置开关','react').plan?.layout==='monitoring',false)
  assert.equal(search('离线批量图片转换，显示进度，保存操作历史','desktop').plan.steps.some(s=>s.key==='history'),true)
})

test('a canceled batch stops at the active item and retry skips committed outputs',async()=>{
  const {runBatch}=await import(pathToFileURL(join(kit,'references/tasks/queue.mjs')))
  const rows=[1,2,3].map(id=>({id,state:'waiting'}))
  const stop=new AbortController()
  const writes=[]
  await runBatch(rows,async({id},signal)=>{
    if(id===2)stop.abort()
    signal.throwIfAborted()
    writes.push(id)
  },stop.signal,()=>{})
  assert.deepEqual(rows.map(r=>r.state),['done','canceled','canceled'])
  for(const row of rows)if(row.state==='canceled')row.state='waiting'
  await runBatch(rows,async({id})=>{if(id===2)throw Error('missing');writes.push(id)},new AbortController().signal,()=>{})
  assert.deepEqual(writes,[1,3])
  assert.deepEqual(rows.map(r=>r.state),['done','failed','done'])
})
test('restore keeps identity and rejects a stale selection or duplicate without a partial write',async()=>{
  const {relocate}=await import(pathToFileURL(join(kit,'references/tasks/restore.mjs')))
  const folders=new Set(['work','saved'])
  const rows=[{id:1,name:'A',folder:'work'},{id:2,name:'B',folder:'saved'}]
  const trash=relocate(rows,[1,2],folders,'trash')
  assert.equal(rows[0].folder,'work')
  const restored=relocate(JSON.parse(JSON.stringify(trash)),[1,2],folders,'restore')
  assert.deepEqual(restored.map(r=>r.folder),['work','saved'])
  assert.throws(()=>relocate(trash,[1,3],folders,'restore'),/changed/)
  assert.throws(()=>relocate([...trash,{id:3,name:'a',folder:'work'}],[1,2],folders,'restore'),/Duplicate/)
  assert.equal(trash[1].folder,'trash')
})

test('alternate wordings keep the task and its application responsibilities',()=>{
  for(const [target,phrase,keys] of [
    ['desktop','把几份图片丢到这里逐个转码，未成功的重新跑，回看上次结果，记住选项',['import','process','retry','history','preferences']],
    ['react','把照片收进本地资料库，打开看大图，选中的一起移走，删错了可找回，重开网页还在',['import','browse','preview','organize','restore','persist']],
    ['native','看板停住再继续，记住刷新间隔和阈值',['metrics','pause','interval','alert','preferences']]
  ]){
    const result=search(phrase,target)
    for(const key of keys)assert.ok(result.plan?.steps.some(s=>s.key===key),key)
  }
  for(const target of targets)assert.ok(search('实时监控',target).items.some(i=>i.symbol==='TimeRangePicker'))
})

test('storage and originals are application responsibilities, including terse follow-ups',()=>{
  for(const [query,target,key] of [
    ['持久保存','react','persist'],['保留原件且不覆盖文件','desktop','protect'],
    ['只操作副本','react','protect']
  ]){
    const result=search(query,target)
    assert.ok(result.plan?.steps.some(s=>s.key===key && s.support==='custom'))
    assert.equal(result.items.length,0)
  }
  assert.equal(search('自动清理磁盘上的重复文件','desktop').match,'none')
})
