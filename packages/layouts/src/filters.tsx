/** @jsxRuntime automatic */
import { useRef, useState } from 'react'
import { Clock, FilterX, ListFilter } from 'lucide-react'
import type { Command } from './commands'
import { type TimeValue, useSerein } from '@serein/ui'

export function useAssetFilters() {
  const [types, setTypes] = useState<string[]>([])
  const [time, setTime] = useState<TimeValue>({ draft: '' })
  const typeField = useRef<HTMLElement>(null)
  const timeField = useRef<HTMLInputElement>(null)
  const { t } = useSerein()
  const active = !!(types.length || time.draft)
  const clear = () => {
    setTypes([])
    setTime({ draft: '' })
  }
  const commands: Command[] = [
    { id: 'assets-clear', label: t('清除筛选', 'Clear filters'), icon: <FilterX/>,
      keywords: ['清除筛选', 'clear filters', 'reset'], disabled: !active, run: clear },
    { id: 'assets-types', label: t('筛选文件类型', 'Filter by type'), icon: <ListFilter/>,
      keywords: ['筛选文件类型', 'filter by type', 'extension'], run: () => typeField.current?.click() },
    { id: 'assets-time', label: t('设置更新时间', 'Set update time'), icon: <Clock/>,
      keywords: ['设置更新时间', 'updated since', 'time'], run: () => timeField.current?.select() },
  ]
  return { types, setTypes, time, setTime, active, clear, commands, typeField, timeField }
}
export type AssetFilters = ReturnType<typeof useAssetFilters>
