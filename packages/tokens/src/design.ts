export const themes = [
  { id: 'sunset', name: '落日', accent: '#C04417', night: '#FF9867', light: '#F5F5F6', dark: '#232326', swatch: '#E96B39' },
  { id: 'ocean', name: '海洋', accent: '#1A60BD', night: '#80B7FF', light: '#EFF4F9', dark: '#202831', swatch: '#4096E2' },
  { id: 'turquoise', name: '松石', accent: '#007769', night: '#57DDC0', light: '#EEF6F3', dark: '#1D2A28', swatch: '#1EA592' },
  { id: 'iris', name: '鸢尾', accent: '#7644B9', night: '#C6A0FF', light: '#F4F1F9', dark: '#282433', swatch: '#996ADB' },
  { id: 'nocturne', name: '夜幕', accent: '#394F76', night: '#ADC6F0', light: '#F0F2F5', dark: '#212633', swatch: '#455984' },
] as const

export const modes = { system: '跟随系统', light: '浅色', dark: '深色' }
export const densities = { compact: '紧凑', standard: '标准', relaxed: '舒适' }
export const motions = { lively: '灵动', soft: '轻盈', off: '关闭' }
export const edges = ['native', '16', '18', '20'] as const
export const durations = { lively: 320, soft: 180, off: 0 }

export type ThemeID = typeof themes[number]['id']
export type Edge = typeof edges[number]
export type Mode = keyof typeof modes
export type Design = {
  theme: ThemeID
  mode: Mode
  density: keyof typeof densities
  card: number
  control: number
  motion: keyof typeof motions
  shadows: boolean
  colors?: ThemeColors
}
export const defaults: Design = {
  theme: 'sunset', mode: 'system', density: 'standard', card: 14,
  control: 10, motion: 'lively', shadows: true,
}
export const selected = (id: ThemeID) => themes.find(t => t.id === id) ?? themes[0]
const within = (n: unknown, min: number, max: number) =>
  typeof n === 'number' && Number.isInteger(n) && n >= min && n <= max

export function isDesign(input:unknown):input is Design {
  if(!input||typeof input!=='object'||Array.isArray(input))return false
  const d=input as Design
  return typeof d.mode==='string'&&typeof d.motion==='string'&&typeof d.density==='string'
    && (d.colors===undefined||isColors(d.colors)) && themes.some(t => t.id === d.theme) && Object.hasOwn(modes,d.mode)
    && Object.hasOwn(densities,d.density) && Object.hasOwn(motions,d.motion)
    && within(d.card, 8, 24) && within(d.control, 4, 16) && typeof d.shadows === 'boolean'
}


export const english = {
  themes:{sunset:'Sunset',ocean:'Ocean',turquoise:'Turquoise',iris:'Iris',nocturne:'Nocturne'},
  densities:{compact:'Compact',standard:'Standard',relaxed:'Comfortable'},
  motions:{lively:'Lively',soft:'Subtle',off:'Off'},
  modes:{system:'System',light:'Light',dark:'Dark'},
} as const
export const scales = {
  window:18, sidebar:16, tag:6, icon:16,
  compact:{row:42,button:30,pad:16}, standard:{row:50,button:34,pad:20}, relaxed:{row:58,button:38,pad:24},
} as const
export const timings = { instant:80, fast:150, normal:220, smooth:320, expressive:450 } as const
export type Brand = { light:string; dark:string; onLight?:string; onDark?:string }
export const swatches=['accent','onAccent','base','panel','rail','stroke','ink','muted','field'] as const
export type Swatch=typeof swatches[number]
export type Palette=Record<Swatch,string>
export type ThemeColors={light:Palette;dark:Palette}
export type Scheme=keyof ThemeColors

