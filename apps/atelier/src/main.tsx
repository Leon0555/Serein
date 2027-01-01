import { lazy, Suspense, useState, useCallback, useEffect, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import { defaults, isDesign, type Design } from '@serein/tokens'
import { useMatch, useModeChange } from '@serein/motion'
import { Button, SereinProvider, Toast, useSerein, useNotices } from '@serein/ui'
import { CommandMenu, SidebarLayout, themedSidebar, useAppKeys, type Command, type NavItem } from '@serein/layouts'
import { LayoutGrid, Shapes, PanelsTopLeft, Bookmark, Settings2, PanelsLeftBottom,
  RotateCcw, Paintbrush, BookmarkPlus, Spline, AppWindow, Search, Undo2 } from 'lucide-react'
import brand from '../assets/brand/mark.svg'
import { loadState, storage, type Page, type Preset, type State } from './state'
import { ThemePicker, Tuning, LivePreview } from './controls'
import { SavePreset, Presets, WindowPage } from './pages'
import { MotionLab } from './motion-lab'
import { ThemeEditor, StudioActions } from './theme-editor'
import { useStudio } from './studio'
import { Preferences } from './settings'
import { useFrame } from './frame'
import { PreviewWindow } from './preview'
import { Examples, useExamples } from './examples'
import '@serein/ui/styles.css'
import '@serein/layouts/styles.css'
import './style.css'

const Library=lazy(()=>import('./library').then(m=>({default:m.Library})))
const host=window.serein
const start=loadState()
const supportSettings=host?.settings??true
const supportCommands=host?.commands??true

function Atelier(){
  const [state,set]=useState<State>({...start.state,edge:host?.edge??start.state.edge})
  const patch=useCallback((values:Patch)=>set(old=>({...old,...(typeof values==='function'?values(old):values)})),[])
  const update=useCallback((values:Partial<Design>)=>set(old=>({...old,design:{...old.design,...values}})),[])
  return <SereinProvider design={state.design} locale={state.language}>
    <Workbench state={state} patch={patch} update={update}/>
  </SereinProvider>
}

type Patch = Partial<State> | ((previous: State) => Partial<State>)
type Removal = {preset:Preset; trailing:number}

// The live workspace outlasts the Presets page and its six-second notice.
// Keep deleted designs in memory only. New saves are prepended, so counting
// from the end still locates the original slot after a namesake was saved.
function usePresetRecovery(presets:Preset[],patch:(value:Patch)=>void,notices:ReturnType<typeof useNotices>){
  const {t}=useSerein()
  const {withdraw,notify,toast}=notices
  const [history,setHistory]=useState<Removal[]>([])
  // Parking the window destroys the renderer. Reconnect to the same process,
  // keeping late-arriving entries behind any new removals.
  const synced=useRef<Removal[] | null>(null)
  useEffect(()=>{
    if(!host?.recovery || start.issue)return
    let live=true
    host.recovery.read().then(raw=>{
      if(!live)return
      const previous:Removal[]=raw?JSON.parse(raw):[]
      if(!Array.isArray(previous) || !previous.every(r=>Number.isSafeInteger(r?.trailing) && r.trailing>=0 &&
        typeof r.preset?.name==='string' && r.preset.name.trim() && isDesign(r.preset.design)))throw Error('Invalid recovery')
      synced.current=previous
      setHistory(current=>current.length?[...current,...previous]:previous)
    }).catch(()=>{if(live)notify(t('未能读取本次会话的撤销记录','Could not restore undo history for this session.'))})
    return ()=>{live=false}
  },[])
  useEffect(()=>{
    if(!synced.current || synced.current===history)return
    synced.current=history
    host?.recovery?.write(history.length?JSON.stringify(history):'')
      .catch(()=>notify(t('撤销记录仅在当前窗口内有效','Undo history is only available in this window.')))
  },[history,notify,t])
  const latest=history[0]
  const prompted=!!latest && latest===toast?.owner
  const fallback=useRef<HTMLButtonElement>(null)
  function dismiss(){
    // Follow the disappearing keyboard target. Expiry must not steal focus.
    if(prompted && document.activeElement?.closest('.toast'))requestAnimationFrame(()=>{
      if(document.activeElement===document.body)fallback.current?.focus()
    })
    notices.dismiss()
  }

  function announce(stack:Removal[],previous=false){
    const entry=stack[0]
    const name=entry.preset.name
    const message=previous?t('还可恢复「'+name+'」','You can also restore “'+name+'”'):
      t('已删除「'+name+'」','Deleted “'+name+'”')
    notify(message,()=>restore(stack,true),entry)
  }
  function remove(preset:Preset){
    const stack=[{preset,trailing:presets.length-presets.indexOf(preset)-1},...history]
    patch({presets:presets.filter(p=>p!==preset)})
    if(latest)withdraw(latest)
    setHistory(stack)
    announce(stack)
  }
  function restore([entry,...rest]:Removal[],fromToast=false){
    const {preset, trailing}=entry
    patch(state=>{
      const restored=state.presets.slice()
      let name=preset.name
      for(let i=2;restored.some(item=>item.name===name);i++)
        name=preset.name.slice(0,31-String(i).length).replace(/[\uD800-\uDBFF]$/u,'')+' '+i
      restored.splice(Math.max(0,restored.length-trailing),0,name===preset.name?preset:{...preset,name})
      return {presets:restored}
    })
    withdraw(entry)
    setHistory(rest)
    if(fromToast && rest.length)announce(rest,true)
  }
  return {remove, dismiss, pending:notices.pending+(prompted?history.length-1:0),
    action:latest&&!prompted?<Button ref={fallback} variant="ghost" icon={<Undo2/>} label={t('撤销删除','Undo deletion')}
      tooltip={t('恢复「'+latest.preset.name+'」','Restore “'+latest.preset.name+'”')}
      onClick={()=>restore(history)}/>:null}
}

function Workbench({state,patch,update}:{state:State;patch:(s:Patch)=>void;update:(d:Partial<Design>)=>void}){
  const [page,setPage]=useState<Page>(host?.comparing?'window':'home')
  const [persistence,setPersistence]=useState<'read'|'write'|'ok'>(start.issue?'read':'ok')
  const [popup,modal]=useState(false)
  const notices=useNotices()
  const {toast,notify,withdraw}=notices
  const recovery=usePresetRecovery(state.presets,patch,notices)
  const [libraryActions,setLibraryActions]=useState<HTMLDivElement|null>(null)
  const [dragging,setDragging]=useState(false)
  const {t,dark}=useSerein()
  const editing=page==='theme'
  const studio=useStudio(state.design,dark)
  const narrow=useMatch('(max-width:960px)')
  const {design:d,rail,edge,presets}=state
  const examples=useExamples(notify,withdraw)
  const sidebar=themedSidebar(d.theme,state.sidebar.layout,dark)
  const info=useFrame(edge,notify,sidebar.layout==='inset' && sidebar.tone!=='theme')
  const chooseMode=useModeChange(d,mode=>update({mode}))
  const toggle=()=>narrow?notify(t('加宽窗口后可展开侧栏','Widen the window to expand the sidebar')):patch({collapsed:!state.collapsed})
  const navigate=(next:Page)=>{
    if(page==='layouts'&&page!==next&&!examples.canLeave())return
    if(next!=='settings'||supportSettings)setPage(next)
  }
  const menu=useAppKeys(examples.showCode?{}:{commands:supportCommands,commandShortcut:!!host,
    settings:supportSettings?()=>navigate('settings'):undefined,sidebar:toggle})
  useEffect(()=>{
    if(persistence==='read'||dragging) return
    try{localStorage.setItem(storage,JSON.stringify(state));if(persistence!=='ok')setPersistence('ok')}
    catch { setPersistence('write') }
  },[state,persistence,dragging])

  const items:NavItem<Page>[]=[
    {id:'home',label:t('工作台','Workbench'),icon:<LayoutGrid/>},
    {id:'theme',label:t('主题编辑','Theme editor'),icon:<Paintbrush/>},
    {id:'library',label:t('组件库','Components'),icon:<Shapes/>},
    {id:'layouts',label:t('布局示例','Layouts'),icon:<PanelsLeftBottom/>},
    {id:'motion',label:t('动效实验室','Motion lab'),icon:<Spline/>},
    {id:'window',label:t('窗口外观','Window'),icon:<PanelsTopLeft/>},
    {id:'presets',label:t('我的预设','My presets'),icon:<Bookmark/>,divider:true,badge:presets.length},
  ]
  if(supportSettings)items.push({id:'settings',label:t('设置','Settings'),icon:<Settings2/>,footer:true})
  const reset=()=>{
    patch({design:defaults,sidebar:{layout:'floating',tone:'theme'}})
    notify(t('已恢复默认外观','Appearance reset'),()=>patch({design:d,sidebar:state.sidebar}))
  }
  const promptSave=()=>{
    if(persistence==='read')return
    const invalid=editing&&studio.invalid[0]
    if(invalid){
      studio.reveal(invalid.scheme,invalid.key)
      return
    }
    modal(true)
  }
  const draft=editing?studio.preview:d
  const save=(name:string,apply=false)=>{
    if(persistence==='read')return false
    const next={...state,design:editing&&apply?draft:d,presets:[{name,design:draft},...presets]}
    try{localStorage.setItem(storage,JSON.stringify(next))}
    catch{return false}
    patch(next)
    if(editing)studio.saved(apply?undefined:draft)
    modal(false)
    notify(t('已保存「'+name+'」','Saved “'+name+'”'))
    return true
  }
  const openPreview=()=>host?.preview?.().catch(()=>notify(t('无法打开预览，请重试','Could not open preview. Try again.')))
  const previewTitle=t('独立预览','Preview window')
  const saveTitle=editing?t('保存主题','Save theme'):t('保存预设','Save preset')
  const commands:Command[]=items.map(i=>({
    ...i,run:()=>navigate(i.id),shortcut:i.id==='settings'?'Ctrl ,':undefined,keywords:[i.id],
  }))
  if(page==='layouts' && examples.active==='assets')commands.unshift(...examples.assets.commands)
  commands.push({id:'save',label:saveTitle,icon:<BookmarkPlus/>,run:promptSave})
  if(host?.preview)commands.push({id:'preview',label:previewTitle,icon:<AppWindow/>,run:()=>void openPreview()})
  const saveButton=<Button variant="primary" icon={<BookmarkPlus/>} label={saveTitle} onClick={promptSave} size="lg"/>
  const actions=page==='library'?<div ref={setLibraryActions}/>:editing?<StudioActions studio={studio} notify={notify} save={promptSave}/>:page==='home'?<div className="actions top">
      <Button label={t('恢复默认','Reset')} icon={<RotateCcw/>} variant="ghost" onClick={reset}/>{saveButton}
    </div>:page==='presets'?<div className="actions">{recovery.action}{presets.length>0&&saveButton}</div>:page==='window'&&host?.preview?
    <Button label={previewTitle} icon={<AppWindow/>} onClick={openPreview}/>:page==='layouts'&&supportCommands?
    <Button icon={<Search/>} variant="ghost" label={t('命令面板','Commands')} endContent={host?<kbd>Ctrl K</kbd>:undefined} onClick={()=>menu.show(true)}/>:null
  return <SidebarLayout sidebar={sidebar} items={items} current={page} onNavigate={navigate} actions={actions} desktop={!!host}
    brand={<><img className="sr-monochrome" alt="" draggable="false" src={brand}/><span>Serein <b>Atelier</b></span></>}
    collapsed={state.collapsed} rail={rail} onRail={rail=>patch({rail})} onToggle={toggle} onDragging={setDragging}
    overlay={<>
      {popup&&<SavePreset stale={editing&&studio.stale} design={draft} editing={editing} warnings={editing?studio.warnings.length:0} presets={presets} close={()=>modal(false)} save={save}/>}
      {menu.open&&<CommandMenu commands={commands} close={()=>menu.show(false)}/>}
      {persistence!=='ok'?<div role="alert" className="toast">
        {persistence==='read'?t('未能读取偏好，原数据已保留','Cannot read preferences. Original data preserved.'):t('偏好未保存','Could not save preferences')}
        <button onClick={()=>{if(persistence==='write')setPersistence('ok')
          else {const v=loadState();if(!v.issue){patch(v.state);setPersistence('ok')}}}}>{t('重试','Retry')}</button>
      </div>:toast&&<Toast value={toast} dismiss={recovery.dismiss} pending={recovery.pending}/>}
    </>}>
    {page==='home'&&<>
      <ThemePicker design={d} update={update} chooseMode={chooseMode}/>
      <div className="two-col"><Tuning design={d} update={update}/><LivePreview design={d} notify={notify}/></div>
    </>}
    {editing&&<ThemeEditor studio={studio}/>}
    {page==='library'&&<Suspense fallback={<div role="status" aria-busy="true"/>}><Library notify={notify} actions={libraryActions}/></Suspense>}
    {page==='layouts'&&<Examples model={examples}/>}
    {page==='motion'&&<MotionLab notify={notify}/>}
    {page==='window'&&<WindowPage sidebar={sidebar} changeSidebar={({layout})=>patch({sidebar:{layout,tone:'theme'}})} edge={edge} onEdge={value=>patch({edge:value})} info={info}/>}
    {page==='presets'&&<Presets items={presets} open={promptSave}
      apply={p=>{patch({design:p.design});navigate('home');notify(t('已应用「'+p.name+'」','Applied “'+p.name+'”'),()=>patch({design:d}))}}
      remove={recovery.remove}/>}
    {page==='settings'&&supportSettings&&<Preferences state={state} patch={patch} chooseMode={chooseMode} reset={reset}
      commands={supportCommands?()=>menu.show(true):undefined}/>}
  </SidebarLayout>
}
createRoot(document.getElementById('root')!).render(host?.role==='preview'?<PreviewWindow/>:<Atelier/>)
