import type { ReactNode } from 'react'
import { Check, Globe2, SunMoon, Rows3, Zap } from 'lucide-react'
import { densities, english, modes, motions, themes, type Design } from '@serein/tokens'
import { useModeChange } from '@serein/motion'
import { SettingsCenter, SidebarOptions, type SidebarStyle } from '@serein/layouts'
import { Row, Segments, useSerein } from '@serein/ui'

export function Preferences({ update, tray, sidebar }: {
  sidebar?:SidebarStyle
  update: (value: { design?: Partial<Design>; locale?: string; sidebar?: SidebarStyle }) => void
  tray: ReactNode
}) {
  const { t, design, locale } = useSerein()
  const set = (value: Partial<Design>) => update({ design: value })
  const chooseMode = useModeChange(design, mode => set({ mode }))
  const en = locale === 'en'
  const mode = t('明暗模式','Appearance'), language = t('语言','Language')
  const density = t('界面密度','Density'), motion = t('动效','Motion')
  return <><SettingsCenter sections={[
    { id: 'color', title: t('主题','Theme'), plain: true, content:
      <div>{([themes.slice(0,6),themes.slice(6)]).map((group,i)=><section key={i}><h3>{i?t("深邃","Deep"):t("经典","Classic")}</h3><div className="themes" style={{gridTemplateColumns:"repeat("+group.length+",minmax(0,1fr))"}}>{group.map(item =>
        <button type="button" key={item.id} aria-pressed={design.theme === item.id}
          onClick={() => set({ theme: item.id, colors: undefined })}>
          <span style={{ background: item.accent }}>{design.theme === item.id && <Check size={15} />}</span>
          {en ? english.themes[item.id] : item.name}
        </button>)}</div></section>)}</div> },
    { id: 'general', title: t('偏好','Preferences'), content: <>
      <Row label={mode} icon={<SunMoon />}><Segments label={mode} values={en ? english.modes : modes}
        value={design.mode} onChange={chooseMode} /></Row>
      <Row label={density} icon={<Rows3 />}><Segments label={density} values={en ? english.densities : densities}
        value={design.density} onChange={density => set({ density })} /></Row>
      <Row label={motion} icon={<Zap />}><Segments label={motion} values={en ? english.motions : motions}
        value={design.motion} onChange={motion => set({ motion })} /></Row>
      <Row label={language} icon={<Globe2 />}><Segments label={language} values={{ 'zh-CN': '简体中文', en: 'English' }}
        value={en ? 'en' : 'zh-CN'} onChange={locale => update({ locale })} /></Row>
    </> },
    { id: 'window', title: t('窗口','Window'), content: tray },
  ]} />
    {sidebar&&<div className="sr-settings" style={{marginTop:26}}><SidebarOptions layoutOnly value={sidebar} onChange={({layout})=>update({sidebar:{layout,tone:'theme'}})}/></div>}
  </>
}
