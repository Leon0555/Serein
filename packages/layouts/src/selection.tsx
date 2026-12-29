/** @jsxRuntime automatic */
import { useCallback, useLayoutEffect, useRef, useState, type ReactNode, type Ref, type RefObject } from 'react'
import { ContextMenu } from '@astryxdesign/core/ContextMenu'
import { DropdownMenu } from '@astryxdesign/core/DropdownMenu'
import { CheckCheck, Copy, Ellipsis, X } from 'lucide-react'
import { Button, useSerein } from '@serein/ui'
import type { Command } from './commands'

type Entry = {id:string; name:string}
type Selection = {page:Entry[]; key:string; ids:string[]; anchor?:string}
const empty:Selection = {page:[],key:'',ids:[]}

/** Keys must be unique within a page. The caller owns the rows. */
export function usePageSelection() {
  const { t } = useSerein()
  const [state, set] = useState(empty)
  const [feedback, report] = useState('')
  const current = useRef(state)
  useLayoutEffect(() => { current.current = state; report('') }, [state])
  const sync = useCallback((key:string, page:Entry[]) => {
    set(prev => key === prev.key ? prev : {page,key,ids:[]})
  }, [])
  function choose(id:string, mode:'context'|'replace'|'toggle'|'range') {
    set(prev => {
      const {page, ids, anchor} = prev
      if (mode === 'context' && ids.includes(id)) return prev
      const order = page.map(item => item.id)
      const index = order.indexOf(id)
      if (index < 0) return prev
      if (mode === 'range') {
        const start = anchor ? order.indexOf(anchor) : 0
        return {...prev, anchor:order[start], ids:order.slice(Math.min(start,index),Math.max(start,index)+1)}
      }
      const next = mode === 'toggle' ? order.filter(key => ids.includes(key) !== (key === id)) : [id]
      return {...prev, ids:next, anchor:id}
    })
  }
  const {ids,page} = state
  const commands:Command[] = [
    {id:'selection-copy',label:t('复制名称','Copy names'),icon:<Copy/>,disabled:!ids.length,run:async()=>{
      if (current.current !== state || !ids.length) return
      try {
        await navigator.clipboard.writeText(page.filter(row=>ids.includes(row.id)).map(row=>row.name).join('\n'))
        if (current.current === state) report(t('已复制','Copied'))
      } catch {
        if (current.current === state) report(t('复制失败','Copy failed'))
      }
    }},
    {id:'selection-all',label:t('全选本页','Select page'),icon:<CheckCheck/>,disabled:ids.length===page.length,
      run:()=>set(prev=>prev!==state?prev:{...prev,anchor:page[0]?.id,ids:page.map(row=>row.id)})},
    {id:'selection-clear',label:t('取消选择','Clear selection'),icon:<X/>,disabled:!ids.length,
      run:()=>set(prev=>prev!==state?prev:{...prev,anchor:undefined,ids:[]})},
  ]
  return {sync, ids, commands, choose, feedback}
}
export type PageSelection = ReturnType<typeof usePageSelection>

export function useSelectionScope(selection:PageSelection|undefined, scope:string, page:readonly Entry[]) {
  const sync = selection?.sync
  const key = JSON.stringify([scope,page.map(({id,name})=>[id,name])])
  useLayoutEffect(()=>{sync?.(key,page.map(({id,name})=>({id,name})))},[sync,key])
  useLayoutEffect(()=>()=>sync?.('',[]),[sync])
}

function menuItems(commands:Command[]) {
  return commands.map(({id,label,disabled,run})=>({id,label,isDisabled:disabled,onClick:run}))
}

