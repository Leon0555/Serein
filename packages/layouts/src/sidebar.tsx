/** @jsxRuntime automatic */
import { useState, useId, useRef, useLayoutEffect, type CSSProperties, type ReactNode } from 'react'
import { PanelLeftClose, PanelLeftOpen } from 'lucide-react'
import { LayoutGroup, motion, slide, useMatch } from '@serein/motion'
import { defaultSidebar, type SidebarStyle } from './sidebar-options'
import { useSerein } from '@serein/ui'

export type NavItem<P extends string>={id:P;label:string;icon:ReactNode;badge?:number;divider?:boolean;footer?:boolean}
export type SidebarProps<P extends string>={
  items:NavItem<P>[];current:P;onNavigate:(id:P)=>void;brand:ReactNode
  rail:number;collapsed:boolean;onRail:(width:number)=>void;onToggle:()=>void
  onDragging?:(dragging:boolean)=>void;actions?:ReactNode;children:ReactNode;overlay?:ReactNode
  sidebar?:SidebarStyle
  embedded?:boolean;desktop?:boolean;className?:string
}
const clamp=(w:number)=>Math.min(320,Math.max(168,w))
export function SidebarLayout<P extends string>({items,current,onNavigate,brand,rail,collapsed:preference,
  onRail,onToggle,onDragging,actions,children,sidebar=defaultSidebar,overlay,embedded=false,desktop=false,className=''}:SidebarProps<P>){
  const {ms,t}=useSerein()
  const narrow=useMatch('(max-width:960px)')
  const collapsed=preference||narrow
  const main=useRef<HTMLElement>(null)
  const [dragging,setDrag]=useState(false)
  const group=useId()
  const Content=embedded?'section':'main'
  const title=items.find(item=>item.id===current)?.label??''
  const drag=(v:boolean)=>{setDrag(v);onDragging?.(v)}
  useLayoutEffect(()=>{main.current?.scrollTo({top:0,behavior:'instant'})},[current])
  function item({id,label,icon,badge,divider}:NavItem<P>){
    return <div className="sr-nav-unit" key={id}>
      {divider&&<div className="nav-rule"/>}
      <button className="nav" aria-current={current===id?'page':undefined} aria-label={label}
        title={collapsed?label:undefined} onClick={()=>onNavigate(id)}>
        {current===id&&<motion.span layoutId="nav-position" className="highlight" transition={slide(ms)}/>}
        {icon}<span className="nav-text">{label}</span>{!!badge&&<small>{badge}</small>}
      </button>
    </div>
  }
  const toggle=collapsed?t('展开侧栏','Expand sidebar'):t('收起侧栏','Collapse sidebar')
  return <LayoutGroup id={group}>
    <div data-sidebar={sidebar.layout} data-tone={sidebar.tone} className={['shell sr-tone',desktop?'sr-desktop':'',collapsed?'collapsed':'',dragging?'dragging':'',className].filter(Boolean).join(' ')}
      style={{'--rail':(collapsed?64:clamp(rail))+'px'} as CSSProperties}>
      {desktop&&<div className="title-bar"/>}
      <aside>
        <div className="brand">{brand}</div>
        <nav aria-label={t('主导航','Main navigation')}>{items.filter(i=>!i.footer).map(item)}</nav>
        <div className="foot-nav">
          {items.filter(i=>i.footer).map(item)}
          <button className="icon-button collapse-key" title={narrow?t('加宽窗口后可展开侧栏','Widen the window to expand'):(toggle+' · Ctrl+B')}
            aria-label={toggle} aria-expanded={!collapsed} disabled={narrow} onClick={onToggle}>
            {collapsed?<PanelLeftOpen/>:<PanelLeftClose/>}
          </button>
        </div>
        {!collapsed&&<div className="resize-grip" role="separator" aria-label={t('侧栏宽度','Sidebar width')} aria-orientation="vertical"
          aria-valuemin={168} aria-valuemax={320} aria-valuenow={rail} tabIndex={0}
          onKeyDown={e=>{const sizes:Record<string,number>={Home:168,End:320,ArrowLeft:rail-8,ArrowRight:rail+8}
            if(Object.hasOwn(sizes,e.key)){e.preventDefault();onRail(clamp(sizes[e.key]))}}}
          onPointerDown={e=>{if(e.button===0){e.currentTarget.setPointerCapture(e.pointerId);drag(true)}}}
          onPointerMove={e=>{if(e.currentTarget.hasPointerCapture(e.pointerId)){
            const left=e.currentTarget.parentElement!.getBoundingClientRect().left
            onRail(clamp(Math.round(e.clientX-left)))
          }}}
          onLostPointerCapture={()=>drag(false)} onDoubleClick={()=>onRail(200)}/>}
      </aside>
      <Content className="shell-main" ref={main} aria-label={title}>
        <div key={current} className="page">
          <header className="page-head"><h1>{title}</h1>{actions}</header>
          {children}
        </div>
      </Content>
      {overlay}
    </div>
  </LayoutGroup>
}
