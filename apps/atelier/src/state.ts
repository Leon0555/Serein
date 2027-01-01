import { defaultSidebar, restoreAppearance, type SidebarStyle } from '@serein/layouts'
import type { DesktopHost } from '@serein/electron/bridge'
import { defaults, edges, isDesign, type Design, type Edge } from '@serein/tokens'

export type Page='home'|'theme'|'library'|'layouts'|'motion'|'window'|'presets'|'settings'
export type Language='zh-CN'|'en'
export type Preset = { name: string; design: Design }
export type State = {
  design: Design
  presets: Preset[]
  collapsed: boolean
  sidebar: SidebarStyle
  rail: number
  edge: Edge
  language: Language
}
export const initial: State = { sidebar:defaultSidebar, design: defaults, presets: [], collapsed: false, rail: 200, edge: '18',language:'zh-CN' }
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
      return {state:{...value,...restoreAppearance(value.design,value.sidebar),language:value.language==='en'?'en':'zh-CN'},issue:false}
    }
  } catch { /* A failed read must not overwrite saved work. */ }
  return {state:initial,issue:true}
}
declare global {
  interface Window { serein?: DesktopHost }
}