export function SelectionMenu({selection,entry,children,onRename}:{
  selection:PageSelection;entry:Entry;children:ReactNode;onRename?:()=>void
}) {
  const {t}=useSerein()
  const {ids,commands,choose}=selection
  const id=entry.id
  return <ContextMenu label={t('文件操作','File actions')} items={menuItems(commands)}>
    <button type="button" className="sr-file-button" aria-pressed={ids.includes(id)}
      aria-label={entry.name} data-file-id={id} aria-haspopup="menu"
      onContextMenu={e=>{ e.currentTarget.focus(); choose(id,'context') }}
      onClick={e=>choose(id,e.shiftKey?'range':e.ctrlKey||e.metaKey?'toggle':'replace')}
      onKeyDown={e=>{
        if (e.nativeEvent.isComposing || e.altKey) return
        const key=e.key
        if(key==='F2'&&onRename){e.preventDefault();if(!e.repeat)onRename();return}
        if (key==='ContextMenu'||(key==='F10'&&e.shiftKey)) {choose(id,'context');return}
        if (key==='ArrowUp'||key==='ArrowDown') {
          e.preventDefault()
          const rows=Array.from(e.currentTarget.closest('ul')!.querySelectorAll<HTMLButtonElement>('[data-file-id]'))
          const next=rows[rows.indexOf(e.currentTarget)+(key==='ArrowUp'?-1:1)]
          next?.focus()
          if(next && e.shiftKey) choose(next.dataset.fileId!,'range')
        } else if ((e.metaKey||e.ctrlKey) && key.toLowerCase()==='a') {
          e.preventDefault();commands[1].run()
        } else if (key==='Escape'&&ids.length) {
          e.preventDefault();commands[2].run()
        } else if (key===' ') {
          e.preventDefault();if(!e.repeat)choose(id,e.shiftKey?'range':'toggle')
        }
      }}>{children}</button>
  </ContextMenu>
}

export function SelectionToolbar({selection,children,removed=0,group,undoRef,moreRef,undoHint}:{
  selection:PageSelection;children:ReactNode;removed?:number;group?:readonly string[];undoRef?:Ref<HTMLButtonElement>
  moreRef?:RefObject<HTMLButtonElement|null>; undoHint?:string
}) {
  const {t}=useSerein()
  const {ids,commands,feedback}=selection
  const [copy,all,clear,rename,remove,undo]=commands
  const count=ids.length
  const [dismissedGroup,dismiss]=useState<readonly string[]>()
  const dismissed=!!group && dismissedGroup===group
  const local=useRef<HTMLButtonElement>(null)
  const more=moreRef??local
  const summary=undoHint??t('已移出 '+removed+' 项',removed+' removed')
  useLayoutEffect(()=>dismiss(undefined),[group])
  return <div className="sr-file-actions" role="group" aria-label={t('本页操作','Page actions')}>
    <span className={count?'sr-count':'sr-hidden-count'} role="status">
      {t('已选 '+count+' 项',count+' selected')}{feedback&&' · '+feedback}
    </span>
    {!count && (!undo||undo.disabled||dismissed) && children}
    {!count && undo&&!undo.disabled&&!dismissed && <><span role="status" className="sr-count sr-removal" title={summary}>{summary}</span><Button ref={undoRef} size="sm" variant="ghost" label={undo.label} icon={undo.icon} onClick={undo.run}/><Button size="sm" variant="ghost" label={t('收起提示','Dismiss notice')} isIconOnly icon={<X/>} onClick={()=>{dismiss(group); more.current?.focus()}}/></>}
    {count===1 && rename && <Button isIconOnly label={rename.label} icon={rename.icon} size="sm" variant="ghost" onClick={rename.run}/>}
    {count>0 && remove && <Button isIconOnly label={remove.label} icon={remove.icon} size="sm" variant="ghost" onClick={remove.run}/>}
    {count>0 && <Button size="sm" variant="ghost" label={copy.label} icon={copy.icon} onClick={copy.run}/>}
    {count>0 && <Button size="sm" variant="ghost" label={clear.label} icon={clear.icon} isIconOnly onClick={()=>{clear.run(); more.current?.focus()}}/>}
    <DropdownMenu hasChevron={false} items={menuItems(commands)}
      button={{ref:more,label:t('更多操作','More actions'),size:'sm',variant:'ghost',isIconOnly:true,icon:<Ellipsis/>,isDisabled:!rename&&!count&&all.disabled}}/>
  </div>
}
