/** @jsxRuntime automatic */
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { FileImage, FileText, Folder, FolderOpen, Folders, FilterX } from 'lucide-react'
import { Breadcrumbs, Button, MultiSelector, Pagination, TimePicker, TreeList, useSerein, type TreeListItemData, type TreeListVariant } from '@serein/ui'

import { SelectionMenu, SelectionToolbar, useSelectionScope, type PageSelection } from './selection'
import { InlineRename, type AssetEditor } from './editing'
import type { AssetFilters } from './filters'
function extension(name: string) {
  const dot = name.lastIndexOf('.')
  return dot < 1 ? '' : name.slice(dot + 1).toUpperCase()
}

function FilterBar({ filters, extensions }: { filters: AssetFilters; extensions: string[] }) {
  const { t } = useSerein()
  return <div className="sr-asset-filters">
    <MultiSelector ref={filters.typeField} label={t('文件类型', 'File type')} hasSearch hasClear
      value={filters.types} onChange={filters.setTypes} options={extensions}
      searchPlaceholder={t('搜索类型', 'Search types')}
      emptySearchText={t('未找到类型', 'No types found')}
      formatValue={items => items.length > 2 ? t('已选 ' + items.length + ' 种', items.length + ' types')
        : items.map(item => item.label).join(', ')}
      placeholder={t('全部类型', 'All types')}/>
    <TimePicker ref={filters.timeField} label={t('更新不早于', 'Updated since')}
      value={filters.time} onChange={filters.setTime}/>
    <Button label={t('清除筛选','Clear filters')} variant="ghost" isIconOnly icon={<FilterX/>}
      isDisabled={!filters.active} onClick={()=>{filters.clear(); filters.typeField.current?.focus()}}/>
  </div>
}

export type AssetFolder = { id: string; label: string; children?: readonly AssetFolder[] }
export type AssetEntry = { id: string; folder: string; name: string; time: string; size: string }

type Column='name'|'size'|'time'
type Sort={column:Column;descending:boolean}
function bytes(value:string) {
  const match=/^([\d.]+)\s*([KMGT]?)I?B$/i.exec(value.trim())
  return match ? Number(match[1])*1024**' KMGT'.indexOf(match[2].toUpperCase()||' ') : 0
}
function pathTo(node: AssetFolder, id: string): AssetFolder[] | undefined {
  if (node.id === id) return [node]
  for (const child of node.children ?? []) {
    const path = pathTo(child, id)
    if (path) return [node, ...path]
  }
}

