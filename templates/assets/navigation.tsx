// Render inside SereinProvider. Desktop hosts can opt into the window shortcut.
import { useState } from 'react'
import { Breadcrumbs, Button, MultiSelector, Pagination, TimePicker, TreeList, type TimeValue } from '@serein/ui'
import { InlineRename, ReorderList, CommandMenu, useAppKeys, usePageSelection, useSelectionScope, SelectionMenu, SelectionToolbar } from '@serein/layouts'

const root = { id: 'root', label: '资料库' }
const brand = { id: 'brand', label: '品牌' }
const files = [
  { id: 'file-1', name: '标识.png', type: 'PNG', time: '08:15' },
  { id: 'file-2', name: '字标.svg', type: 'SVG', time: '09:30' },
  { id: 'file-3', name: '封面.png', type: 'PNG', time: '10:20' },
]

export default function Browse({ desktop = false }: { desktop?: boolean } = {}) {
  const [chapters,change] = useState(['封面','正文','附录'].map((name,i)=>({id:String(i),name})))
  const [before,remember] = useState<typeof chapters>()
  const [title,setTitle] = useState('章节顺序')
  const [draft,edit] = useState<string>()
  const [error,report] = useState<string>()
  const [current, select] = useState(brand.id)
  const [page, go] = useState(1)
  const [types, choose] = useState<string[]>([])
  const [since, setSince] = useState<TimeValue>({ draft: '' })
  const menu = useAppKeys({ commands: true, commandShortcut: desktop })
  const clear = () => { choose([]); setSince({ draft: '' }); go(1) }
  const active = !!(types.length || since.draft)
  function navigate(id: string) {
    if (id !== current) { select(id); go(1) }
  }
  const item = (part: typeof root) => ({
    ...part, isSelected: part.id === current, onClick: () => navigate(part.id),
  })
  const inBrand = current === brand.id
  const results = inBrand && !since.invalid ? files.filter(f =>
    (!types.length || types.includes(f.type)) && (!since.committed || f.time >= since.committed)) : []
  const size = 2
  const selection = usePageSelection()
  const visible = results.slice((page-1)*size,page*size)
  useSelectionScope(selection, JSON.stringify([current,page,types,since.committed]), visible)
  function save(){
    const name=draft?.trim()
    if(!name){report('请填写标题');return false}
    setTitle(name);edit(undefined);return true
  }
  return <>
    <TreeList aria-label="目录" items={[{
      ...item(root), isExpanded: true, children: [item(brand)],
    }]}/>
    <Breadcrumbs items={inBrand ? [root, brand] : [root]} onNavigate={navigate}/>
    <MultiSelector label="文件类型" options={['PNG', 'SVG']} value={types}
      hasSearch hasClear onChange={ids => { choose(ids); go(1) }}/>
    <TimePicker label="更新不早于" value={since} onChange={next => {
      setSince(next)
      if (next.committed !== since.committed || next.invalid !== since.invalid) go(1)
    }}/>
    <Button label="命令面板" onClick={() => menu.show(true)}/>
    {menu.open && <CommandMenu close={() => menu.show(false)} commands={[
      ...selection.commands,
      { id: 'clear', label: '清除筛选', keywords: ['clear filters'], disabled: !active, run: clear },
      { id: 'brand', label: '打开品牌', keywords: ['brand'], run: () => navigate(brand.id) },
    ]}/>}
    {since.invalid ? <p role="alert">请输入 00:00 至 23:59 的时间</p> :
      !results.length ? <p>{inBrand ? '没有匹配的文件' : '此目录为空'}</p> : <>
        <SelectionToolbar selection={selection}><span>文件名</span></SelectionToolbar>
        <ul>{visible.map(f => <li key={f.id}><SelectionMenu entry={f} selection={selection}>
          <span>{f.name}</span><span>{f.type}</span><span>{f.time}</span>
        </SelectionMenu></li>)}</ul>
        {results.length > size && <Pagination label="文件分页" page={page} pageSize={size}
          totalItems={results.length} onChange={go}/>}
      </>}
    {draft===undefined ? <Button label={title} onClick={()=>{edit(title);report(undefined)}}/> :
      <InlineRename value={draft} error={error} onChange={name=>{edit(name);report(undefined)}}
        onCancel={()=>edit(undefined)} onSave={save} onLeave={save}/>}
    <Button label="撤销排序" isDisabled={!before} onClick={()=>{if(before)change(before);remember(undefined)}}/>
    <ReorderList label={title} items={chapters} onChange={next=>{remember(chapters);change(next)}}/>
  </>
}
