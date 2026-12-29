/** @jsxRuntime automatic */
import { useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createReorderable } from '@astryxdesign/core'
import { List, ListItem } from '@astryxdesign/core/List'
import { Button, useSerein } from '@serein/ui'
import { ArrowDown, ArrowUp, Pencil, Trash2, Undo2 } from 'lucide-react'
import type { AssetEntry } from './assets'
import type { Command } from './commands'
import { usePageSelection } from './selection'

type Item = {id:string; name:string}
type Draft = Item & {error?:string}

/** The application owns the draft. A validation error leaves the input editable. */
export function InlineRename({value,error,onChange,onSave,onCancel,onLeave}:{
  value:string; error?:string; onLeave?:(event?:Event)=>boolean; onChange:(name:string)=>void; onSave:()=>void; onCancel:()=>void
}) {
  const {t}=useSerein()
  const field=useRef<HTMLInputElement>(null)
  const message=useId()
  const composing=useRef(false)
  useLayoutEffect(()=>{
    const input=field.current
    if(input){input.focus();input.setSelectionRange(0,input.value.lastIndexOf('.')>0?input.value.lastIndexOf('.'):input.value.length)}
  },[])
  useLayoutEffect(()=>{if(error)field.current?.focus()},[error])
  const leaving=useRef(false)
  // Commit before the next action. Never take focus back from its destination.
  useLayoutEffect(()=>{
    if(!onLeave)return
    const outside=(e:Event)=>{
      if(e.target===field.current)return
      if(leaving.current)return
      if(composing.current || !onLeave(e)){
        e.preventDefault()
        e.stopPropagation()
        field.current?.focus()
      }else leaving.current=true
    }
    const doc=field.current!.ownerDocument
    const events=['pointerdown','click','contextmenu']
    events.forEach(type=>doc.addEventListener(type,outside,true))
    return ()=>events.forEach(type=>doc.removeEventListener(type,outside,true))
  },[onLeave])
  return <div className="sr-inline-name"
    onCompositionStart={()=>{composing.current=true}}
    onCompositionEnd={()=>{composing.current=false}}
    onKeyDownCapture={e=>{
      if(e.target!==field.current || !['Enter','Escape'].includes(e.key))return
      e.stopPropagation()
      if(composing.current||e.nativeEvent.isComposing||e.keyCode===229)return
      e.preventDefault()
      if(!e.repeat)(e.key==='Escape'?onCancel:onSave)()
    }}>
    <input ref={field} aria-label={t('新文件名','New file name')} value={value}
      aria-invalid={!!error} aria-describedby={error?message:undefined}
      onBlur={()=>{
        if(!onLeave||composing.current||leaving.current||!document.hasFocus())return
        leaving.current=onLeave()
        if(!leaving.current)field.current?.focus()
      }}
      onChange={e=>onChange(e.currentTarget.value)}/>
    {error&&<span id={message} role="alert">{error}</span>}
  </div>
}