/** Application-owned data and current directory. No file system operations. */
export function AssetLibrary({ root, current, onNavigate, files, pageSize = 10, treeVariant, filters, selection, editor }: {
  root: AssetFolder
  current: string
  onNavigate: (id: string) => void
  files: readonly AssetEntry[]
  pageSize?: number
  treeVariant?: TreeListVariant
  filters?: AssetFilters
  selection?: PageSelection
  editor?: AssetEditor
}) {
  const { t, design } = useSerein()
  const path = pathTo(root, current)
  const tree = useRef<HTMLDivElement>(null)
  const [seed, setSeed] = useState(() => ({ serial: 0, open: new Set(path?.slice(0,-1).map(n => n.id)) }))
  // Astryx owns disclosure. Re-seed only when a path jump enters a collapsed branch.
  // Reading the visible rows' public ARIA state preserves unrelated open branches.
  useLayoutEffect(() => {
    if (!tree.current) return
    const open = new Set<string>()
    for (const label of tree.current.querySelectorAll<HTMLElement>('[data-folder-id]')) {
      const row = label.closest('[role="treeitem"]')
      if (row?.getAttribute('aria-expanded') === 'true') open.add(label.dataset.folderId!)
    }
    const branch = path?.slice(0, -1) ?? []
    if (branch.some(n => !open.has(n.id))) {
      for (const n of branch) open.add(n.id)
      setSeed(previous => ({ serial: previous.serial + 1, open }))
    }
  }, [current, root.id])
  useLayoutEffect(() => {
    tree.current?.querySelector('[aria-selected="true"] .sr-folder-label')
      ?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [current, root.id, seed.serial])
  const label = t('素材目录', 'Folders')
  const density = { compact: 'compact', standard: 'balanced', relaxed: 'spacious' } as const
  const item = (node: AssetFolder): TreeListItemData => ({
    id: node.id,
    label: <span className="sr-folder-label" data-folder-id={node.id} title={node.label}>{node.label}</span>,
    children: node.children?.map(item),
    startContent: node.id === current ? <FolderOpen size={16} aria-hidden/> : <Folder size={16} aria-hidden/>,
    isSelected: node.id === current,
    isExpanded: seed.open.has(node.id),
    onClick: () => { if (node.id !== current) onNavigate(node.id) },
  })
  const folder = path ? files.filter(file => file.folder === current) : []
  const since = filters?.time.committed
  const rows = filters?.time.invalid ? [] : folder.filter(file =>
    (!filters?.types.length || filters.types.includes(extension(file.name))) && (!since || file.time >= since))
  const [sort,order]=useState<Sort>()
  if(sort){
    const {column,descending}=sort
    rows.sort((x,y)=>{
      const diff=column==='size'?bytes(x.size)-bytes(y.size):column==='time'?x.time.localeCompare(y.time):
        (x.name.toLowerCase()<y.name.toLowerCase()?-1:x.name.toLowerCase()>y.name.toLowerCase()?1:0)
      return descending?-diff:diff
    })
  }
  const scope = JSON.stringify([root.id, current, filters?.types, since,sort])
  const size = Number.isSafeInteger(pageSize) && pageSize > 0 ? pageSize : 10
  const [position, move] = useState({ scope, page: 1 })
  const page = position.scope === scope ? Math.min(position.page, Math.max(1, Math.ceil(rows.length / size))) : 1
  useEffect(() => {
    if (position.scope !== scope || position.page !== page) move({ scope, page })
  }, [scope, page, position])
  const visible = rows.slice((page - 1) * size, page * size)
  useSelectionScope(selection, JSON.stringify([scope,page,size]), visible)
  const list=useRef<HTMLUListElement>(null)
  const nextRow=useRef<string|undefined>(undefined)
  const undoButton=useRef<HTMLButtonElement>(null)
  const more=useRef<HTMLButtonElement>(null)
  const [receipt,report]=useState('')
  const destination=(id?:string)=>id&&id!==current?
    pathTo(root,id)?.slice(-2).map(node=>node.label).join(' / '):undefined
  const folderHint=destination(editor?.undoFolder)
  const undoHint=folderHint ? t('恢复至 '+folderHint,'Restore to '+folderHint) :
    editor?.nextName ? t('还可恢复「'+editor.nextName+'」','Restore “'+editor.nextName+'”') :
    editor?.afterUndo ? t('还可恢复 '+editor.undo.length+' 项',editor.undo.length+' more to restore') : undefined
  useEffect(()=>{
    if(!receipt)return
    const timer=setTimeout(()=>report(''),3000)
    return ()=>clearTimeout(timer)
  },[receipt])
  useLayoutEffect(()=>report(''),[scope,editor?.undo.length,selection?.ids.length])
  const previous=useRef({scope,page,visible,undo:editor?.undo})
  // Resolve a removal against the old visual order, then focus the same slot in
  // the new order. A clamped page ends at the predecessor of the removed row.
  useLayoutEffect(()=>{
    const before=previous.current
    if(editor?.undo.length && before.undo!==editor.undo && before.scope===scope){
      const slot=before.visible.findIndex(file=>editor.undo.includes(file.id))
      if(slot>=0){
        const row=visible[page<before.page ? visible.length-1 : Math.min(slot,visible.length-1)]
        if(row) editor.focus(row.id)
        else if(selection?.ids.length) return // Wait for the empty toolbar to replace the selection.
        else undoButton.current?.focus()
      }
    }
    previous.current={scope,page,visible,undo:editor?.undo}
  })
  const draft=editor?.draft
  // A batch can intersect the current filters only in part. Prefer a visible
  // member without changing the caller's directory, filters or selection.
  const restoring=editor?.restoring
  const target=(restoring&&rows.find(f=>restoring.includes(f.id))?.id)??editor?.target??draft?.id
  useLayoutEffect(()=>{
    if(!target||!editor)return
    const position=rows.findIndex(f=>f.id===target)
    if(position>=0 && Math.floor(position/size)+1!==page){
      move({scope,page:Math.floor(position/size)+1})
      return
    }
    if(draft)return
    const button=Array.from(list.current?.querySelectorAll<HTMLButtonElement>('[data-file-id]')??[]).find(b=>b.dataset.fileId===target)
    if(button && nextRow.current===target)selection?.choose(target,'replace')
    nextRow.current=undefined
    if(restoring && position<0){
      const folder=destination(files.find(f=>f.id===target)?.folder)
      report(folder?t('已恢复至 '+folder,'Restored to '+folder):t('已恢复，不符合当前筛选','Restored outside the current filters'))
      more.current?.focus()
    }else button?.focus()
    editor.focus(undefined)
  },[target,page,draft?.id])
  const heading=(column:Column,label:string)=>{
    const active=sort?.column===column
    const direction=active?(sort.descending?t('降序','Descending'):t('升序','Ascending')):undefined
    return <button type="button" aria-pressed={active} title={active&&sort.descending?t('恢复原顺序','Restore original order'):label}
      aria-label={t('按'+label+'排序','Sort by '+label)} aria-description={direction}
      onClick={()=>order(!active?{column,descending:false}:sort.descending?undefined:{column,descending:true})}>
      {label}<span aria-hidden>{active?(sort.descending?'↓':'↑'):'↕'}</span>
    </button>
  }
  const caption = <div className="sr-library-caption">
    {heading('name',t('文件名','Name'))}{heading('size',t('大小','Size'))}{heading('time',t('更新时间','Updated'))}
  </div>
  return <div className="sr-library">
    <div className="sr-library-grid">
      <section aria-label={label} className="sr-library-tree">
        <h3><Folders size={17} aria-hidden/>{label}</h3>
        <TreeList ref={tree} key={root.id + ':' + seed.serial} aria-label={label}
          items={[item(root)]} density={density[design.density]} variant={treeVariant}/>
      </section>
      <section aria-label={t('素材文件', 'Files')} className="sr-library-files">
        <div>{path ? <Breadcrumbs items={path} onNavigate={onNavigate}/> : <h3>{t('目录不存在','Folder unavailable')}</h3>}
        {filters && <FilterBar filters={filters} extensions={[...new Set(files.map(file => extension(file.name)).filter(Boolean))]}/>}
        </div>
        {draft ? <div className="sr-file-actions">{caption}</div> : selection ? <SelectionToolbar selection={selection} undoRef={undoButton} moreRef={more} undoHint={undoHint} removed={editor?.undo.length} group={editor?.undo}>{caption}</SelectionToolbar> : caption}
        <ul ref={list} aria-label={t('文件列表','File list')}>
          {visible.map(file => {
            const Icon = /\.(png|svg|jpe?g|webp)$/i.test(file.name) ? FileImage : FileText
            const editing=editor&&draft?.id===file.id
            const cells = <>
              <span className="sr-asset-title"><i><Icon size={17} aria-hidden/></i>{editing?
                <InlineRename value={draft.name} error={draft.error} onChange={name=>editor.edit({id:file.id,name})}
                  onSave={()=>editor.save()} onLeave={event=>{
                    if(!editor.save(false))return false
                    // Sorting or a changed extension may move the row under the pointer.
                    const hit=event?.target instanceof Element?event.target.closest<HTMLElement>('[data-file-id]'):null
                    if(hit && list.current?.contains(hit) && event instanceof MouseEvent &&
                        event.button===0 && !event.ctrlKey && !event.metaKey && !event.shiftKey){
                      nextRow.current=hit.dataset.fileId
                      editor.focus(nextRow.current)
                    }
                    return true
                  }} onCancel={editor.cancel}/>:
                <span title={file.name}>{file.name}</span>}</span>
              <span>{file.size}</span><span>{file.time}</span>
            </>
            return <li className={selection ? "sr-file-selectable" : undefined} key={file.id}>{editing?<div className="sr-file-button sr-editing">{cells}</div>:selection ?
              <SelectionMenu onRename={editor?()=>editor.rename(file.id):undefined} entry={file} selection={selection}>{cells}</SelectionMenu> : cells}</li>
          })}
        </ul>
        {rows.length > 0 && <footer className="sr-asset-paging">
          <span className="sr-asset-summary" role="status" title={receipt||undefined}>{receipt||t('共 ' + rows.length + ' 项', rows.length + (rows.length === 1 ? ' item' : ' items'))}</span>
          {rows.length > size && <Pagination size="sm" label={t('文件分页','File pages')} page={page}
            pageSize={size} totalItems={rows.length} onChange={value => move({ scope, page: value })}/>}
        </footer>}
        {filters?.time.invalid ? <div className="sr-library-empty" role="status"><span>{t('请修正时间后查看结果', 'Correct the time to see results')}</span><small>{t('请输入 00:00 至 23:59 的时间', 'Enter a time from 00:00 to 23:59')}</small>{receipt&&<small>{receipt}</small>}</div>
          : !rows.length && <div className="sr-library-empty" role="status"><FolderOpen size={24} aria-hidden/>{folder.length ? t('没有匹配的文件', 'No matching files') : t('此目录为空','This folder is empty')}{receipt&&<small>{receipt}</small>}</div>}
      </section>
    </div>
  </div>
}
