import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { resolve, join } from 'node:path'
import {pathToFileURL} from 'node:url'

const root=resolve(import.meta.dirname,'../..')
const read=f=>JSON.parse(readFileSync(f,'utf8'))
const kit=join(root,read(join(root,'.cache/serein-kit.json')).folder)
const cli=(word,...flags)=>JSON.parse(execFileSync(process.execPath,
  [join(kit,'scripts/serein.mjs'),'components',word,...flags,'--json'],
  {encoding:'utf8',windowsHide:true}))
const find=(word,target,...flags)=>cli(word,'--target',target,...flags)

test('the label in Atelier leads to the same reorder example as drag and drop',()=>{
  const answer=find('手动排序','desktop')
  assert.deepEqual(answer.items.map(i=>i.id),['reorder'])
  assert.equal(answer.items[0].symbol,'ReorderList')
  assert.equal(answer.items[0].example,find('拖动排序','desktop').items[0].example)
})

test('the same settings task keeps the host-specific API and the write boundary',()=>{
  for(const target of ['react','native']){
    const native=target==='native'
    const result=find('给现有项目加一页带开关的设置，改动自动保存，失败后能重试',target)
    assert.equal(result.match,'related')
    assert.deepEqual(result.items.map(i=>i.id),['settings','switch','autosave','retry'])
    assert.equal(result.items[2].module,native?'serein_native::Autosave':'@serein/ui')
    assert.equal(result.items[2].symbol,native?'Autosave':'useAutosave')
    assert.match(result.items[2].usage,/写入/)
    assert.match(result.items[2].example,native?/settings\.rs$/:/settings\.tsx$/)
    assert.equal(find('设置卡片',target).items[0].symbol,native?'settings_card':'SettingsCard')
    assert.equal(find('设置页，修改后自动保存',target).items.some(i=>i.id==='autosave'),true)
  }
})

test('a form author finds the right field, presentation and feedback instead of a similarly named component',()=>{
  for(const [query,jsx,rs] of [
    ['数字输入框','NumberInput','Field::number'],['多行文本','TextArea','Field::multiline'],
    ['日期输入','DateInput','DateInput'],['编辑弹窗','Modal','dialog'],
    ['操作菜单','DropdownMenu','action_menu'],['标签页','TabList','tabs'],
    ['空状态','StatusPanel','status_panel'],['进度条','ProgressBar','progress'],
    ['分栏','SplitLayout','Split']
  ]){
    for(const [target,expected] of [['react',jsx],['native',rs]]){
      const item=find(query,target).items[0]
      assert.equal(item?.symbol,expected,query+' · '+target)
      assert.equal(item.exampleStatus,'available')
      assert.match(readFileSync(join(kit,item.example),'utf8'),new RegExp(expected.split('::').at(-1)+'\\b'))
    }
  }
})

test('qualified exports, methods and case-sensitive Rust type names identify the right public item',()=>{
  for(const [word,api,kind] of [
    ['Button','serein_native::ui::Button','enum'],['button','serein_native::ui::button','fn'],
    ['Selection','serein_native::ui::Selection','enum'],['selection','serein_native::ui::PageSelection','struct'],
    ['serein_native::ui::Field::multiline','serein_native::ui::Field::multiline','method'],
    ['serein_native::Autosave','serein_native::Autosave','struct'],['serein_native::ui::tabs','serein_native::ui::tabs','fn']
  ]){
    const answer=find(word,'native')
    assert.equal(answer.api?.path,api,word)
    assert.equal(answer.api.kind,kind,word)
  }
  assert.deepEqual(find('Selection','native').items,[])
  assert.equal(find('Selection','native').match,'guide')
  assert.match(find('Selection','native').note,/行.*PageSelection/)
  assert.equal(find('dialog','native').items[0].id,'edit-dialog')
  assert.equal(find('@serein/ui.Switch','react').items[0].symbol,'Switch')
  assert.equal(find('serein_native::ui::switch','react').match,'none')
  assert.equal(find('serein_native::ui::Autosave','native').match,'none')
})

