// Replace this composition with product-specific behavior. The shell owns settings and native controls.
import { useState } from 'react'
import { BookOpen, Check, Circle, CircleCheck, Files, ListChecks, Plus, Trash2 } from 'lucide-react'
import { Button, DataGrid, Modal, StatusPanel, TextInput, useSerein, type Notice } from '@serein/ui'
import { CompactLayout, ConversationLayout, DashboardLayout, SplitLayout } from '@serein/layouts'

type Item = { id: string; title: string; done: boolean }
const store = 'app.items.v1'
function load(): Item[] | undefined {
  try {
    const records = JSON.parse(localStorage.getItem(store) ?? '[]')
    if (Array.isArray(records) && records.every(row => row && typeof row.id === 'string'
        && typeof row.title === 'string' && typeof row.done === 'boolean')) return records
  } catch { /* Never replace unreadable data with an empty list. */ }
  return undefined
}

// Keep the current model alive across page changes, including pending undo actions.
export function useItems() {
  const [items, set] = useState(load)
  const [failed, fail] = useState(false)
  function save(next: Item[]) {
    try {
      if (!load()) { fail(true); return false }
      localStorage.setItem(store, JSON.stringify(next))
      set(next)
      fail(false)
      return true
    } catch {
      fail(true)
      return false
    }
  }
  return { items: items ?? [], unreadable: !items, reload: () => set(load()), failed, save }
}

export function Workspace({ layout, notify, records }: {
  layout: string; notify: Notice; records: ReturnType<typeof useItems>
}) {
  const { t } = useSerein()
  const { items, save, failed } = records
  const [selected, select] = useState('')
  const [draft, edit] = useState('')
  const [open, show] = useState(false)
  const [error, problem] = useState('')
  if (records.unreadable) return <StatusPanel status="error"
    title={t('暂时无法读取本机清单', 'Could not read the local list')}
    action={<Button label={t('重试', 'Retry')} onClick={records.reload} />} />
  const active = items.find(row => row.id === selected) ?? items[0]
  const count = items.filter(row => row.done).length
  const addLabel = t('添加','Add')
  const label = t('事项名称','Item name')
  const completed = t('已完成','Completed'), pending = t('待办','Open')
  const close = () => { show(false); edit(''); problem('') }
  function add() {
    const title = draft.trim()
    if (!title || title.length > 80) return problem(t('请输入 1 至 80 个字符','Enter 1–80 characters'))
    if (items.some(item => item.title === title)) return problem(t('已有同名事项','This name is already used'))
    const item = { id: crypto.randomUUID(), title, done: false }
    if (save([item, ...items])) { select(item.id); close() }
  }
  function toggle(row: Item) {
    save(items.map(item => item.id === row.id ? { ...item, done: !item.done } : item))
  }
  function remove(row: Item) {
    const nextId = items[items.findIndex(item => item.id === row.id) + 1]?.id
    if (save(items.filter(item => item.id !== row.id))) {
      notify(t('已删除','Removed') + ' · ' + row.title, () => {
        const current = load()
        if (!current) return false
        if (current.some(item => item.id === row.id)) return true
        if (current.some(item => item.title === row.title)) {
          notify(t('已有同名事项，请先移除冲突项','An item with this name already exists'))
          return false
        }
        const next = current.findIndex(item => item.id === nextId)
        current.splice(next === -1 ? current.length : next, 0, row)
        return save(current)
      })
    }
  }

  const message = failed ? <div role="alert">{t('本机保存失败，请重试。','Could not save locally. Try again.')}</div> : null
  const start = <Button label={addLabel} icon={<Plus />} variant="primary" onClick={() => show(true)} />
  const field = <div className="item-field" onKeyDown={event => {
    if (event.key === 'Enter' && !event.nativeEvent.isComposing && event.nativeEvent.keyCode !== 229) add()
  }}>
    <TextInput label={label} value={draft} onChange={value => { edit(value); problem('') }} />
    {error && <span role="alert">{error}</span>}
  </div>
  const empty = <StatusPanel status="first" icon={<ListChecks />} title={t('添加第一条事项','Add your first item')} />
  function item(row: Item) {
    return <div key={row.id} className="item-row">
      <button type="button" className="item-check" onClick={() => toggle(row)} aria-pressed={row.done}>
        {row.done ? <CircleCheck /> : <Circle />}<span>{row.title}</span>
      </button>
      <button type="button" className="icon-button" aria-label={t('删除','Remove')+' '+row.title}
        onClick={() => remove(row)}><Trash2 size={16} /></button>
    </div>
  }
  const list = items.length ? <div className="items">{items.map(item)}</div> : empty
  const summary = <header className="summary">
    <span>{items.length-count} {pending}　·　{count} {completed}</span>{start}
  </header>
  function view() {
    if (layout === 'compact') return <CompactLayout label={t('清单','My list')} icon={<ListChecks />}>
      {summary}{list}
    </CompactLayout>
    if (layout === 'split') return <>
      {summary}
      <SplitLayout label={t('事项','Items')} detailLabel={t('详情','Details')} list={
        items.length ? items.map(row => <button key={row.id} type="button" className="record"
          aria-pressed={row === active} onClick={() => select(row.id)}>
          {row.done ? <CircleCheck /> : <Files />}<span>{row.title}</span>
        </button>) : <span className="subtle">{t('暂无事项','No items')}</span>}>
        {active ? <div className="detail"><span className="subtle">{active.done ? completed : pending}</span>
          <h2>{active.title}</h2><div className="actions">
            <Button label={t('删除','Remove')} onClick={() => remove(active)} />
            <Button label={active.done ? t('重新打开','Reopen') : t('完成','Complete')}
              icon={<Check />} variant="primary" onClick={() => toggle(active)} />
          </div></div> : empty}
      </SplitLayout>
    </>
    if (layout === 'dashboard') return <DashboardLayout label={t('进度','Progress')} metrics={
      [pending,completed].map((label,i) => <div className="surface metric" key={label}>
        <span>{label}</span><strong>{i ? count : items.length-count}</strong></div>)}>
      <DataGrid id="items" label={t('事项表','Items table')}
        rows={items.map(item => ({item, title:item.title, status:item.done ? completed : pending}))}
        rowKey={row => row.item.id} toolbar={start} empty={empty} height={290}
        columns={[{key:'title', label, width:290}, {key:'status', label:t('状态','Status')}]}
        rowActions={{
          describe:row => row.title,
          items:({item}) => [
            {label:item.done ? t('重新打开','Reopen') : t('完成','Complete'), onClick:() => toggle(item)},
            {type:'divider'},
            {label:t('删除','Remove'), variant:'destructive', onClick:() => remove(item)},
          ],
        }} />
    </DashboardLayout>
    if (layout === 'conversation') return <ConversationLayout label={t('记录','Journal')}
      composer={<>{field}<Button label={t('记下','Save')} icon={<BookOpen />} variant="primary" onClick={add} /></>}>
      {list}
    </ConversationLayout>
    return <section className="surface list-card">{summary}{list}</section>
  }
  return <div className="workspace">
    {view()}
    {!open && message}
    {open && <Modal title={t('添加事项','Add item')} close={close} dirty={!!draft} size="sm">
      {cancel => <>
        {field}{message}
        <div className="actions">
          <Button label={t('取消','Cancel')} onClick={cancel} />
          <Button label={addLabel} variant="primary" onClick={add} />
        </div>
      </>}
    </Modal>}
  </div>
}
