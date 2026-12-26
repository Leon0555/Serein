import { useRef, useState } from 'react'
import { Archive, ArchiveRestore, CalendarDays, FileText, Folder, PanelRightOpen } from 'lucide-react'
import { Button, DataGrid, Drawer, DrawerHeader, Row, StatusPanel, TextInput, Toast, useNotices, useSerein } from '@serein/ui'

export default function ManageRecords() {
  const {t, locale} = useSerein()
  const input = useRef<HTMLInputElement>(null)
  const [query, search] = useState('')
  const [selected, select] = useState(new Set<string>())
  const [archived, setArchived] = useState(new Set<string>())
  const [detail, inspect] = useState('')
  const [expanded, show] = useState(false)
  const {toast,notify,dismiss,pending} = useNotices()
  const projects = [t('春季画册','Spring catalog'), t('城市影像','City photos'), t('展览手册','Exhibition guide')]
  const records = Array.from({length:180}, (_, i) => {
    const id = String(i + 1).padStart(3,'0')
    return {id, name:t('记录 ', 'Record ') + id, project:projects[i % projects.length],
      status:archived.has(id) ? t('已归档','Archived') : t('在用','Active')}
  })
  const term = query.trim().toLocaleLowerCase(locale)
  const rows = records.filter(row => [row.name, row.project].some(value =>
    value.toLocaleLowerCase(locale).includes(term)))
  const ids = rows.filter(row => selected.has(row.id)).map(row => row.id)
  const restore = ids.length > 0 && ids.every(id => archived.has(id))
  const count = ids.length + ' / ' + rows.length

  const record = records.find(item => item.id === detail)
  function archive(targets:string[], undo:boolean) {
    const changed = targets.filter(id => archived.has(id) === undo)
    if (!changed.length) return
    function apply(restore:boolean) {
      setArchived(current => {
        const next = new Set(current)
        for (const id of changed) {
          if (restore) next.delete(id)
          else next.add(id)
        }
        return next
      })
    }
    apply(undo)
    const label = undo ? t('已取消归档','Unarchived') : t('已归档','Archived')
    const name = changed.length===1 ? records.find(r=>r.id===changed[0])?.name
      : t(changed.length+' 条记录',changed.length+' records')
    notify(label+' · '+name, () => apply(!undo))
  }

  return <>
    <DataGrid id="records" label={t('项目记录','Project records')}
      rows={rows} rowKey={row => row.id} height={310} filterKey={term}
      selection={{keys:selected, change:select, describe:row => row.name}}
      toolbar={<>
        <div style={{flex:'1 1 160px', maxWidth:280, marginInlineEnd:'auto'}}>
          <TextInput ref={input} type="search" label={t('搜索记录','Search records')} isLabelHidden hasClear
            placeholder={t('搜索名称或项目','Search names or projects')} value={query}
            onChange={value => {search(value); select(new Set())}}/>
        </div>
        <output className="subtle">{t('已选 ' + count + ' 条', count + ' selected')}</output>
        <Button label={restore ? t('取消归档所选','Unarchive selected') : t('归档所选','Archive selected')}
          isDisabled={!ids.length} onClick={() => archive(ids, restore)}/>
      </>}
      empty={<StatusPanel status="no-results" title={t('没有匹配的记录','No matching records')}
        action={<Button label={t('清除搜索','Clear search')}
          onClick={() => {search(''); input.current?.focus()}}/>}/>}
      columns={[
        {key:'name', label:t('名称','Name'), width:160},
        {key:'project', label:t('项目','Project'), width:180},
        {key:'status', label:t('状态','Status')},
      ]}
      rowActions={{
        describe:row => row.name,
        items:row => [{
          label:t('查看详情','View details'), icon:<PanelRightOpen/>,
          onClick:() => { inspect(row.id); show(true) },
        },{
          label:archived.has(row.id) ? t('取消归档','Unarchive') : t('归档','Archive'),
          icon:archived.has(row.id) ? <ArchiveRestore/> : <Archive/>,
          onClick:() => archive([row.id], archived.has(row.id)),
        }],
      }}/>
    {record && <Drawer label={record.name} isOpen={expanded} onOpenChange={show} width={360}>
      <DrawerHeader title={record.name} onOpenChange={show} hasDivider />
      <Row label={t('文件','File')} icon={<FileText size={16}/>}>
        <span style={{overflowWrap:'anywhere'}}>{record.project}-{record.id}.pdf</span>
      </Row>
      <Row label={t('项目','Project')} icon={<Folder size={16}/>}><span>{record.project}</span></Row>
      <Row label={t('更新日期','Updated')} icon={<CalendarDays size={16}/>}>
        <time>{new Intl.DateTimeFormat(locale,{dateStyle:'medium',timeZone:'UTC'})
          .format(Date.UTC(2026, 0, Number(record.id)))}</time>
      </Row>
      <Row label={t('状态','Status')} icon={<Archive size={16}/>}><span>{record.status}</span></Row>
      <div className="actions" style={{marginTop:20}}>
        <Button label={archived.has(record.id) ? t('取消归档','Unarchive') : t('归档','Archive')}
          icon={archived.has(record.id) ? <ArchiveRestore/> : <Archive/>}
          variant="primary" onClick={() => { archive([record.id], archived.has(record.id)); show(false) }} />
      </div>
    </Drawer>}
    {toast && !expanded && <Toast value={toast} dismiss={dismiss} pending={pending} />}
  </>
}