// Exercise all labels in one process. CLI tests above independently verify the packaged file checks.
const {components}=await import(pathToFileURL(join(kit,'scripts/components.mjs')))
const library=join(kit,'assets/library')
const manifest=read(join(kit,'assets/index.json'))
const files=new Map(Object.keys(manifest.files).filter(f=>f.startsWith('library/'))
  .map(f=>[f.slice(8),readFileSync(join(kit,'assets',f))]))
const release={...manifest,library:()=>files}
const search=(word,target)=>components(release,word,{target})

test('every label on the component, layout and native pages opens a relevant route',()=>{
  for(const [word,id] of [['组合表单','input'],['管理记录','grid'],['确认与撤销','undo'],
    ['手动排序','reorder'],['编辑弹窗','edit-dialog'],['多栏工作区','split'],['进度反馈','progress']])
    assert.ok(search(word,'react').items.some(x=>x.id===id),word)
  assert.equal(search('记录管理','native').items[0].id,'grid')
  assert.match(search('仪表盘','desktop').note,/DashboardLayout/)
  assert.match(search('颜色与排版','native').note,/设计/)
  assert.match(search('素材库','native').note,/assets\.rs/)
  assert.match(search('素材库','react').note,/workspace\.tsx/)
  const screens=read(join(library,'screens.json'))
  let count=0
  for(const [group,entries] of Object.entries(screens)){
    for(const [key,page] of Object.entries(entries)){
      for(const word of page.labels){
        count++
        for(const target of group==='native'?['native']:['react','desktop','tauri']){
          const out=search(word,target)
          assert.ok(out.match!=='none'&&(out.items.length||out.note),word)
          assert.equal(out.screen?.id,group+'.'+key,word)
          assert.deepEqual(out.items.map(i=>i.id),page.ids,word)
        }
      }
    }
  }
  assert.equal(count,63)
  const windowPage=search('窗口外观','native')
  assert.equal(windowPage.screen?.id,'native.Window')
  assert.deepEqual(windowPage.items.map(item=>item.id),['settings'])
})

test('segmented choices lead to the right host API and equal-width guidance',()=>{
  for(const target of ['desktop','tauri','react','native']){
    for(const word of ['分段控制器','分段控件','segmented control']){
      const result=search(word,target)
      assert.equal(result.api?.symbol,target==='native'?'segments':'Segments')
      assert.match(result.note,/等宽.*最长.*窄窗/)
    }
  }
  assert.equal(search('分段设置行','native').api?.path,'serein_native::ui::segment_row')
  assert.equal(search('分段设置行','react').match,'none')
})

test('code names and common synonyms give a minimal import and a usable next step',()=>{
  for(const [word,target,symbol] of [
    ['勾选框','tauri','CheckboxInput'],['复选框','native','checkbox'],
    ['设置中心','react','SettingsCenter'],['工具提示','native','tooltip'],
    ['气泡提示','desktop','Tooltip'],['时间输入','react','TimePicker'],
    ['骨架屏','react','Skeleton'],['关闭保护','native','dialog'],
    ['带开关的设置页','desktop','SettingsCard'],['打开并编辑详情','native','dialog']
  ]) {
    const answer=search(word,target)
    assert.equal(answer.api?.symbol??answer.items[0]?.symbol,symbol,word)
  }
  assert.notEqual(search('骨架屏','native').match,'exact')
  assert.equal(search('树形表格','native').match,'none')
  assert.equal(search('制作一个不存在的开关灯游戏','react').match,'none')
  const compact=find('设置卡片','react','--brief')
  assert.equal(compact.items[0].symbol,'SettingsCard')
  assert.equal(compact.items[0].aliases,undefined)
  assert.ok(compact.items[0].example.endsWith('settings.tsx'))
  assert.equal(compact.items[0].componentStatus,'available')
  assert.ok(JSON.stringify(compact).length<JSON.stringify(find('设置卡片','react')).length*0.7)
})

