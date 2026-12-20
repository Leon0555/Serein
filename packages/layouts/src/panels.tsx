/** @jsxRuntime automatic */
import type { CSSProperties, ReactNode } from 'react'

type Pane={label:string;children:ReactNode}
export function SplitLayout({label,list,children,detailLabel,side=280}:Pane&{list:ReactNode;detailLabel:string;side?:number}){
  return <div className="sr-split" style={{'--list-width':Math.max(210,Math.min(400,side))+'px'} as CSSProperties}>
    <section className="sr-master" aria-label={label}>{list}</section>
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
