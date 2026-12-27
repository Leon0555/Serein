import { useState, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { ArrowLeft, Folders, ListChecks, SlidersHorizontal, Settings2, Layers, BookOpenCheck } from 'lucide-react'
import { defaults, isDesign, themes, type Design } from '@serein/tokens'
import { SereinProvider, Toast, useSerein, useNotices } from '@serein/ui'
import { CommandMenu, SidebarLayout, useAppKeys, type NavItem } from '@serein/layouts'
import project from '../project.json'
import { usePlatform } from './platform'
import { Preferences } from './preferences'
import { Workspace, useItems } from './workspace'
import '@serein/ui/styles.css'
import '@serein/layouts/styles.css'
import './app.css'

type Page = 'home' | 'settings'
type Options = { locale: string; design: Design; rail: number; collapsed: boolean }
const key = 'app.preferences.v1'
const theme = themes.find(t => t.id === project.theme)
if (!theme) throw Error('Unknown project theme')
const initial: Options = {
  design: { ...defaults, theme: theme.id }, locale: project.locale,
  rail: 200, collapsed: false,
}
function load(): Options {
  try {
    const data = JSON.parse(localStorage.getItem(key) ?? 'null')
    if (data && isDesign(data.design) && ['en', 'zh-CN'].includes(data.locale)) return {
      design: data.design, locale: data.locale,
      rail: Number.isInteger(data.rail) ? data.rail : initial.rail,
      collapsed: data.collapsed === true,
    }
  } catch { /* A corrupt preference must not prevent startup. */ }
  return initial
}
function Root() {
  const [options, setOptions] = useState(load)
  const [failed, fail] = useState(false)
  function persist(next: Options) {
    setOptions(next)
    try {
      localStorage.setItem(key, JSON.stringify(next))
      fail(false)
    } catch { fail(true) }
  }
  return <SereinProvider design={options.design} locale={options.locale}>
    <Shell options={options} update={patch => persist({ ...options, ...patch })} failed={failed} />
  </SereinProvider>
}
function Shell({ options, update, failed }: {
  options: Options; update: (patch: Partial<Options>) => void; failed: boolean
}) {
  const { t } = useSerein()
  const [page, navigate] = useState<Page>('home')
  const {toast, notify, dismiss, pending} = useNotices()
  const records = useItems()
  const { desktop, tray } = usePlatform(notify)
  const { settings, commands } = project.features
  const compact = project.layout === 'compact'
  const dashboard = project.layout === 'dashboard'
  const conversation = project.layout === 'conversation'
  const assets = project.layout === 'assets'
  const title = assets ? t('素材库','Asset library') : dashboard ? t('进度','Progress') : conversation ? t('记录','Journal') : t('清单','My list')
  const toggle = () => update({ collapsed: !options.collapsed })
  const palette = useAppKeys({
    commands, settings: settings ? () => navigate('settings') : undefined,
    sidebar: compact ? undefined : toggle,
  })
  const items: NavItem<Page>[] = [
    { id: 'home', label: title, icon: assets ? <Folders /> : dashboard ? <Layers /> : conversation ? <BookOpenCheck /> : <ListChecks /> },
  ]
  if (settings) items.push({ id: 'settings', label: t('设置','Settings'), icon: <Settings2 />, footer: true })
  const overlays = <>
    {palette.open && <CommandMenu close={() => palette.show(false)}
      commands={items.map(({ id, label, icon }) => ({ id, label, icon, run: () => navigate(id) }))} />}
    {toast && <Toast value={toast} dismiss={dismiss} pending={pending} />}
    {failed && <div className="write-failure" role="alert">{t('偏好尚未保存','Preferences not saved')}
      <button onClick={() => update({})}>{t('重试','Retry')}</button></div>}
  </>
  const brand = <><img alt="" draggable={false} src="./app.png" />
    <span title={project.name}>{project.name}</span></>
  const content = page === 'settings' ?
    <Preferences update={update} tray={tray} /> :
    <Workspace layout={project.layout} notify={notify} records={records} />
  if (compact) return <CompactWindow {...{ brand, desktop, page, navigate }}>{content}{overlays}</CompactWindow>
  return <SidebarLayout<Page> desktop={desktop} items={items} current={page} onNavigate={navigate}
    brand={brand} rail={options.rail} collapsed={options.collapsed} onRail={rail => update({ rail })}
    onToggle={toggle} overlay={overlays}>{content}</SidebarLayout>
}

function CompactWindow({ brand, desktop, page, navigate, children }: {
  brand: ReactNode; desktop: boolean; page: Page; navigate: (page: Page) => void; children: ReactNode
}) {
  const { t } = useSerein()
  const home = page === 'home'
  const label = home ? t('设置','Settings') : t('返回','Back')
  return <div className={'shell mini' + (desktop ? ' sr-desktop' : '')}>
    {desktop && <div className="title-bar" />}
    <header className="mini-head">
      <div className="brand">{brand}</div>
      {project.features.settings && <button className="icon-button" aria-label={label} title={label}
        onClick={() => navigate(home ? 'settings' : 'home')}>
        {home ? <SlidersHorizontal size={18} /> : <ArrowLeft size={18} />}
      </button>}
    </header>
    <main key={page} aria-label={home ? project.name : t('设置','Settings')}>{children}</main>
  </div>
}

document.title = project.name
createRoot(document.getElementById('root')!).render(<Root />)
