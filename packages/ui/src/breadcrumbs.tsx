/** @jsxRuntime automatic */
import { useLayoutEffect, useRef, useState } from 'react'
import { Breadcrumbs as Trail, BreadcrumbItem } from '@astryxdesign/core/Breadcrumbs'
import { MoreHorizontal } from 'lucide-react'
import { useSerein } from './provider'

export type Crumb = { id: string; label: string }

/** The last item is current. Only ancestors can navigate. */
export function Breadcrumbs({ items, onNavigate, label }: {
  items: readonly Crumb[]
  onNavigate: (id: string) => void
  label?: string
}) {
  const { t } = useSerein()
  const host = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  useLayoutEffect(() => {
    const node = host.current!
    setWidth(node.clientWidth)
    const observer = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)))
    observer.observe(node)
    return () => observer.disconnect()
  }, [])
  const current = items.at(-1)
  const start = width < 250 ? 0 : 1
  const compact = (items.length > 4 || width < 520) && items.length > start + 1
  const ancestors = items.slice(0, compact ? start : -1)
  const hidden = compact ? items.slice(start, -1) : []
  const cell = Math.max(40, Math.floor((width - (compact ? 85 : 0)) / (ancestors.length + 1)) - 27)
  const text = (item: Crumb) => <span className="sr-crumb-label" title={item.label}
    style={{ maxWidth: cell }}>{item.label}</span>
  return <div className="sr-crumbs" ref={host}>
    {current && <Trail label={label ?? t('当前路径','Current path')}>
      {ancestors.map(item => <BreadcrumbItem key={item.id} isCurrent={false}
        onClick={() => onNavigate(item.id)}>{text(item)}</BreadcrumbItem>)}
      {hidden.length > 0 && <BreadcrumbItem isCurrent={false}
        menu={hidden.map(item => ({ id: item.id, label: item.label, onClick: () => onNavigate(item.id) }))}>
        <MoreHorizontal size={16} aria-hidden/>
        <span className="sr-crumb-name">{t('显示上级目录','Show ancestors')}</span>
      </BreadcrumbItem>}
      <BreadcrumbItem isCurrent>{text(current)}</BreadcrumbItem>
    </Trail>}
  </div>
}