test('fully qualified API names resolve without leaking host-only imports into a browser project',()=>{
  const registry=read(join(library,'symbols.json'))
  for(const [module,groups] of Object.entries(registry.packages)){
    const native=!module.startsWith('@')
    const target=native?'native':module.startsWith('@serein/tauri')?'tauri':
      module.startsWith('@serein/electron')||module.endsWith('/desktop')?'desktop':'react'
    for(const [kind,names] of Object.entries(groups))for(const name of names){
      const path=module+(native?'::':'.')+name
      const result=search(path,target)
      assert.equal(result.api?.path,path,path)
      assert.equal(result.api.kind,kind,path)
      assert.ok(result.items.length>0||result.note,path)
    }
  }
  assert.equal(search('@serein/electron.createDesktop','react').match,'none')
  assert.equal(search('serein_native::ui::Button','react').match,'none')
  assert.equal(search('serein_native::ui::motion::page','native').api?.path,'serein_native::ui::motion::page')
  assert.equal(search('serein_native::ui::page','native').api?.path,'serein_native::ui::page')
})

test('short task variants keep the entry point, its limits and a path to recovery',()=>{
  for(const target of ['native','desktop','tauri','react']){
    const native=target==='native'
    const locate=q=>components(release,q,{target,brief:true})
    for(const [query,id] of [
      ['为项目添加一个开关','switch'],['给现有项目加一个多行文本框','multiline'],
      ['增加一张设置卡片','settings'],['添加一个快速筛选','search'],
      ['add a toggle switch','switch'],['add an edit dialog','edit-dialog'],
      ['给设置页添加自动保存','autosave'],['为备注添加多行输入','multiline']
    ])assert.ok(locate(query).items.some(i=>i.id===id),query)
    const record=locate(native?'记录管理':'管理记录')
    assert.match(record.note,/分栏.*空状态.*编辑/)
    const views=locate('记录管理，分栏、空状态与编辑弹窗')
    assert.deepEqual(views.items.map(i=>i.id).sort(),['edit-dialog','split','state'])
    assert.equal(new Set(views.items.map(i=>i.example)).size,1)
    assert.match(locate('分栏').note,/拖动/)
    assert.equal(locate('快捷键').items[0].id,'commands')
    assert.match(locate('取消保存').note,/写入/)
    assert.match(locate('开启深色模式').note,/设计|外观/)
    assert.equal(locate('实现密码输入框').match,'none')
    assert.equal(locate('开关灯小游戏').match,'none')
  }
  assert.equal(search('对话布局','react').api.symbol,'ConversationLayout')
  assert.equal(search('对话布局','native').match,'none')
  assert.equal(search('侧边导航','native').api.symbol,'Workspace')
})

test('one primary file is enough for each complete example, even with a separate retry pattern',()=>{
  for (const target of ['react','desktop','tauri','native']) {
    const ext=target==='native'?'rs':'tsx'
    const short=term=>components(release,term,{target,brief:true})
    const prefs=short('给现有项目加一页带开关的设置，改动自动保存，失败后能重试')
    assert.equal(prefs.starter,'assets/library/settings.'+ext)
    assert.match(prefs.note,/只写入内存/)
    assert.equal(short('记录检查，分栏与操作日志').starter,'assets/library/review.'+ext)
    const split=short('分栏、空状态与编辑弹窗')
    assert.equal(split.starter,'assets/library/inspector.'+ext)
    assert.equal(short('对话框').starter,undefined)
    assert.equal(short('设置开关和进度条').starter,undefined)
    assert.equal(short('指标卡').starter,undefined)
  }
})

test('review actions lead to the correct host and a complete recipe',()=>{
  for(const target of ['native','desktop','tauri','react']){
    const extension=target==='native'?'rs':'tsx'
    for(const label of ['回到最新','暂停跟随','复制全部','Jump to latest','Copy all','给日志加个回到最新按钮']){
      const result=search(label,target)
      assert.equal(result.items[0]?.example,'assets/library/review.'+extension,label)
    }
    for(const label of ['展开列表','收起列表','分隔条','行展开','Record Inspector','做一个可折叠分栏的工作区']){
      const result=components(release,label,{target,brief:true})
      assert.equal(result.starter,'assets/library/review.'+extension,label)
    }
    assert.equal(search('复制全部密码',target).match,'none')
  }
  for(const method of ['new','push','show']){
    const query='serein_native::ui::ActivityLog::'+method
    const result=search(query,'native')
    assert.equal(result.api?.path,query)
    assert.equal(result.items[0]?.id,'activity-log')
    assert.equal(search(query,'react').match,'none')
  }
})
