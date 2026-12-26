/** @jsxRuntime automatic */
import { useState, useMemo, useCallback, useRef, useLayoutEffect, type ReactNode } from 'react'
import { Table, pixel, proportional, useTableRowsVirtualization, useTableColumnResize, useTableSelection,
  useTableSortableState, useTableSortable, useTableStickyColumns, type TableColumn, type TableSortState, type TablePlugin } from '@astryxdesign/core/Table'
import { Columns3, RotateCcw } from 'lucide-react'
import { scales } from '@serein/tokens'
import { Button, CheckboxInput, Modal, Range } from './controls'
import { useSerein } from './provider'
import { actionWidth, rowActionPlugin, type GridRowActions } from './row-actions'

export type { GridAction, GridRowActions } from './row-actions'

export type GridColumn<T> = {
  key:string; label:string; width?:number; required?:boolean; sortable?:boolean
  cellClass?:(row:T)=>string; render?:(row:T)=>ReactNode; compare?:(a:T,b:T)=>number; align?:'start'|'end'|'center'
}
type Prefs = {hidden:string[];widths:Record<string,number>;sort:TableSortState}
const fresh=():Prefs=>({hidden:[],widths:{},sort:[]})
const min=90,max=520
const bound=(w:number)=>Math.max(min,Math.min(max,Math.round(w)))
function read<T>(id:string,columns:GridColumn<T>[]):Prefs{
  try {
    const raw=localStorage.getItem(id)
    if(!raw)return fresh()
    const parsed:Prefs=JSON.parse(raw)
    const hidden=columns.filter((c,i)=>i&& !c.required&&parsed.hidden.includes(c.key)).map(c=>c.key)
    const widths=Object.fromEntries(columns.flatMap(c=>{
      const n=parsed.widths[c.key]
      return Number.isFinite(n)?[[c.key,bound(n)]]:[]
    }))
    const sort=parsed.sort.filter(s=>columns.some(c=>c.key===s.sortKey&&c.sortable!==false&&!hidden.includes(s.sortKey))&&
      ['ascending','descending'].includes(s.direction)).slice(0,1)
    return {hidden,widths,sort}
  }catch{return fresh()}
}
export type GridProps<T extends Record<string,unknown>>={
  /** Stable, app-specific storage key. Do not derive from translated labels. */
  id:string;label:string;rows:T[];columns:GridColumn<T>[];rowKey:(row:T)=>string
  toolbar?:ReactNode;empty?:ReactNode;pinFirst?:boolean;virtualAfter?:number;height?:number|string
  /** Change only for an explicit filter, not each time rows stream in. */
  filterKey?:string|number
  /** A compact actions column that keeps plain, fixed-height rows virtualized. */
  rowActions?:GridRowActions<T>
  selection?:{keys:ReadonlySet<string>;change:(keys:Set<string>)=>void;describe:(row:T)=>string}
}
export function DataGrid<T extends Record<string,unknown>>(props:GridProps<T>){
  return <GridBody key={props.id} {...props}/>
}
function GridBody<T extends Record<string,unknown>>({id,label,rows,columns,rowKey,toolbar,empty,pinFirst,
  virtualAfter=100,height=360,filterKey,selection,rowActions}:GridProps<T>){
  const {design,t,locale}=useSerein()
  const key='serein.grid.v1.'+id
  const [prefs,configure]=useState(()=>read(key,columns))
  const [failed,fail]=useState(false)
  const [options,open]=useState<Prefs|null>(null)
  function persist(next:Prefs) {
    configure(next)
    try{localStorage.setItem(key,JSON.stringify(next));fail(false)}catch{fail(true)}
  }
  const visible=columns.filter(c=>!prefs.hidden.includes(c.key))
  // Astryx owns vertical scrolling for virtual rows. Shorter lists scroll
  // inside the surrounding frame. Custom renderers retain their natural height.
  const windowed=rows.length>=virtualAfter&&visible.every(c=>!c.render)
  const viewport=useRef<HTMLDivElement>(null)
  const frame=useRef<HTMLDivElement>(null)
  const actions=rowActions&&rows.length?rowActionPlugin(rowActions,t,windowed?viewport:frame):null
  const tableColumns:TableColumn<T>[]=visible.map((c,i)=>({
    key:c.key,header:c.label,renderCell:c.render,align:c.align,sortable:c.sortable!==false,
    width:i===visible.length-1?proportional(1,{minWidth:min+(actions?actionWidth:0)}):pixel(bound(prefs.widths[c.key]??c.width??160)),
  }))
  const collator=useMemo(()=>new Intl.Collator(locale,{numeric:true,sensitivity:'base'}),[locale])
  const comparators=useMemo(()=>Object.fromEntries(columns.map(c=>[c.key,c.compare??
    ((a:T,b:T)=>collator.compare(String(a[c.key]??''),String(b[c.key]??'')))])),[columns,collator])
  const {sortedData,sortConfig}=useTableSortableState<T>({data:rows,sort:prefs.sort,
    onSortChange:sort=>persist({...prefs,sort}),comparators,allowUnsortedState:true,isMultiSortEnabled:false})
  const order=useTableSortable<T>(sortConfig)
  const resize=useTableColumnResize<T>({columns:tableColumns as TableColumn<Record<string,unknown>>[],
    columnWidths:prefs.widths,minWidth:min,maxWidth:max,onColumnResizeEnd:updates=>{
      const widths={...prefs.widths}
      for(const [id,n] of Object.entries(updates))if(columns.some(c=>c.key===id))widths[id]=bound(n)
      persist({...prefs,widths})
    }})
  const pin=useTableStickyColumns<T>({startKeys:pinFirst&&visible[0]?[visible[0].key]:[]})
  const selected=(item:T)=>!!selection?.keys.has(rowKey(item))
  const select=useTableSelection<T>({
    getIsItemSelected:selected,getRowLabel:selection?.describe??rowKey,
    getIsAllSelected:()=>!!rows.length&&rows.every(selected),
    getIsIndeterminate:()=>rows.some(selected)&&!rows.every(selected),
    onSelectItem:({item,isSelected})=>{
      if(!selection)return
      const keys=new Set(selection.keys)
      if(isSelected)keys.add(rowKey(item));else keys.delete(rowKey(item))
      selection.change(keys)
    },
    onSelectAll:({isAllSelected})=>{
      if(!selection)return
      const keys=new Set(selection.keys)
      for(const row of rows){if(isAllSelected)keys.add(rowKey(row));else keys.delete(rowKey(row))}
      selection.change(keys)
    },
  })
  const virtual=useTableRowsVirtualization({rowHeight:scales[design.density].row,initialViewportHeight:typeof height==='number'?height:350})
  // Astryx anchors live updates to the first visible item. A deliberate
  // sort/filter starts at the first result instead, without losing header focus.
  const scope=JSON.stringify([prefs.sort,filterKey])
  const itemId=useCallback((item:T)=>scope+rowKey(item),[scope,rowKey])
  const capture:TablePlugin<T>={rowModel:'flat',transformScrollWrapper(props){
    return {...props,htmlProps:{...props.htmlProps,ref:viewport}}
  }}
  useLayoutEffect(()=>{
    if(viewport.current)viewport.current.scrollTop=0
    if(frame.current)frame.current.scrollTop=0
  },[scope])
  const style:TablePlugin<T>={rowModel:'flat',transformBodyCell(props,column,row){
    const cls=visible.find(c=>c.key===column.key)?.cellClass?.(row)
    if(!cls)return props
    return {...props,htmlProps:{...props.htmlProps,className:[props.htmlProps.className,cls].filter(Boolean).join(' ')}}
  }}
  function setShown(k:string,show:boolean) {
    if(!options)return
    const hidden=show?options.hidden.filter(v=>v!==k):[...options.hidden,k]
    open({...options,hidden,sort:options.sort.filter(s=>!hidden.includes(s.sortKey))})
  }
  return <section className="sr-grid" aria-label={label}>
    <div className="sr-grid-bar">{toolbar}
      <Button label={t('列设置','Columns')} icon={<Columns3/>} onClick={()=>open(prefs)}/>
    </div>
    {failed&&<div role="alert">{t('列偏好未保存','Column preferences were not saved')} <button className="sr-link" onClick={()=>persist(prefs)}>{t('重试','Retry')}</button></div>}
    <div className="sr-table-frame" ref={frame} tabIndex={actions&&!windowed?-1:undefined}
      style={{height:windowed?height:undefined,maxHeight:height}}>
      <Table aria-label={label} data={sortedData} columns={tableColumns} idKey={itemId}
        density={design.density==='standard'?'balanced':design.density==='relaxed'?'spacious':'compact'}
        textOverflow="truncate" emptyState={empty} hasHover dividers="rows"
        plugins={{style,...(selection?{select}:{}),order,resize,...(pinFirst?{pin}:{}),...(actions?{actions}:{}),capture}}
        virtualization={windowed?virtual:undefined}/>
    </div>
    {options&&<Modal title={t('列设置','Columns')} close={()=>open(null)}>
      <div className="sr-col-settings">{columns.map((c,i)=>{
        const shown=!options.hidden.includes(c.key)
        const flex=columns.filter(v=>!options.hidden.includes(v.key)).at(-1)===c
        return <div key={c.key} className="row">
          <CheckboxInput label={c.label} isDisabled={i===0||!!c.required} value={shown} onChange={v=>setShown(c.key,v)}/>
          {shown&&(flex?<small className="subtle">{t('自适应','Flexible')}</small>:
            <Range label={c.label+t('列宽',' width')} min={min} max={max} value={bound(options.widths[c.key]??c.width??160)}
              onChange={v=>open({...options,widths:{...options.widths,[c.key]:v}})}/>)}
        </div>
      })}</div>
      <div className="actions">
        <Button label={t('重置列','Reset columns')} variant="ghost" icon={<RotateCcw/>} onClick={()=>open(fresh())}/>
        <Button label={t('取消','Cancel')} onClick={()=>open(null)}/>
        <Button label={t('完成','Done')} variant="primary" onClick={()=>{persist(options);open(null)}}/>
      </div>
    </Modal>}
  </section>
}
