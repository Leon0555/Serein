import { durations, isDesign, scales, selected, themeColors, type Design, type Scheme, type Palette, type Swatch } from './design'

// Store concrete sRGB values here. Consumers without a CSS engine must not
// need var(), color-mix(), a browser font parser, or a second palette.
function mix(front:string, back:string, percent:number) {
  return '#' + [1,3,5].map(i=>{
    const a=parseInt(front.slice(i,i+2),16), b=parseInt(back.slice(i,i+2),16)
    return Math.round((a*percent+b*(100-percent))/100).toString(16).padStart(2,'0')
  }).join('').toUpperCase()
}

function semantic(d:Design, scheme:Scheme, color:Palette) {
  const dark=scheme==='dark'
  const original=themeColors({...d,colors:undefined})[scheme]
  const deep='canvas' in selected(d.theme)
  const changed=(key:Swatch)=>deep||original[key]!==color[key].toUpperCase()
  const warm=!dark && d.theme==='sunset' && !changed('accent') && !changed('base')
  return {
    ...color,
    separator:changed('stroke')?color.stroke:dark?'#38383E':'#E7E7EA',
    navInk:changed('ink')||changed('rail')?mix(color.ink,color.rail,82):dark?'#D2D2DB':'#494B53',
    elevated:changed('panel')?color.panel:dark?'#2A2A2E':'#FFFFFF',
    soft:changed('ink')||changed('base')?mix(color.ink,color.base,6):dark?'#303034':'#F1F1F3',
    fill:changed('ink')||changed('panel')?mix(color.ink,color.panel,9):dark?'#343438':'#EDEDF0',
    wash:warm?'#FFEADD':mix(color.accent,color.base,dark?16:10),
    hovered:dark?'#FFFFFF0E':'#1515210D',
    positive:dark?'#75D3B0':'#116951', negative:dark?'#FF989E':'#B52E36', warning:dark?'#FFCF80':'#8F5400',
  }
}

export const designFormat='serein.design'
export type DesignTokens=ReturnType<typeof designTokens>
export type SemanticColors=ReturnType<typeof semantic>
export type ShadowLayer={xPx:number;yPx:number;blurPx:number;color:string}

export function designTokens(d:Design) {
  if(!isDesign(d))throw Error('Invalid theme')
  const {light,dark}=themeColors(d)
  const scale=scales[d.density], durationMs=durations[d.motion]
  return {
    kind:designFormat,version:1 as const,theme:d.theme,mode:d.mode,density:d.density,
    colors:{light:semantic(d,'light',light),dark:semantic(d,'dark',dark)},
    typography:{
      fonts:['Segoe UI Variable Text','Segoe UI','Microsoft YaHei UI','system-ui','sans-serif'],
      monoFonts:['Cascadia Mono','Consolas','monospace'],
      bodyPx:14,bodyLineHeight:1.5,captionPx:13,titlePx:27,titleWeight:690,headingPx:17,headingWeight:650,
    },
    spacing:{rowPx:scale.row,buttonPx:scale.button,paddingPx:scale.pad,gapPx:scale.gap,iconPx:scales.icon},
    radius:{cardPx:d.card,controlPx:d.control,sidebarPx:scales.sidebar,tagPx:scales.tag,windowPx:scales.window},
    shadow:{
      enabled:d.shadows,
      light:[{xPx:0,yPx:8,blurPx:24,color:'#1717250C'},{xPx:0,yPx:2,blurPx:5,color:'#17172508'}],
      dark:[{xPx:0,yPx:10,blurPx:24,color:'#00000022'},{xPx:0,yPx:2,blurPx:6,color:'#00000022'}],
    },
    motion:{preset:d.motion,durationMs,softMs:Math.round(durationMs*.55),easing:[.2,.75,.23,1]},
  }
}