export function hexColor(s:unknown):s is string {
  return typeof s==='string'&&/^#[0-9a-f]{6}$/i.test(s)
}
function isPalette(x:unknown):x is Palette{
  return !!x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===swatches.length
    && swatches.every(key=>Object.hasOwn(x,key)&&hexColor((x as Palette)[key]))
}
export function isColors(x:unknown):x is ThemeColors{
  return !!x&&typeof x==='object'&&Object.keys(x).length===2
    &&isPalette((x as ThemeColors).light)&&isPalette((x as ThemeColors).dark)
}
export function themeColors(d:Design):ThemeColors {
  if(d.colors)return d.colors
  const p=selected(d.theme)
  return {
    light:{accent:p.accent,onAccent:'#FFFFFF',base:'#FFFFFF',panel:'#F8F8F9',rail:p.light,
      stroke:'#E7E7EB',ink:'#1F2025',muted:'#67686F',field:'#B4B5BD'},
    dark:{accent:p.night,onAccent:'#1C181B',base:'#19191B',panel:'#222225',rail:p.dark,
      stroke:'#36363B',ink:'#F3F3F5',muted:'#B2B2BD',field:'#666671'},
  }
}

export function contrast(a:string,b:string){
  function light(hex:string) {
    const [r,g,b]=[1,3,5].map(i=>{
      const c=parseInt(hex.slice(i,i+2),16)/255
      return c<=0.04045?c/12.92:Math.pow((c+0.055)/1.055,2.4)
    })
    return .2126*r+.7152*g+.0722*b
  }
  const x=light(a),y=light(b)
  return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)
}

export function variables(d:Design,dark:boolean,reduce=false,brand?:Brand) {
  const scheme=dark?'dark':'light'
  const palette=themeColors({...d,colors:undefined})[scheme]
  const color=d.colors?.[scheme]??palette
  const scale=scales[d.density],ms=reduce?0:durations[d.motion]
  // Recompute derived colors only when one of their source swatches changes.
  // Editing a control outline must not recolor its fill or the other scheme.
  const changed=(key:Swatch)=>palette[key]!==color[key].toUpperCase()
  const wash=!dark&&!brand&&!changed('accent')&&!changed('base')&&d.theme==='sunset'?'#ffeadd':
    'color-mix(in srgb,var(--accent) '+(dark?16:10)+'%,var(--base))'
  return {
    '--accent':(dark?brand?.dark:brand?.light)??color.accent,
    '--on-accent':brand?(dark?brand.onDark??'#1c181b':brand.onLight??'#fff'):color.onAccent,
    '--base':color.base,'--panel':color.panel,'--hairline':color.stroke,
    '--ink':color.ink,'--muted':color.muted,'--field-stroke':color.field,
    '--separator':changed('stroke')?color.stroke:dark?'#38383e':'#e7e7ea',
    '--nav-ink':changed('ink')||changed('rail')?'color-mix(in srgb,var(--ink) 82%,var(--rail-bg))':dark?'#d2d2db':'#494b53',
    '--elevated':changed('panel')?color.panel:dark?'#2a2a2e':'#fff',
    '--soft':changed('ink')||changed('base')?'color-mix(in srgb,var(--ink) 6%,var(--base))':dark?'#303034':'#f1f1f3',
    '--fill':changed('ink')||changed('panel')?'color-mix(in srgb,var(--ink) 9%,var(--panel))':dark?'#343438':'#ededf0',
    '--wash':wash,'--hovered':dark?'#ffffff0e':'#1515210d',
    '--positive':dark?'#75d3b0':'#116951','--negative':dark?'#ff989e':'#b52e36','--warning':dark?'#ffcf80':'#8f5400',
    '--depth':dark?'0 10px 24px #0002,0 2px 6px #0002':'0 8px 24px #1717250c,0 2px 5px #17172508',
    '--rail-bg':color.rail,'--motion':ms+'ms','--soft-motion':ms*.55+'ms',
    '--radius-card':d.card+'px','--radius-control':d.control+'px','--radius-sidebar':scales.sidebar+'px',
    '--radius-tag':scales.tag+'px','--icon':scales.icon+'px',
    '--row':scale.row+'px','--button':scale.button+'px','--scale-pad':scale.pad+'px',
    '--card-depth':d.shadows?'var(--depth)':'none',
  }
}
