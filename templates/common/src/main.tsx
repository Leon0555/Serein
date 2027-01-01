import { useCallback, useRef, useState, type ReactNode } from 'react'
import { storageKey, useStorageChange, writeStorage } from './storage'
import { createRoot } from 'react-dom/client'
import { ArrowLeft, Activity, Search, Folders, ListChecks, SlidersHorizontal, Settings2, Layers, BookOpenCheck } from 'lucide-react'
import { defaults, isDesign, themes, type Design } from '@serein/tokens'
import { Button, SereinProvider, Toast, useSerein, useNotices } from '@serein/ui'
import { CommandMenu, SidebarLayout, defaultSidebar, themedSidebar, restoreAppearance, type SidebarStyle, useAppKeys, type Command, type NavItem } from '@serein/layouts'
import project from '../project.json'
import { usePlatform } from './platform'
import { Preferences } from './preferences'
import { Workspace, useItems } from './workspace'
import '@serein/ui/styles.css'
import '@serein/layouts/styles.css'
import './app.css'

type Page = 'home' | 'settings'
type Options = { sidebar:SidebarStyle; locale: string; design: Design; rail: number; collapsed: boolean }
type Patch = Partial<Omit<Options, 'design'>> & { design?: Partial<Design> }
function merge(base: Options, patch: Patch): Options {
  return { ...base, ...patch, design: { ...base.design, ...patch.design } }
}
const key = storageKey('preferences')
const theme = themes.find(t => t.id === project.theme)
if (!theme) throw Error('Unknown project theme')
const initial: Options = {
  design: { ...defaults, theme: theme.id }, locale: project.locale,
  rail: 200, collapsed: false, sidebar:defaultSidebar,
}
function load(): Options {
  try {
    const data = JSON.parse(localStorage.getItem(key) ?? 'null')
    if (data && isDesign(data.design) && ['en', 'zh-CN'].includes(data.locale)) return {
      ...restoreAppearance(data.design,data.sidebar), locale: data.locale,
      rail: Number.isInteger(data.rail) ? data.rail : initial.rail,
      collapsed: data.collapsed === true,
    }
  } catch { /* A corrupt preference must not prevent startup. */ }
  return initial
}
function isCommandSource(value: unknown): value is {commands: Command[]} {
  return !!value && typeof value === 'object' && 'commands' in value && Array.isArray(value.commands)
}
function Root() {
  const [options, setOptions] = useState(load)
  const [failed, fail] = useState(false)
  // Retain just the fields changed here. The next lock holder may be a different tab.
  const pending = useRef<Patch | null>(null)
  const reload = useCallback(() => setOptions(merge(load(), pending.current ?? {})), [])
  useStorageChange(key, reload)
  function persist(patch: Patch) {
    setOptions(current => merge(current, patch))
    pending.current = { ...pending.current, ...patch, design: { ...pending.current?.design, ...patch.design } }
    void writeStorage(key, () => {
      if (!pending.current) return
      const next = merge(load(), pending.current)
      localStorage.setItem(key, JSON.stringify(next))
      pending.current = null
      setOptions(next)
      fail(false)
    }).catch(() => fail(true))
  }
  return <SereinProvider design={options.design} locale={options.locale}>
    <Shell options={options} update={persist} failed={failed} />
  </SereinProvider>
}
function Shell({ options, update, failed }: {
  options: Options; update: (patch: Patch) => void; failed: boolean
}) {
  const { t, dark } = useSerein()
  const [page, navigate] = useState<Page>('home')
  const {toast, notify, dismiss, pending} = useNotices()
  const records = useItems()
  const sidebar=themedSidebar(options.design.theme,options.sidebar.layout,dark)
  const { desktop, tray } = usePlatform(notify,project.layout!=='compact' && sidebar.layout==='inset' && sidebar.tone!=='theme')
  const { settings, commands } = project.features
  const compact = project.layout === 'compact'
  const dashboard = project.layout === 'dashboard'
  const conversation = project.layout === 'conversation'
  const live = project.layout === 'monitoring'
  const assets = project.layout === 'assets'
  const title = live ? t('实时监控','Monitoring') : assets ? t('素材库','Asset library') : dashboard ? t('进度','Progress') : conversation ? t('记录','Journal') : t('清单','My list')
  const toggle = () => update({ collapsed: !options.collapsed })
  const palette = useAppKeys({
    commands, commandShortcut: desktop, settings: settings ? () => navigate('settings') : undefined,
    sidebar: compact ? undefined : toggle,
  })
  const items: NavItem<Page>[] = [
    { id: 'home', label: title, icon: live ? <Activity /> : assets ? <Folders /> : dashboard ? <Layers /> : conversation ? <BookOpenCheck /> : <ListChecks /> },
  ]
  if (settings) items.push({ id: 'settings', label: t('设置','Settings'), icon: <Settings2 />, footer: true })
  const contextual: Command[] = page === 'home' && isCommandSource(records) ? records.commands : []
  const commandButton = commands && (assets || !desktop) && <Button icon={<Search/>} variant="ghost"
    label={t('命令面板', 'Commands')} isIconOnly={compact}
    endContent={desktop ? <kbd aria-hidden>Ctrl K</kbd> : undefined} onClick={() => palette.show(true)}/>
  const overlays = <>
    {palette.open && <CommandMenu close={() => palette.show(false)}
      commands={[...contextual, ...items.map(({ id, label, icon }) => ({ id, label, icon, run: () => navigate(id) }))]} />}
    {toast && <Toast value={toast} dismiss={dismiss} pending={pending} />}
    {failed && <div className="write-failure" role="alert">{t('偏好尚未保存','Preferences not saved')}
      <button onClick={() => update({})}>{t('重试','Retry')}</button></div>}
  </>
  const brand = <><img alt="" draggable={false} src="./app.png" />
    <span title={project.name}>{project.name}</span></>
  const content = page === 'settings' ?
    <Preferences update={update} tray={tray} sidebar={compact?undefined:sidebar} /> :
    <Workspace layout={project.layout} notify={notify} records={records} />
  if (compact) return <CompactWindow {...{ brand, desktop, page, navigate, commandButton }}>{content}{overlays}</CompactWindow>
  return <SidebarLayout<Page> sidebar={sidebar} desktop={desktop} items={items} current={page} onNavigate={navigate}
    brand={brand} rail={options.rail} collapsed={options.collapsed} onRail={rail => update({ rail })}
    onToggle={toggle} actions={commandButton} overlay={overlays}>{content}</SidebarLayout>
}

function CompactWindow({ brand, desktop, page, navigate, commandButton, children }: {
  commandButton: ReactNode
  brand: ReactNode; desktop: boolean; page: Page; navigate: (page: Page) => void; children: ReactNode
}) {
  const { t } = useSerein()
  const home = page === 'home'
  const label = home ? t('设置','Settings') : t('返回','Back')
  return <div className={'shell mini' + (desktop ? ' sr-desktop' : '')}>
    {desktop && <div className="title-bar" />}
    <header className="mini-head">
      <h1 className="brand" aria-label={home ? project.name : t('设置','Settings')}>{brand}</h1>
      {commandButton}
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
