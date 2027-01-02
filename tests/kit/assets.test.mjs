import test from 'node:test'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import { join, resolve } from 'node:path'
import { mkdtempSync, readFileSync, existsSync, cpSync, readdirSync, appendFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { execFileSync } from 'node:child_process'

const root=resolve(import.meta.dirname,'../..')
const json=(dir,key)=>JSON.parse(readFileSync(join(dir,key),'utf8'))
const build=json(root,'.cache/serein-kit.json')
const scratch=mkdtempSync(join(tmpdir(),'Serein library '))
const kit=join(scratch,'independent skill')
cpSync(join(root,build.folder),kit,{recursive:true})
const run=(...args)=>execFileSync(process.execPath,[join(kit,'scripts/serein.mjs'),...args],
  {cwd:scratch,windowsHide:true,encoding:'utf8',stdio:'pipe'})
const targets=['react','desktop','tauri','native']
test('asset library is an optional layout with the same data in all four hosts',()=>{
  for (const target of targets) {
    const dir=join(scratch,'assets-'+target)
    run('create',dir,'--layout','assets','--target',target,'--name','海风')
    const info=JSON.parse(run('inspect',dir))
    assert.equal(info.target,target)
    assert.equal(info.version,target==='native'?build.nativeVersion:build.version)
    const data=json(dir,'src/library.json')
    assert.deepEqual(data,json(root,'templates/assets/library.json'))
    assert.equal(json(dir,'project.json').name,'海风')
    const guide=readFileSync(join(dir,'README.md'),'utf8')
    assert.match(guide,/src\/library\.json/)
    assert.doesNotMatch(guide,/试用文件名片|清单样本/)
    assert.ok(!guide.includes('src/tests.rs') || existsSync(join(dir,'src/tests.rs')))
    if (target==='native') {
      assert.match(readFileSync(join(dir,'src/main.rs'),'utf8'),/Assets/)
      assert.ok(existsSync(join(dir,'src/assets.rs')))
    } else {
      assert.equal(json(dir,'project.json').layout,'assets')
      assert.match(readFileSync(join(dir,'src/workspace.tsx'),'utf8'),/AssetLibrary/)
    }
    const standard=join(scratch,'default-'+target)
    run('create',standard,'--target',target)
    assert.ok(!existsSync(join(standard,'src/library.json')))
  }
})

test('task lookup distinguishes an alias, a related local action and a workbench instruction',()=>{
  for (const target of targets) {
    const lookup=term=>JSON.parse(run('components',term,'--target',target,'--json'))
    const upload=lookup('文件上传')
    assert.deepEqual(upload.items.map(i=>i.id),['file'])
    assert.equal(upload.match,'related')
    assert.match(upload.note,/本地.*上传.*应用/)
    assert.match(run('components','上传文件','--target',target),/本地.*上传.*应用/)
    const undo=lookup('撤销删除')
    assert.equal(undo.match,'exact')
    assert.deepEqual(undo.items.map(i=>i.id),['undo'])
    const copy=lookup('复制代码')
    assert.equal(copy.match,'guide')
    assert.deepEqual(copy.items,[])
    assert.match(copy.note,/Atelier.*复制代码/)
    assert.equal(lookup('树形表格').match,'none')
  }
})

test('basic controls resolve to a copyable example for the chosen renderer',()=>{
  for (const [name,react,native] of [
    ['按钮','Button','button'],
    ['输入框','TextInput','Field'],
    ['搜索框','TextInput','Field'],
    ['可搜索选择器','Selector','Selector'],
    ['单选组','RadioList','radios'],
    ['重试','Banner','status_panel'],
  ]) {
    for (const target of ['desktop','native']) {
      const result=JSON.parse(run('components',name,'--target',target,'--json'))
      assert.equal(result.match,'exact',name)
      assert.deepEqual(result.items.map(i=>i.symbol),[target==='native'?native:react],name)
      const [item]=result.items
      assert.equal(item.componentStatus,'available')
      assert.equal(item.exampleStatus,'available')
      const sample=readFileSync(join(kit,item.example),'utf8')
      assert.ok(sample.includes(item.symbol))
      if (name==='重试') assert.match(sample,/重试/)
      if (name==='搜索框') assert.match(sample,/搜索记录/)
    }
  }
})

test('broad tasks offer bounded choices without replacing precise commands',()=>{
  for (const target of ['react','native']) {
    const lookup=term=>JSON.parse(run('components',term,'--target',target,'--json'))
    for (const [term,ids,hint] of [
      ['选择',['selector','multi','selection'],/单选.*多选.*文件/],
      ['删除',['confirm','undo'],/不会.*删除/],
      ['对话框',['edit-dialog','confirm'],target==='native'?/dialog/:/Modal/],
      ['搜索选择',['selector','multi'],/单选.*多选/],
      ['筛选',['search','selector','dates'],/关键词.*分类.*日期/],
      ['分组选择',['radio','multi'],/单选.*多选/],
    ]) {
      const result=lookup(term)
      assert.equal(result.match,'related',term)
      assert.deepEqual(result.items.map(i=>i.id),ids,term)
      assert.match(result.note,hint,term)
    }
    assert.deepEqual(lookup('  多选  ').items.map(i=>i.id),['multi'])
    assert.deepEqual(lookup('清除筛选').items.map(i=>i.id),['commands'])
    assert.deepEqual(lookup(' Searchable Select ').items.map(i=>i.id),['selector'])
  }
})

test('offline component lookup prefers the project pin, pairs the correct renderer and never writes',()=>{
  for (const target of targets) {
    const app=join(scratch,'lookup-'+target)
    run('create',app,'--target',target)
    const before=snapshot(app)
    const result=JSON.parse(run('components','--project',app,'--json'))
    assert.equal(result.target,target)
    assert.equal(result.version,target==='native'?build.nativeVersion:build.version)
    assert.equal(result.source,'project')
    const native=target==='native'
    assert.deepEqual(result.items.map(i=>i.id),['tree','breadcrumbs','pagination','multi','time','commands','selection','context','toolbar','rename','reorder','grid','drawer','dates','confirm','undo','file','button','input','search','selector','radio','retry','metric','sparkline','progress-ring','trend','bars','donut','time-window','settings','switch','autosave','number','multiline','date','edit-dialog','menu','tabs','state','progress','split','activity-log'])
    for(const item of result.items) {
      if(item.optional==='charts'){
        assert.equal(item.package,native?'serein-charts':'@serein/charts')
        assert.equal(item.componentStatus,'optional')
        assert.equal(item.exampleStatus,'optional')
        assert.ok(!item.verified.includes('2.2.1'))
        assert.ok(readFileSync(join(kit,item.example),'utf8').includes(item.symbol))
        continue
      }
      assert.equal(item.package,native?'serein-native':['commands','selection','context','toolbar','rename','reorder','split','activity-log'].includes(item.id)?'@serein/layouts':'@serein/ui')
      assert.equal(item.componentStatus,'available')
      assert.equal(item.exampleStatus,'available')
      assert.equal(item.exampleVersion,result.version)
      assert.equal(item.verified.includes('2.3.0'),item.id!=='activity-log')
      if (result.items.indexOf(item)<23) assert.ok(item.verified.includes('2.2.0'))
      assert.ok(item.verified.includes('2.5.0'))
      assert.equal(item.verified.length,new Set(item.verified).size)
      assert.ok(item.example.endsWith(native?'.rs':'.tsx'))
      assert.ok(readFileSync(join(kit,item.example),'utf8').includes(item.symbol.split('::').at(-1)))
      assert.ok(item.keyboard && item.state && item.behavior && item.usage)
    }
    for(const [term,id] of [['表格','grid'],['详情','drawer'],['日期范围','dates'],['确认','confirm'],['撤销','undo'],['文件选择','file']]){
      const item=JSON.parse(run('components',term,'--project',app,'--json')).items
      assert.deepEqual(item.map(i=>i.id),[id])
      assert.ok(item[0].verified.includes('2.1.0'))
    }
    const tree=JSON.parse(run('components','文件树','--project',app,'--json')).items[0]
    assert.equal(tree.symbol,'TreeList')
    assert.match(tree.usage,native?/TreeListVariant::NoGuides.*TreeListVariant::LineGuides/:/noGuides.*lineGuides/)
    for(const [term,id] of [['批量操作','toolbar'],['全选本页','selection'],['右键菜单','context'],['F2','rename'],['上移','reorder']]){
      const hits=JSON.parse(run('components',term,'--project',app,'--json')).items
      assert.deepEqual(hits.map(item=>item.id),[id])
      assert.deepEqual(hits[0].verified,[...new Set(['2.2.0','2.2.1','2.3.0','2.4.0','2.5.0','2.5.1','2.6.0','2.6.3',result.version])])
    }
    assert.equal(snapshot(app),before)
  }
  assert.match(run('components','TreeList','--target','tauri'),/@serein\/ui/)
  assert.match(run('components','返回上级','--target','native'),/serein_native::ui::breadcrumbs/)
  assert.match(run('components','翻页','--target','react'),/Pagination/)
  assert.match(run('components','多选下拉','--target','native'),/serein_native::ui::MultiSelector/)
  assert.match(run('components','更新不早于','--target','tauri'),/TimePicker.*@serein\/ui/)
  assert.match(run('components','快捷操作','--target','desktop'),/CommandMenu.*@serein\/layouts/)
  assert.match(run('components','筛选文件类型','--target','react'),/MultiSelector/)
  assert.match(run('components','树形表格','--target','native'),/未收录/)
  assert.throws(()=>run('components','目录树','--target','rust'),/tauri.*native/)
  assert.throws(()=>run('components','目录树','--project',join(scratch,'lookup-native'),'--target','tauri'),/target/)
  const unknown=JSON.parse(run('components','分页','--project',scratch,'--json'))
  assert.equal(unknown.source,'unverified')
  assert.equal(unknown.version,null)
  assert.match(unknown.note,/inspect/)
  const broken=join(scratch,'lookup-tauri')
  appendFileSync(join(broken,'vendor','serein-ui-'+build.version+'.tgz'),'broken')
  assert.equal(JSON.parse(run('components','--project',broken,'--target','tauri','--json')).items[0].componentStatus,'unverified')
})
function snapshot(dir) {
  const hash = createHash('sha256')
  for(const f of readdirSync(dir,{recursive:true,withFileTypes:true}).filter(f=>f.isFile())) {
    hash.update(f.name).update(readFileSync(join(f.parentPath,f.name)))
  }
  return hash.digest('hex')
}
