import { encodeTheme } from './codec'
import { rustDesign } from './rust'
import { designCSS } from './css'
import { designTokens, type DesignTokens } from './tokens'
import type { Design } from './design'

export type DesignFormat='json'|'tokens'|'css'|'ts'|'rs'
export function exportDesign(d:Design,format:DesignFormat) {
  if(format==='json')return encodeTheme(d)
  const t=designTokens(d)
  switch(format) {
    case 'tokens':return JSON.stringify(t,null,2)+'\n'
    case 'css':return designCSS(t)
    case 'ts':return typeScript(t)
    case 'rs':return rustDesign(t)
    default:throw Error('Unsupported design format')
  }
}

function typeScript(t:DesignTokens) {
  return `// Serein · design v1. No runtime dependencies.
export const design = ${JSON.stringify(t,null,2)}

export type SereinDesign = typeof design

export function resolveDesign(systemDark: boolean, reducedMotion = false, source: SereinDesign = design) {
  const {mode, colors, motion, shadow, ...common} = source
  const dark = mode === 'system' ? systemDark : mode === 'dark'
  const scheme = dark ? 'dark' : 'light'
  return {
    ...common, scheme, colors: colors[scheme],
    shadow: shadow.enabled ? shadow[scheme] : [],
    motion: reducedMotion ? {...motion, preset: 'off', durationMs: 0, softMs: 0} : motion,
  }
}
`
}
