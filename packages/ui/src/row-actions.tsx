/** @jsxRuntime automatic */
import { createRef, useEffect, useState, type RefObject } from 'react'
import { ContextMenu } from '@astryxdesign/core/ContextMenu'
import { TableCell, TableHeaderCell, type TablePlugin } from '@astryxdesign/core/Table'
import { DropdownMenu, type DropdownMenuOption } from '@astryxdesign/core/DropdownMenu'
import { Ellipsis } from 'lucide-react'
import type { Translate } from './provider'

export type GridAction = DropdownMenuOption
export type GridRowActions<T> = {
  describe: (row:T) => string
  items: (row:T) => GridAction[]
}

export const actionWidth = 80

function keepsNativeMenu(target:EventTarget) {
  const selection = window.getSelection()
  return target instanceof Element && (
    !!target.closest('input:not([type=checkbox]):not([type=radio]),textarea,select,[contenteditable],[role=textbox],a[href],[role=menu]') ||
    !!selection && !selection.isCollapsed && selection.containsNode(target, true)
  )
}

function ActionCell({label, items, trigger, viewport}:{
  label:string; items:GridAction[]; trigger:RefObject<HTMLElement|null>; viewport:RefObject<HTMLElement|null>
}) {
  const [open, setOpen] = useState(false)
  const [revision, reset] = useState(0)
  useEffect(() => {
    const row = trigger.current?.closest('tr')
    if (!open || !row) return
    // Astryx retains focused rows even after they scroll out of view. Close
    // only that row's menus without focusing its now offscreen button.
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting || !row.isConnected) return
      observer.disconnect()
      const focus = document.activeElement
      // The menu may be portalled outside the row. Leave unrelated controls alone.
      if (row.contains(focus) || focus?.closest('[role=menu]')) viewport.current?.focus({preventScroll:true})
      setOpen(false)
      reset(n => n + 1)
    })
    observer.observe(row)
    return () => observer.disconnect()
  }, [open,trigger,viewport])

  return <TableCell className="sr-action-cell">
    <ContextMenu key={revision} label={label} items={items} ref={trigger} onOpenChange={setOpen}>
      <DropdownMenu hasChevron={false} items={items} onOpenChange={setOpen}
        button={{label, size:'sm', variant:'ghost', isIconOnly:true, icon:<Ellipsis/>}}/>
    </ContextMenu>
  </TableCell>
}

// A data column with renderCell disables Astryx 0.7.25 row windowing. Append a
// fixed-size cell through the public flat-row plugin, reserving its width in
// the flexible data column's floor.
export function rowActionPlugin<T extends Record<string,unknown>>(
  actions:GridRowActions<T>, t:Translate, viewport:RefObject<HTMLElement|null>,
):TablePlugin<T> {
  return {
    rowModel:'flat',
    transformHeaderRow(props) {
      return {...props, children:<>{props.children}
        <TableHeaderCell scope="col" className="sr-action-cell" style={{width:actionWidth,minWidth:actionWidth}}>
          {t('操作', 'Actions')}
        </TableHeaderCell>
      </>}
    },
    transformBodyRow(props,row) {
      const label = t('更多操作', 'More actions') + ' · ' + actions.describe(row)
      const items = actions.items(row)
      const trigger = createRef<HTMLElement>()
      function show(target:EventTarget, clientX?:number, clientY?:number) {
        if (!trigger.current) return
        const opener = target instanceof HTMLElement && target.matches('button,input')
          ? target : trigger.current.querySelector('button')
        opener?.focus({preventScroll:true})
        trigger.current.dispatchEvent(new MouseEvent('contextmenu', {bubbles:true, cancelable:true, clientX, clientY}))
      }
      const {htmlProps} = props
      return {...props, htmlProps:{
        ...htmlProps,
        onContextMenu(event) {
          htmlProps.onContextMenu?.(event)
          if (event.defaultPrevented || event.target===trigger.current || keepsNativeMenu(event.target)) return
          event.preventDefault()
          show(event.target, event.clientX, event.clientY)
        },
        onKeyDown(event) {
          htmlProps.onKeyDown?.(event)
          if (event.defaultPrevented || keepsNativeMenu(event.target)) return
          if (event.key==='ContextMenu' || (event.shiftKey && event.key==='F10')) {
            event.preventDefault()
            if (!event.repeat) show(event.target)
          }
        },
      }, children:<>{props.children}
        <ActionCell label={label} items={items} trigger={trigger} viewport={viewport}/>
      </>}
    },
  }
}
