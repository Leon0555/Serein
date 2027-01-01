// Replace this composition with product-specific behavior. The shell owns settings and native controls.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { needsWebLocks, storageKey, useStorageChange, writeStorage } from './storage'
import { BookOpen, Check, Circle, CircleCheck, Files, ListChecks, Plus, Trash2 } from 'lucide-react'
import { Button, DataGrid, Modal, StatusPanel, TextInput, useSerein, type Notice } from '@serein/ui'
import { CompactLayout, ConversationLayout, DashboardLayout, SplitLayout } from '@serein/layouts'

type Item = { id: string; title: string; done: boolean }
const store = storageKey('items')
function load(): Item[] | undefined {
  try {
    const records = JSON.parse(localStorage.getItem(store) ?? '[]')
    if (Array.isArray(records) && records.every(row => row && typeof row.id === 'string' && row.id.trim()
        && typeof row.title === 'string' && typeof row.done === 'boolean')
        && new Set(records.map(row => row.id)).size === records.length) return records
  } catch { /* Never replace unreadable data with an empty list. */ }
  return undefined
}

// Keep the current model alive across page changes, including pending undo actions.
export function useItems() {
  const [items, set] = useState(load)
  const [failed, fail] = useState(false)
  const reload = useCallback(() => set(load()), [])
  useStorageChange(store, reload)
  async function save(change: (latest: Item[]) => Item[] | undefined) {
    try {
      return await writeStorage(store, () => {
        const latest = load()
        if (!latest) { fail(true); return false }
        const next = change(latest)
        if (next && next !== latest) localStorage.setItem(store, JSON.stringify(next))
        set(next ?? latest)
        fail(false)
        return next !== undefined
      })
    } catch {
      fail(true)
      return false
    }
  }
  return { items: items ?? [], unreadable: !items, reload, failed, save }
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
  const addButton = useRef<HTMLButtonElement>(null)
  const afterDelete = useRef<{ button: HTMLElement; id: string; neighbor?: string } | null>(null)
  useLayoutEffect(() => {
    const intent = afterDelete.current
    afterDelete.current = null
    if (!intent || items.some(item => item.id === intent.id)) return
    // A queued write must not steal focus from a different control.
    if (document.activeElement !== document.body && document.activeElement !== intent.button) return
    const row = intent.neighbor && document.querySelector<HTMLElement>(
      '.workspace [data-item-id="' + CSS.escape(intent.neighbor) + '"]')
    ;(row || addButton.current)?.focus()
  }, [items])
  const revision = useRef(0)
  const submission = useRef<symbol | null>(null)
  useEffect(() => () => { submission.current = null }, [])
  if (records.unreadable) return <StatusPanel status="error"
    title={t('暂时无法读取本机清单', 'Could not read the local list')}
    action={<Button label={t('重试', 'Retry')} onClick={records.reload} />} />
  const active = items.find(row => row.id === selected) ?? items[0]
  const count = items.filter(row => row.done).length
  const addLabel = t('添加','Add')
  const label = t('事项名称','Item name')
  const completed = t('已完成','Completed'), pending = t('待办','Open')
  const close = () => { submission.current = null; show(false); edit(''); problem('') }
  async function add() {
    if (submission.current) return
    const title = draft.trim()
    if (!title || title.length > 80) return problem(t('请输入 1 至 80 个字符','Enter 1–80 characters'))
    const ticket = submission.current = Symbol()
    const sent = revision.current
    const saved = await save(latest => {
      // A different tab may have held the lock while the dialog was discarded.
      if (submission.current !== ticket) return
      if (latest.some(item => item.title === title)) {
        if (sent === revision.current) problem(t('已有同名事项','This name is already used'))
        return
      }
      return [{ id: crypto.randomUUID(), title, done: false }, ...latest]
    })
    if (submission.current !== ticket) return
    submission.current = null
    if (saved && sent === revision.current) { select(''); close() }
  }
  function toggle(row: Item) {
    return save(latest => latest.map(item => item.id === row.id ? { ...item, done: !row.done } : item))
  }
  async function remove(row: Item, button?: HTMLElement) {
    let removed: Item | undefined
    let nextId: string | undefined
    const saved = await save(latest => {
      const at = latest.findIndex(item => item.id === row.id)
      if (at === -1) return
      removed = latest[at]
      nextId = latest[at + 1]?.id
      if (button && button === document.activeElement) {
        afterDelete.current = { button, id: row.id, neighbor: nextId ?? latest[at - 1]?.id }
      }
      return latest.filter(item => item.id !== row.id)
    })
    const original = removed
    if (!saved || !original) { afterDelete.current = null; return }
    notify(t('已删除','Removed') + ' · ' + original.title, () => save(latest => {
      if (latest.some(item => item.id === original.id)) return latest
      if (latest.some(item => item.title === original.title)) {
        notify(t('已有同名事项，请先移除冲突项','An item with this name already exists'))
        return
      }
      const next = latest.findIndex(item => item.id === nextId)
      return latest.toSpliced(next === -1 ? latest.length : next, 0, original)
    }))
  }

  const message = failed ? <div role="alert">{needsWebLocks()
    ? t('未保存。请通过 HTTPS 或 localhost 打开，并使用支持 Web Locks 的浏览器。',
        'Not saved. Open via HTTPS or localhost in a browser with Web Locks.')
    : t('本机保存失败，请重试。','Could not save locally. Try again.')}</div> : null
  const start = <Button ref={addButton} label={addLabel} icon={<Plus />} variant="primary" onClick={() => show(true)} />
  const field = <div className="item-field" onKeyDown={event => {
    if (event.key !== 'Enter' || event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return
    event.preventDefault()
    if (!event.repeat) add()
  }}>
    <TextInput label={label} hasAutoFocus={open} value={draft} onChange={value => { revision.current++; edit(value); problem('') }} />
    {error && <span role="alert">{error}</span>}
  </div>
  const empty = <StatusPanel status="first" icon={<ListChecks />} title={t('添加第一条事项','Add your first item')} />
  function item(row: Item) {
    return <div key={row.id} className="item-row">
      <button type="button" className="item-check" data-item-id={row.id} onClick={() => toggle(row)} aria-pressed={row.done}>
        {row.done ? <CircleCheck /> : <Circle />}<span>{row.title}</span>
      </button>
      <button type="button" className="icon-button" aria-label={t('删除','Remove')+' '+row.title}
        onClick={event => remove(row, event.currentTarget)}><Trash2 size={16} /></button>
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
        items.length ? items.map(row => <button key={row.id} type="button" className="record" data-item-id={row.id}
          aria-pressed={row === active} onClick={() => select(row.id)}>
          {row.done ? <CircleCheck /> : <Files />}<span>{row.title}</span>
        </button>) : <span className="subtle">{t('暂无事项','No items')}</span>}>
        {active ? <div className="detail"><span className="subtle">{active.done ? completed : pending}</span>
          <h2>{active.title}</h2><div className="actions">
            <Button label={t('删除','Remove')} onClick={event => remove(active, event.currentTarget)} />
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
