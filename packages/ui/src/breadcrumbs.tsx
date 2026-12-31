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
  // Reserve at least half the text budget for the current directory.
  const budget = Math.max(0, width - (compact ? 72 : 0) - 20 * ancestors.length)
  const cell = Math.floor(budget / Math.max(1, 2 * ancestors.length))
  const leaf = useRef<HTMLSpanElement>(null)
  const [clipped, setClipped] = useState(false)
  const [reveal, setReveal] = useState(false)
  useLayoutEffect(() => {
    const node = leaf.current
    if (!node) return
    const measure = () => setClipped(node.scrollWidth > node.clientWidth + 1)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(node)
    return () => observer.disconnect()
  }, [current?.label])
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
      <BreadcrumbItem isCurrent>
        <span className="sr-crumb-label" ref={leaf} title={current.label}
          style={{ maxWidth: budget - cell * ancestors.length }} tabIndex={clipped ? 0 : undefined}
          onFocus={event => setReveal(event.currentTarget.matches(":focus-visible"))} onBlur={() => setReveal(false)}
          onKeyDown={event => { if (event.key === "Escape" && reveal) { event.stopPropagation(); setReveal(false) } }}>
          {current.label}
        </span>
      </BreadcrumbItem>
    </Trail>}
    {clipped && reveal && <span aria-hidden className="sr-crumb-full">{current?.label}</span>}
  </div>
}
