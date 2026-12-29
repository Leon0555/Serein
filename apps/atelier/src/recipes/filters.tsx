import { useRef, useState } from 'react'
import { ListFilter } from 'lucide-react'
import { Button, DateRangeField, Selector, SettingsCard, useSerein,
  type DateRangeValue, type SelectorOptionType } from '@serein/ui'

export default function FilterRecords() {
  const {t} = useSerein()
  const task=useRef<HTMLElement>(null)
  const [range, setRange] = useState<DateRangeValue>({})
  const [invalid, markInvalid] = useState(false)
  const [category, choose] = useState<string | null>(null)
  const [revision, reset] = useState(0)
  const categories: SelectorOptionType[] = [
    {value:'notes', label:t('笔记', 'Notes')},
    {value:'design', label:t('设计', 'Design')},
  ]
  const records = [
    {category:'notes', date:'2028-02-28', title:t('周会纪要', 'Team notes')},
    {category:'design', date:'2028-02-29', title:t('主题色卡', 'Theme swatches')},
    {category:'design', date:'2028-03-01', title:t('布局草图', 'Layout sketches')},
  ]
  const rows = records.filter(row => (!category || row.category === category)
    && (!range.start || row.date >= range.start) && (!range.end || row.date <= range.end))

  const summary = rows.length
    ? t(rows.length + ' 条记录', rows.length + ' of ' + records.length + ' records')
    : t('没有匹配记录', 'No matching records')
  function clear() {
    setRange({})
    choose(null)
    // Discard even a rejected draft that never changed the ISO value.
    reset(n => n + 1)
    task.current?.focus()
  }

  return <SettingsCard focusRef={task} title={t('筛选记录', 'Filter records')} icon={<ListFilter />}
    footer={<>
      <output>{!invalid && summary}</output>
      <Button label={t('清除筛选', 'Clear filters')} variant="text" onClick={clear}
        isDisabled={!invalid && !range.start && !range.end && !category} />
    </>}>
    <DateRangeField key={revision} value={range} onChange={setRange} onInvalidChange={markInvalid} />
    <Selector label={t('分类', 'Category')} options={categories} value={category} onChange={choose}
      hasSearch hasClear placeholder={t('全部分类', 'All categories')}
      searchPlaceholder={t('搜索分类', 'Search categories')}
      emptySearchText={t('没有匹配分类', 'No matching category')} />
    {!invalid && rows.length > 0 && <ul style={{margin:0, padding:0, listStyle:'none'}}>
      {rows.map(row => <li className="row" style={{minHeight:'2em'}} key={row.date}>
        <span>{row.title}</span><time className="subtle">{row.date}</time>
      </li>)}
    </ul>}
  </SettingsCard>
}
