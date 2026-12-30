/** @jsxRuntime automatic */
import type { CSSProperties, ReactNode } from 'react'

type Pane={label:string;children:ReactNode}
import { useLayoutEffect, useRef, useState } from 'react'
import { useSerein } from '@serein/ui'

export function SplitLayout({label,list,children,detailLabel,side=280,resizable=false,collapsed=false,preferred,onResize}:Pane&{
  list:ReactNode;detailLabel:string;side?:number;resizable?:boolean;preferred?:number;collapsed?:boolean;onResize?:(width:number)=>void
}){
  const {t}=useSerein()
  const host=useRef<HTMLDivElement>(null)
  const [bounds,setBounds]=useState(0)
  const [width,setWidth]=useState(side)
  useLayoutEffect(()=>setWidth(side),[side])
  useLayoutEffect(()=>{
    if(!resizable)return
    const observer=new ResizeObserver(([entry])=>setBounds(entry.contentRect.width))
    observer.observe(host.current!)
    return ()=>observer.disconnect()
  },[resizable])
  const wide=resizable&&bounds>=620
  const max=Math.max(220,Math.min(440,Math.floor(bounds)-372))
  const clamp=(x:number)=>Math.round(Math.max(220,Math.min(max,x)))
  const change=(x:number)=>{const next=clamp(x);setWidth(next);onResize?.(next)}
  const size=clamp(preferred??width)
  const style:CSSProperties=collapsed||resizable&&!wide?{gridTemplateColumns:'minmax(0,1fr)'}:
    wide?{gridTemplateColumns:size+'px 20px minmax(0,1fr)'}:{'--list-width':Math.max(210,Math.min(400,side))+'px'} as CSSProperties
  return <div ref={host} className="sr-split" style={style}>
    <section hidden={collapsed} className="sr-master" aria-label={label}>{list}</section>
    {wide&&!collapsed&&<div role="separator" tabIndex={0} className="sr-divider"
      aria-label={t('调整列表宽度','Resize list')} aria-orientation="vertical"
      aria-valuemin={220} aria-valuemax={max} aria-valuenow={size}
      title={t('拖动或按左右键调整，双击还原','Drag or use arrow keys. Double-click to reset')}
      onPointerDown={e=>{if(e.button===0)e.currentTarget.setPointerCapture(e.pointerId)}}
      onPointerMove={e=>{if(e.currentTarget.hasPointerCapture(e.pointerId))change(e.clientX-host.current!.getBoundingClientRect().left-11)}}
      onDoubleClick={()=>change(side)}
      onKeyDown={e=>{
        const x=({ArrowLeft:size-12,ArrowRight:size+12,Home:220,End:max,Enter:side} as Record<string,number>)[e.key]
        if(x!==undefined){e.preventDefault();change(x)}
      }}/>}
    <section className="sr-detail" aria-label={detailLabel}>{children}</section>
  </div>
}
export function ConversationLayout({label,history,children,composer}:Pane&{history?:ReactNode;composer:ReactNode}){
  return <section aria-label={label} className="sr-conversation">
    {history&&<div className="sr-history">{history}</div>}
    <div className="sr-thread"><div className="sr-log" role="log">{children}</div>
      <div className="sr-compose">{composer}</div>
    </div>
  </section>
}
export function DashboardLayout({label,metrics,children}:Pane&{metrics:ReactNode}){
  return <section className="sr-dashboard" aria-label={label}>
    <div className="sr-metrics">{metrics}</div>{children}
  </section>
}
export function CompactLayout({label,actions,children,icon}:Pane&{actions?:ReactNode;icon?:ReactNode}){
  return <section className="sr-compact" aria-label={label}>
    <header>{icon}<h2>{label}</h2></header>{children}
    {actions&&<div className="actions">{actions}</div>}
  </section>
}
export type SettingsSection={id:string;title:string;content:ReactNode;enabled?:boolean;plain?:boolean}
export function SettingsCenter({sections}:{sections:SettingsSection[]}) {
  return <div className="sr-settings">{sections.filter(s=>s.enabled!==false&&s.content!=null).map(s=>
    <section key={s.id} aria-label={s.title}>
      <h2>{s.title}</h2>{s.plain?s.content:<div className="surface setting-list">{s.content}</div>}
    </section>
  )}</div>
}
