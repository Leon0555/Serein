export const themes = [
  { id: 'sunset', name: '落日', accent: '#C04417', night: '#FF9867', light: '#F5F5F6', dark: '#232326', swatch: '#E96B39' },
  { id: 'ocean', name: '海洋', accent: '#1A60BD', night: '#80B7FF', light: '#EFF4F9', dark: '#202831', swatch: '#4096E2' },
  { id: 'turquoise', name: '松石', accent: '#007769', night: '#57DDC0', light: '#EEF6F3', dark: '#1D2A28', swatch: '#1EA592' },
  { id: 'iris', name: '鸢尾', accent: '#7644B9', night: '#C6A0FF', light: '#F4F1F9', dark: '#282433', swatch: '#996ADB' },
  { id: 'nocturne', name: '夜幕', accent: '#394F76', night: '#ADC6F0', light: '#F0F2F5', dark: '#212633', swatch: '#455984' },
  { id: 'mist', name: '雾影', accent: '#202020', night: '#F0F0F0', light: '#F1F1F1', dark: '#101010', swatch: '#222222', canvas: ['#FFFFFF','#F6F6F6','#191919','#232323'] },
  { id: 'jade', name: '宝石', accent: '#006D4D', night: '#5ADDB0', light: '#EDF5F1', dark: '#1C2B26', swatch: '#14845D', canvas: ['#FCFEFD','#F3F8F5','#141B19','#1C2522'] },
  { id: 'vermilion', name: '橙光', accent: '#B6360A', night: '#FF996F', light: '#FBF1EB', dark: '#322521', swatch: '#DC510F', canvas: ['#FFFDFA','#FCF5F0','#1D1816','#28211E'] },
  { id: 'lavender', name: '紫霭', accent: '#6942AC', night: '#C7ADFF', light: '#F4F0FA', dark: '#2B2638', swatch: '#8764CD', canvas: ['#FDFCFF','#F7F4FC','#1B1921','#24212D'] },
  { id: 'stellar', name: '星海', accent: '#2258AF', night: '#8ABFFF', light: '#EDF3FC', dark: '#202C3A', swatch: '#3872C9', canvas: ['#FCFDFF','#F3F7FD','#141A22','#1B2430'] },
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
  themes:{sunset:'Sunset',ocean:'Ocean',turquoise:'Turquoise',iris:'Iris',nocturne:'Nocturne',jade:'Emerald',vermilion:'Orange Glow',lavender:'Lavender',stellar:'Starry Sea',mist:'Mist'},
  densities:{compact:'Compact',standard:'Standard',relaxed:'Comfortable'},
  motions:{lively:'Lively',soft:'Subtle',off:'Off'},
  modes:{system:'System',light:'Light',dark:'Dark'},
} as const
export const scales = {
  window:18, sidebar:16, tag:6, icon:16,
  compact:{row:42,button:30,pad:16,gap:26}, standard:{row:50,button:34,pad:20,gap:32}, relaxed:{row:58,button:38,pad:24,gap:36},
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
  const [base,panel,night,darkPanel]='canvas' in p?p.canvas:['#FFFFFF','#F8F8F9','#19191B','#222225']
  if(d.theme==='mist')return {
    light:{accent:p.accent,onAccent:'#FFFFFF',base,panel,rail:p.light,stroke:'#E4E4E4',ink:'#1B1B1B',muted:'#656565',field:'#7D7D7D'},
    dark:{accent:p.night,onAccent:'#171717',base:night,panel:darkPanel,rail:p.dark,stroke:'#393939',ink:'#F4F4F4',muted:'#B5B5B5',field:'#808080'},
  }
  return {
    light:{accent:p.accent,onAccent:'#FFFFFF',base,panel,rail:p.light,
      stroke:'#E7E7EB',ink:'#1F2025',muted:'#67686F',field:'canvas' in p?'#7B7D85':'#868791'},
    dark:{accent:p.night,onAccent:'#1C181B',base:night,panel:darkPanel,rail:p.dark,
      stroke:'#36363B',ink:'#F3F3F5',muted:'#B2B2BD',field:'canvas' in p?'#858690':'#7D7E87'},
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
