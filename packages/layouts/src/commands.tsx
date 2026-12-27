/** @jsxRuntime automatic */
import { useMemo, useEffect, useRef, useState, type ReactNode } from 'react'
import { CommandPalette, CommandPaletteInput } from '@astryxdesign/core/CommandPalette'
import { createStaticSource } from '@astryxdesign/core/Typeahead'
import { useSerein } from '@serein/ui'

export type Command={id:string;disabled?:boolean;label:string;keywords?:string[];icon?:ReactNode;shortcut?:string;run:()=>void}
export function useAppKeys({commands,settings,sidebar,commandShortcut=true}:{
  commands?:boolean;commandShortcut?:boolean;settings?:()=>void;sidebar?:()=>void
}){
  const [open,show]=useState(false)
  useEffect(()=>{
    if(!commands)show(false)
    function handle(e:KeyboardEvent){
      if(e.defaultPrevented||e.isComposing||e.keyCode===229||e.repeat||e.altKey||e.shiftKey||!(e.metaKey||e.ctrlKey))return
      if(document.querySelector('dialog[open], [role="dialog"], [aria-expanded="true"][aria-haspopup="listbox"]'))return
      const key=e.key.toLowerCase()
      if(commands&&commandShortcut&&key==='k'){e.preventDefault();show(true)}
      if(settings&&key===','){e.preventDefault();settings()}
      if(sidebar&&key==='b'&&!(e.target instanceof Element&&e.target.closest('input,textarea,[contenteditable=true]'))){
        e.preventDefault();sidebar()
      }
    }
    window.addEventListener('keydown',handle)
    return ()=>window.removeEventListener('keydown',handle)
  },[commands,settings,sidebar,commandShortcut])
  return {open:!!commands&&open,show}
}
export function CommandMenu({commands,close}:{commands:Command[];close:()=>void}){
  const {t}=useSerein()
  const executed=useRef(false)
  const source=useMemo(()=>createStaticSource(commands.filter(item=>!item.disabled),{keywords:item=>[item.label,...item.keywords??[]]}),[commands])
  const label=t('搜索页面或操作','Find a page or action')
  const execute=(item:Command)=>{
    if(item.disabled||executed.current)return
    executed.current=true
    close()
    requestAnimationFrame(item.run)
  }
  return <div onKeyDownCapture={event=>{
    if(event.key!=='Enter'||!(event.target instanceof HTMLInputElement))return
    // Never run a command while accepting an IME suggestion.
    if(event.nativeEvent.isComposing||event.nativeEvent.keyCode===229){event.stopPropagation();return}
    if(event.repeat){event.preventDefault();event.stopPropagation();return}
    const query=event.target.value.trim()
    if(!query||event.target.getAttribute('aria-activedescendant'))return
    const matches=source.search(query)
    if(Array.isArray(matches)&&matches.length===1){
      event.preventDefault()
      event.stopPropagation()
      execute(matches[0])
    }
  }}>
  <CommandPalette isOpen label={t('命令面板','Command palette')} searchSource={source}
    onOpenChange={v=>{if(!v)close()}} width="min(540px,calc(100dvw - 36px))" maxHeight="min(490px,80dvh)"
    input={<CommandPaletteInput hasAutoFocus label={label} placeholder={label}/>}
    onValueChange={id=>{
      const command=commands.find(c=>c.id===id)
      if(command)execute(command)
    }}
    emptySearchText={t('没有匹配的页面或操作','No matching pages or actions')}
    renderItem={item=><div className="sr-command">{item.icon}<span>{item.label}</span>{item.shortcut&&<kbd>{item.shortcut}</kbd>}</div>}/>
  </div>
}
