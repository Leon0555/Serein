import { lazy, Suspense, useState, useCallback, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { defaults, type Design } from '@serein/tokens'
import { useMatch, useModeChange } from '@serein/motion'
import { Button, SereinProvider, Toast, useSerein, useNotices } from '@serein/ui'
import { CommandMenu, SidebarLayout, useAppKeys, type Command, type NavItem } from '@serein/layouts'
import { LayoutGrid, Shapes, PanelsTopLeft, Bookmark, Settings2, PanelsLeftBottom,
  RotateCcw, Paintbrush, BookmarkPlus, Spline, AppWindow, Search } from 'lucide-react'
import brand from '../assets/brand/mark.svg'
import { loadState, storage, type Page, type State } from './state'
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
function Workbench({state,patch,update}:{state:State;patch:(s:Patch)=>void;update:(d:Partial<Design>)=>void}){
  const [page,setPage]=useState<Page>(host?.comparing?'window':'home')
  const [persistence,setPersistence]=useState<'read'|'write'|'ok'>(start.issue?'read':'ok')
  const [popup,modal]=useState(false)
  const {toast,notify,dismiss,pending}=useNotices()
  const [libraryActions,setLibraryActions]=useState<HTMLDivElement|null>(null)
  const [dragging,setDragging]=useState(false)
  const {t,dark}=useSerein()
  const editing=page==='theme'
  const studio=useStudio(state.design,dark)
  const narrow=useMatch('(max-width:960px)')
  const {design:d,rail,edge,presets}=state
  const examples=useExamples(notify)
  const info=useFrame(edge,notify)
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
    patch({design:defaults})
    notify(t('已恢复默认外观','Appearance reset'),()=>patch({design:d}))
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
    </div>:page==='presets'&&presets.length>0?saveButton:page==='window'&&host?.preview?
    <Button label={previewTitle} icon={<AppWindow/>} onClick={openPreview}/>:page==='layouts'&&supportCommands?
    <Button icon={<Search/>} variant="ghost" label={t('命令面板','Commands')} endContent={host?<kbd>Ctrl K</kbd>:undefined} onClick={()=>menu.show(true)}/>:null
  return <SidebarLayout items={items} current={page} onNavigate={navigate} actions={actions} desktop={!!host}
    brand={<><img alt="" draggable="false" src={brand}/><span>Serein <b>Atelier</b></span></>}
    collapsed={state.collapsed} rail={rail} onRail={rail=>patch({rail})} onToggle={toggle} onDragging={setDragging}
    overlay={<>
      {popup&&<SavePreset design={draft} editing={editing} warnings={editing?studio.warnings.length:0} presets={presets} close={()=>modal(false)} save={save}/>}
      {menu.open&&<CommandMenu commands={commands} close={()=>menu.show(false)}/>}
      {persistence!=='ok'?<div role="alert" className="toast">
        {persistence==='read'?t('未能读取偏好，原数据已保留','Cannot read preferences. Original data preserved.'):t('偏好未保存','Could not save preferences')}
        <button onClick={()=>{if(persistence==='write')setPersistence('ok')
          else {const v=loadState();if(!v.issue){patch(v.state);setPersistence('ok')}}}}>{t('重试','Retry')}</button>
      </div>:toast&&<Toast value={toast} dismiss={dismiss} pending={pending}/>}
    </>}>
    {page==='home'&&<>
      <ThemePicker design={d} update={update} chooseMode={chooseMode}/>
      <div className="two-col"><Tuning design={d} update={update}/><LivePreview design={d} notify={notify}/></div>
    </>}
    {editing&&<ThemeEditor studio={studio}/>}
    {page==='library'&&<Suspense fallback={<div role="status" aria-busy="true"/>}><Library notify={notify} actions={libraryActions}/></Suspense>}
    {page==='layouts'&&<Examples model={examples}/>}
    {page==='motion'&&<MotionLab notify={notify}/>}
    {page==='window'&&<WindowPage edge={edge} onEdge={value=>patch({edge:value})} info={info}/>}
    {page==='presets'&&<Presets items={presets} open={promptSave}
      apply={p=>{patch({design:p.design});navigate('home');notify(t('已应用「'+p.name+'」','Applied “'+p.name+'”'),()=>patch({design:d}))}}
      remove={p=>{
        const kept=presets.filter(entry=>entry!==p)
        patch({presets:kept})
        const next = presets[presets.indexOf(p)+1]
        notify(t('已删除「'+p.name+'」','Deleted “'+p.name+'”'),()=>patch(state=>{
          const restored = [...state.presets]
          const index = restored.indexOf(next)
          let name = p.name
          for (let i=2; restored.some(item=>item.name===name); i++)
            name = p.name.slice(0, 31-String(i).length)+' '+i
          restored.splice(index < 0 ? restored.length : index, 0, name===p.name?p:{...p,name})
          return {presets:restored}
        }))
      }}/>}
    {page==='settings'&&supportSettings&&<Preferences state={state} patch={patch} chooseMode={chooseMode} reset={reset}
      commands={supportCommands?()=>menu.show(true):undefined}/>}
  </SidebarLayout>
}
createRoot(document.getElementById('root')!).render(host?.role==='preview'?<PreviewWindow/>:<Atelier/>)
