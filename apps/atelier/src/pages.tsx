import { useLayoutEffect, useRef, useState } from 'react'
import { Button, Modal, Row, Switch, TextInput } from '@serein/ui'
import { edges, type Design, type Edge } from '@serein/tokens'
import type { WindowMetrics } from '@serein/electron/bridge'
import { Check, BookmarkPlus, Bookmark, Trash2 } from 'lucide-react'
import { Scene } from './controls'
import { type Preset } from './state'
import { SidebarOptions, type SidebarStyle } from '@serein/layouts'
import { useNames } from './locale'

function Cover({design:d}:{design:Design}){
  const colors=d.colors
  return <span className="preset-hero"><Scene id={d.theme}/>
    {colors&&<span className="chips-preview" aria-hidden="true">
      {[colors.light.accent,colors.light.rail,colors.dark.accent,colors.dark.base].map((color,i)=><i key={i} style={{background:color}}/>)}
    </span>}
  </span>
}

export function SavePreset({presets,design,close,save,editing,warnings,stale}:{
  presets:Preset[];design:Design;close:()=>void;save:(name:string,apply:boolean)=>boolean;editing:boolean;warnings:number;stale:boolean
}){
  const applyInitially=!warnings&&!stale
  const [apply,choose]=useState(applyInitially)
  const [failed,fail]=useState(false)
  const {theme,densities,t}=useNames()
  const base=theme(design.theme)+' · '+(editing?t('副本','Copy'):densities[design.density])
  let free=base
  for(let i=2;presets.some(p=>p.name===free);i++)free=base+' '+i
  const [value,setValue]=useState(free)
  const input=value.trim()
  const message= !input ? t('请输入预设名称',"Enter a preset name.") : input.length>32 ? t('名称最多 32 个字符',"Use up to 32 characters.") :
    presets.some(p=>p.name===input)?t('名称已存在，请换一个名称',"This name is taken. Choose another."):''
  const submit=()=>{if(!message&&!save(input,apply))fail(true)}
  return <Modal title={editing?t('保存主题','Save theme'):t('保存预设',"Save preset")} close={close} dirty={value !== free || apply !== applyInitially}>
    {cancel => <>
      <Cover design={design}/>
      <TextInput label={t('预设名称',"Preset name")} value={value} onChange={setValue} hasAutoFocus
        status={message?{type:'error',message}:undefined} onEnter={submit}/>
      {editing&&<>
        {stale&&<p role="status">{t('工作台外观已更新。默认仅保存预设，勾选后会覆盖当前外观。','Workbench settings changed. Turn on Apply to replace them with this draft.')}</p>}
        {warnings>0&&<p role="status" className="promote-warn">{t(warnings+' 组配色对比度偏低。建议先保留为预设。',warnings+' contrast checks need attention. Consider saving without applying.')}</p>}
        <Switch value={apply} onChange={choose} label={t('同时应用到工作台','Apply to workbench')}/>
      </>}
      {failed&&<div role="alert" className="editor-error">{t('未能保存到本机。已保留输入，请检查存储空间后重试。','Could not save locally. Your input is intact. Check local storage and try again.')}</div>}
      <div className="actions">
        <Button label={t('取消',"Cancel")} onClick={cancel}/>
        <Button label={t('保存',"Save")} isDisabled={!!message} variant="primary" onClick={submit}/>
      </div>
    </>}
  </Modal>
}

export function Presets({items,open,apply,remove}:{
  items:Preset[];open:()=>void;apply:(p:Preset)=>void;remove:(p:Preset)=>void
}){
  const {theme,modes,densities,t}=useNames()
  const previous=useRef(items)
  const list=useRef<HTMLDivElement>(null)
  const empty=useRef<HTMLButtonElement>(null)
  useLayoutEffect(()=>{
    const before=previous.current
    previous.current=items
    // Only repair lost focus. A user who has moved elsewhere keeps their place.
    const active=document.activeElement
    if(before.length===items.length || (active!==document.body && !active?.matches(':disabled')))return
    if(!items.length){empty.current?.focus();return}
    const index=items.findIndex((p,i)=>p!==before[i])
    list.current?.querySelectorAll<HTMLButtonElement>('button.load')[index<0?items.length-1:index]?.focus()
  },[items])
  if(!items.length) return <div className="empty surface">
    <Bookmark size={34}/><h2>{t('还没有预设',"No presets yet")}</h2><p>{t('保存当前外观，随时切换回来。',"Save this appearance to use it again.")}</p>
    <Button ref={empty} label={t('保存当前预设',"Save current appearance")} variant="primary" onClick={open} icon={<BookmarkPlus/>}/>
  </div>
  return <div ref={list} className="saved-grid">{items.map(p=><article key={p.name} className="saved surface">
    <button className="load" onClick={()=>apply(p)} aria-label={t('应用预设 ',"Apply preset ")+p.name}>
      <Cover design={p.design}/>
      <span className="saved-title">{p.name}</span>
      <span className="subtle">{theme(p.design.theme)} · {modes[p.design.mode]} · {densities[p.design.density]}</span>
    </button>
    <button className="icon-button remove" aria-label={t('删除预设 ',"Delete preset ")+p.name} title={t('删除预设',"Delete preset")} onClick={()=>remove(p)}><Trash2 size={16}/></button>
  </article>)}</div>
}

export function WindowPage({edge,onEdge,info,sidebar,changeSidebar}:{sidebar:SidebarStyle;changeSidebar:(next:SidebarStyle)=>void;edge:Edge;onEdge:(e:Edge)=>void;info:WindowMetrics|null}){
  const {t}=useNames()
  const text=!window.serein ? t('在桌面窗口中打开，才能调整实际外框。',"Open the desktop app to change the window frame.") : !info ? t('正在读取窗口…',"Reading window settings…") :
    info.maximized||info.snapped ? t('恢复普通窗口后可比较圆角。',"Restore this window to compare corners.") :
    edge==='native'||!info.shaped ? t('当前使用系统原生外框。',"The window is using the system frame.") :
    info.shadow ? t('窗口最大化或贴靠时，圆角和阴影会自动收起。',"Corners and shadows disappear when the window is maximized or snapped.") : t('已保留圆角，窗口阴影暂不可用。',"Corners are active. The window shadow is unavailable.")
  return <div className="content-block">
    <SidebarOptions layoutOnly value={sidebar} onChange={changeSidebar}/>
    <h2>{t('窗口圆角',"Window corners")}</h2>
    <div className="edges">
      {edges.map(key=><button key={key} className="surface edge" aria-pressed={key===edge}
        disabled={!window.serein} onClick={()=>onEdge(key)}>
        <span className="edge-sample" style={{borderTopLeftRadius:(key==='native'?8:Number(key))*2}}><i/><i/><i/></span>
        <strong>{key==='native'?t('系统原生',"System"):key+' px'}</strong>{edge===key&&<Check/>}
      </button>)}
    </div>
    <p className="subtle" role="status">{text}</p>
    {info&&<div className="setting-list surface">
      <Row label={t('窗口尺寸',"Window size")}><span>{info.width} × {info.height}</span></Row>
      <Row label={t('显示缩放',"Display scale")}><span>{Math.round(info.scale*100)}%</span></Row>
      <Row label={t('窗口状态',"Window state")}><span>{info.maximized?t('最大化',"Maximized"):info.snapped?t('已贴靠',"Snapped"):t('普通窗口',"Normal")}</span></Row>
    </div>}
  </div>
}