/** Both the handle and the visible buttons move by stable key. */
export function ReorderList<T extends Item>({items,onChange,label}:{
  items:readonly T[]; onChange:(items:T[])=>void; label:string
}) {
  const {t}=useSerein()
  const handles=useRef<HTMLDivElement>(null)
  const [announcement,announce]=useState('')
  const move=({key,to}:{key:string|number;to:number})=>{
    const from=items.findIndex(item=>item.id===key)
    if(from<0||to<0||to>=items.length||to===from)return
    const next=items.slice()
    const [item]=next.splice(from,1)
    next.splice(to,0,item)
    onChange(next)
    announce(t(item.name+' 已移到第 '+(to+1)+' 位',item.name+' moved to position '+(to+1)))
  }
  const current=useRef(move)
  useLayoutEffect(()=>{current.current=move})
  const reorderable=useMemo(()=>createReorderable({onReorder:move=>current.current(move),handle:{placement:'start',revealBehavior:'always'}}),[])
  return <div ref={handles} className="sr-sort-list">
    <List aria-label={label} reorderable={reorderable} hasDividers>
      {items.map(({id,name},i)=><ListItem key={id} itemKey={id} label={name}
        endContent={<div className="sr-move-actions" data-move-id={id}>
          {[-1,1].map(step=><Button key={step} size="sm" variant="ghost" isIconOnly
            label={(step<0?t('上移','Move up'):t('下移','Move down'))+' '+name} icon={step<0?<ArrowUp/>:<ArrowDown/>}
            isDisabled={i+step<0||i+step>=items.length}
            onClick={()=>{
              move({key:id,to:i+step})
              requestAnimationFrame(()=>{
                const group=Array.from(handles.current?.querySelectorAll<HTMLElement>('[data-move-id]')??[]).find(g=>g.dataset.moveId===id)
                if(group&&!group.contains(document.activeElement))group.querySelector<HTMLButtonElement>('button:enabled')?.focus()
              })
            }}/>)}
        </div>}/>)}
    </List>
    <span role="status" className="sr-hidden-count">{announcement}</span>
  </div>
}

export type AssetEditor = ReturnType<typeof useAssetEditor>
/** An in-memory projection. Input order and the caller's data are never mutated. */
export function useAssetEditor(source:readonly AssetEntry[]) {
  const {t}=useSerein()
  const selection=usePageSelection()
  const [names,setNames]=useState(new Map<string,string>())
  const [hidden,hide]=useState(new Set<string>())
  const [undo,setUndo]=useState<string[]>([])
  const [draft,edit]=useState<Draft>()
  const [target,focus]=useState<string>()
  const files=source.filter(f=>!hidden.has(f.id)).map(f=>({...f,name:names.get(f.id)??f.name}))
  const selected=selection.ids
  function rename(id:string) {
    const row=files.find(f=>f.id===id)
    if(!row||draft)return
    selection.choose(id,'replace')
    edit({id,name:row.name})
  }
  function save(restore=true){
    if(!draft)return true
    const {id}=draft
    const name=draft.name.trim()
    const row=files.find(f=>f.id===id)
    if(!row)return false
    const invalid=!name||/[\\/:*?"<>|\u0000-\u001f]/.test(name)||name.endsWith('.')
    const duplicate=source.some(f=>(!hidden.has(f.id)||undo.includes(f.id))&&f.folder===row.folder&&f.id!==id&&(names.get(f.id)??f.name).toLowerCase()===name.toLowerCase())
    if(invalid||duplicate){
      edit({...draft,error:invalid?t('请输入有效文件名','Enter a valid file name'):t('此目录已有同名文件','This name is already taken')})
      return false
    }
    setNames(new Map(names).set(id,name))
    edit(undefined)
    if(restore)focus(id)
    return true
  }
  const commands:Command[]=[
    {id:'asset-rename',label:t('重命名','Rename'),icon:<Pencil/>,disabled:selected.length!==1,run:()=>rename(selected[0])},
    {id:'asset-remove',label:t('移出素材库','Remove from library'),icon:<Trash2/>,disabled:!selected.length,run:()=>{
      if(draft||!selected.length)return
      hide(new Set([...hidden,...selected]));setUndo(selected.slice())
    }},
    {id:'asset-undo',label:t('撤销移出','Undo removal'),icon:<Undo2/>,disabled:!undo.length,run:()=>{
      if(draft||!undo.length)return
      hide(new Set([...hidden].filter(id=>!undo.includes(id))));focus(undo[0]);setUndo([])
    }},
  ]
  return {files,draft,edit,save,rename,undo,target,focus,
    cancel:()=>{edit(undefined);focus(draft?.id)},
    selection:{...selection,commands:[...selection.commands,...commands].map(cmd=>draft?{...cmd,disabled:true}:cmd)}}
}
