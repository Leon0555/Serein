import type { DesktopHost } from '@serein/electron/bridge'
import { defaults, durations, edges, isDesign, themeColors, encodeTheme, scales, swatches, type Design, type Edge } from '@serein/tokens'

export type Page='home'|'theme'|'library'|'layouts'|'motion'|'window'|'presets'|'settings'
export type Language='zh-CN'|'en'
export type Preset = { name: string; design: Design }
export type State = {
  design: Design
  presets: Preset[]
  collapsed: boolean
  rail: number
  edge: Edge
  language: Language
}
export const initial: State = { design: defaults, presets: [], collapsed: false, rail: 200, edge: '18',language:'zh-CN' }
export const storage = 'serein.atelier.workspace.v1'
const within = (n: unknown, min: number, max: number) =>
  typeof n === 'number' && Number.isInteger(n) && n >= min && n <= max

export function loadState(): {state: State; issue: boolean} {
  try {
    const s = localStorage.getItem(storage)
    if (!s) return {state:initial, issue:false}
    const value: State = JSON.parse(s)
    if (isDesign(value.design) && Array.isArray(value.presets) &&
        value.presets.every(p => typeof p.name === 'string' && p.name.trim() && isDesign(p.design)) &&
        typeof value.collapsed === 'boolean' && within(value.rail,168,320) && edges.includes(value.edge)) {
      return {state:{...value,language:value.language==='en'?'en':'zh-CN'},issue:false}
    }
  } catch { /* A failed read must not overwrite saved work. */ }
  return {state:initial,issue:true}
}
export function styleFile(d: Design, format: 'css'|'json') {
  if(format==='json')return encodeTheme(d)
  const {light,dark}=themeColors(d)
  const values = {
    accent: light.accent, 'accent-dark': dark.accent, sidebar: light.rail, 'sidebar-dark': dark.rail,
    ...Object.fromEntries(swatches.filter(k=>k!=='rail'&&k!=='accent').flatMap(key=>{
      const name=key==='onAccent'?'on-accent':key
      return [[name,light[key]],[name+'-dark',dark[key]]]
    })),
    'card-radius': d.card+'px', 'control-radius': d.control+'px',
    'row-height': scales[d.density].row+'px',
    'transition-time': durations[d.motion]+'ms',
    shadow: d.shadows ? '0 8px 24px #1717250c, 0 2px 5px #17172508' : 'none',
  }
  return ':root {\n'+Object.entries(values).map(([k,v])=>'  --serein-'+k+': '+v+';').join('\n')+'\n}\n'
}
declare global {
  interface Window { serein?: DesktopHost }
}
