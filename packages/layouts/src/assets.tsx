/** @jsxRuntime automatic */
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { FileImage, FileText, Folder, FolderOpen, Folders } from 'lucide-react'
import { Breadcrumbs, Pagination, TreeList, useSerein, type TreeListItemData, type TreeListVariant } from '@serein/ui'

export type AssetFolder = { id: string; label: string; children?: readonly AssetFolder[] }
export type AssetEntry = { id: string; folder: string; name: string; time: string; size: string }

function pathTo(node: AssetFolder, id: string): AssetFolder[] | undefined {
  if (node.id === id) return [node]
  for (const child of node.children ?? []) {
    const path = pathTo(child, id)
    if (path) return [node, ...path]
  }
}

/** Application-owned data and current directory. No file system operations. */
export function AssetLibrary({ root, current, onNavigate, files, pageSize = 10, treeVariant }: {
  root: AssetFolder
  current: string
  onNavigate: (id: string) => void
  files: readonly AssetEntry[]
  pageSize?: number
  treeVariant?: TreeListVariant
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
  const rows = path ? files.filter(file => file.folder === current) : []
  const size = Number.isSafeInteger(pageSize) && pageSize > 0 ? pageSize : 10
  const [position, move] = useState({ current, page: 1 })
  const page = position.current === current ? Math.min(position.page, Math.max(1, Math.ceil(rows.length / size))) : 1
  useEffect(() => {
    if (position.current !== current || position.page !== page) move({ current, page })
  }, [current, page, position])
  return <div className="sr-library">
    <div className="sr-library-grid">
      <section aria-label={label} className="sr-library-tree">
        <h3><Folders size={17} aria-hidden/>{label}</h3>
        <TreeList ref={tree} key={root.id + ':' + seed.serial} aria-label={label}
          items={[item(root)]} density={density[design.density]} variant={treeVariant}/>
      </section>
      <section aria-label={t('素材文件', 'Files')} className="sr-library-files">
        {path ? <Breadcrumbs items={path} onNavigate={onNavigate}/> : <h3>{t('目录不存在','Folder unavailable')}</h3>}
        <div className="sr-library-caption">
          <span>{t('文件名', 'Name')}</span><span>{t('大小', 'Size')}</span><span>{t('更新时间', 'Updated')}</span>
        </div>
        <ul aria-label={t('文件列表','File list')}>
          {rows.slice((page - 1) * size, page * size).map(file => {
            const Icon = /\.(png|svg|jpe?g|webp)$/i.test(file.name) ? FileImage : FileText
            return <li key={file.id}>
              <span className="sr-asset-title"><i><Icon size={17} aria-hidden/></i><span title={file.name}>{file.name}</span></span>
              <span>{file.size}</span><span>{file.time}</span>
            </li>
          })}
        </ul>
        {rows.length > 0 && <footer className="sr-asset-paging">
          <span role="status">{t('共 ' + rows.length + ' 项', rows.length + (rows.length === 1 ? ' item' : ' items'))}</span>
          {rows.length > size && <Pagination size="sm" label={t('文件分页','File pages')} page={page}
            pageSize={size} totalItems={rows.length} onChange={value => move({ current, page: value })}/>}
        </footer>}
        {!rows.length && <div className="sr-library-empty" role="status"><FolderOpen size={24} aria-hidden/>{t('此目录为空','This folder is empty')}</div>}
      </section>
    </div>
  </div>
}
