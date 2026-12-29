import { lazy, Suspense, useState } from 'react'
import { Code2, FileText, Folder, FolderOpen, MessagesSquare, Send, Star, TextCursorInput } from 'lucide-react'
import { Button, StatusPanel, Row, Segments, Switch, TextInput, useSerein, type Notice } from '@serein/ui'
import { CompactLayout, ConversationLayout, SidebarLayout, type NavItem } from '@serein/layouts'
import { Routes, useRoutes } from './routes'
const AssetGuide=lazy(()=>import('./asset-guide'))
import { useItems, Workspace as AssetExample } from './assets-example'

const Monitoring=lazy(()=>import('./monitoring'))
const Trends=lazy(()=>import('./trends'))
const MonitorExample=lazy(()=>import('./monitor').then(m=>({default:m.MonitorExample})))

type Layout='monitoring'|'trends'|'side'|'split'|'conversation'|'monitor'|'small'|'assets'
export function useExamples(notify:Notice,withdraw:(owner:object)=>void){
  const [active,pick]=useState<Layout>('split')
  const [showCode,openCode]=useState(false)
  const routes=useRoutes(notify,withdraw)
  const assets=useItems()
  return {active,pick,routes,showCode,openCode,assets,canLeave:routes.canLeave}
}
export function Examples({model}:{model:ReturnType<typeof useExamples>}){
  const {t}=useSerein()
  const labels:Record<Layout,string>={side:t('侧边导航','Sidebar'),split:t('多栏工作区','Workspace'),assets:t('素材库','Assets'),
    conversation:t('对话','Conversation'),trends:t('趋势','Trends'),monitoring:t('监控','Live'),monitor:t('仪表盘','Dashboard'),small:t('极简工具','Utility')}
  const {active,pick,canLeave,showCode,openCode}=model
  const loading=<StatusPanel status="loading" title={t('载入素材库','Loading assets')}/>
  return <div className="layout-demo">
    <div className="layout-toolbar">
      <div className="layout-options"><Segments<Layout> label={t('选择布局','Choose layout')} values={labels} value={active}
        onChange={v=>{if(canLeave())pick(v)}}/></div>
      {active==='assets'&&<Button icon={<Code2/>} label={t('使用示例','Examples')} onClick={()=>openCode(true)} variant="ghost"/>}
    </div>
    {showCode&&<Suspense fallback={null}><AssetGuide close={()=>openCode(false)}/></Suspense>}
    <div key={active} className="sr-enter example-area">
      {active==='monitoring'?<Suspense fallback={<StatusPanel status="loading" title={t('载入监控','Loading monitoring')}/>}><Monitoring/></Suspense>:active==='trends'?<Suspense fallback={<StatusPanel status="loading" title={t('载入趋势','Loading trends')}/>}><Trends/></Suspense>:active==='assets'?<Suspense fallback={loading}><AssetExample records={model.assets}/></Suspense>:active==='split'?<Routes model={model.routes}/>:active==='side'?<Files/>:active==='monitor'?
        <Suspense fallback={<StatusPanel status="loading" title={t('正在载入记录','Loading events')}/>}><MonitorExample/></Suspense>:
        active==='conversation'?<Notes/>:<Rename/>}
    </div>
  </div>
}
function Files(){
  type View='files'|'stars'
  const {t}=useSerein()
  const [current,go]=useState<View>('files')
  const [rail,width]=useState(176)
  const [collapsed,toggle]=useState(false)
  const [starred,star]=useState([0,2])
  const entries=[t('秋季调研','Autumn research'),t('工作记录','Work log'),t('界面规范','Interface guide'),t('版本计划','Roadmap')]
  const items:NavItem<View>[]=[{id:'files',label:t('全部文件','All files'),icon:<FolderOpen/>},
    {id:'stars',label:t('已收藏','Starred'),icon:<Star/>,badge:starred.length}]
  return <SidebarLayout embedded className="file-sample" brand={<><Folder/><span>{t('文稿','Documents')}</span></>}
    items={items} current={current} rail={rail} collapsed={collapsed} onToggle={()=>toggle(!collapsed)} onRail={width} onNavigate={go}>
    <div className="surface setting-list">
      {current==='stars'&&!starred.length&&<div className="row">{t('还没有收藏的文件','No starred files yet')}</div>}
      {entries.map((name,i)=>current==='stars'&&!starred.includes(i)?null:<Row key={i} icon={<FileText/>} label={name+'.md'}>
        <Button isIconOnly variant="ghost" label={(starred.includes(i)?t('取消收藏 ','Unstar '):t('收藏 ','Star '))+name}
          icon={<Star fill={starred.includes(i)?'var(--accent)':'none'} color={starred.includes(i)?'var(--accent)':'currentColor'}/>}
          onClick={()=>star(ids=>ids.includes(i)?ids.filter(id=>id!==i):[...ids,i])}/>
      </Row>)}
    </div>
  </SidebarLayout>
}
function Notes(){
  const {t}=useSerein()
  const titles=[t('版本记录','Releases'),t('设计讨论','Design notes')]
  const [topic,pick]=useState(0)
  const [messages,post]=useState([[t('今天确认了窗口圆角。','Window corners approved today.')],[t('默认主题为落日。','Sunset is the default theme.')]])
  const [drafts,edit]=useState(['',''])
  const draft=drafts[topic]
  const change=(v:string)=>edit(drafts.map((x,i)=>i===topic?v:x))
  const submit=()=>{
    if(!draft.trim())return
    post(old=>old.map((list,i)=>i===topic?[...list,draft.trim()]:list))
    change('')
    requestAnimationFrame(()=>{const list=document.querySelector('.sr-log');if(list)list.scrollTop=list.scrollHeight})
  }
  const placeholder=t('写一条本地留言','Write a local note')
  return <ConversationLayout label={t('本地留言','Local notes')} history={titles.map((title,i)=>
    <button key={i} className="route-line" aria-pressed={topic===i} onClick={()=>pick(i)}><MessagesSquare/><span>{title}</span></button>)}
    composer={<><TextInput label={placeholder} isLabelHidden value={draft} placeholder={placeholder} onChange={change} onEnter={submit}/>
      <Button label={t('发送','Send')} icon={<Send/>} variant="primary" isDisabled={!draft.trim()} onClick={submit}/></>}>
    {messages[topic].map((message,i)=><div className={'local-note'+(i?' mine':'')} key={i}>{message}</div>)}
  </ConversationLayout>
}
function Rename(){
  const {t}=useSerein()
  const [prefix,change]=useState('Autumn')
  const [numbers,check]=useState(true)
  const [preview,show]=useState(false)
  const label=t('添加序号','Add numbers')
  return <div className="stage small-sample"><CompactLayout label={t('批量重命名','Rename files')} icon={<TextCursorInput/>}
    actions={<>
      <Button label={t('重置','Reset')} onClick={()=>{change('Autumn');check(true);show(false)}}/>
      <Button label={t('预览名称','Preview names')} variant="primary" onClick={()=>show(true)} isDisabled={!prefix.trim()}/>
    </>}>
    <TextInput label={t('名称前缀','File prefix')} value={prefix} onChange={s=>{change(s.slice(0,40));show(false)}}/>
    <Row label={label}><Switch label={label} isLabelHidden value={numbers} onChange={v=>{check(v);show(false)}}/></Row>
    {preview&&<div className="sample-files" role="status">
      {['Dawn','Midday','Dusk'].map((base,i)=><code key={i}>{prefix.trim()}-{numbers?'0'+(i+1)+'-':''}{base}.jpg</code>)}
    </div>}
  </CompactLayout></div>
}
