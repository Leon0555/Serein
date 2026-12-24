import type { Design, Brand, Scheme } from './design'
import { designTokens, type DesignTokens, type ShadowLayer } from './tokens'

const fontStack=(fonts:string[])=>fonts.map(f=>f.includes(' ')?'"'+f+'"':f).join(',')
const shadowCSS=(layers:ShadowLayer[])=>layers.map(s=>s.xPx+'px '+s.yPx+'px '+s.blurPx+'px '+s.color).join(', ')

function visual(t:DesignTokens, scheme:Scheme) {
  const c=t.colors[scheme], depth=shadowCSS(t.shadow[scheme])
  return {
    accent:c.accent,'on-accent':c.onAccent,base:c.base,panel:c.panel,hairline:c.stroke,
    ink:c.ink,muted:c.muted,'field-stroke':c.field,separator:c.separator,'nav-ink':c.navInk,
    elevated:c.elevated,soft:c.soft,fill:c.fill,wash:c.wash,hovered:c.hovered,
    positive:c.positive,negative:c.negative,warning:c.warning,depth,'rail-bg':c.rail,
    'card-depth':t.shadow.enabled?depth:'none',
  }
}

function metrics(t:DesignTokens, reduce:boolean) {
  const {typography:f,spacing:s,radius:r,motion:m}=t
  return {
    font:fontStack(f.fonts),mono:fontStack(f.monoFonts),
    'body-size':f.bodyPx+'px','line-height':String(f.bodyLineHeight),'caption-size':f.captionPx+'px',
    'title-size':f.titlePx+'px','title-weight':String(f.titleWeight),
    'heading-size':f.headingPx+'px','heading-weight':String(f.headingWeight),
    motion:(reduce?0:m.durationMs)+'ms','soft-motion':(reduce?0:m.softMs)+'ms',
    curve:'cubic-bezier('+m.easing.join(',')+')',
    'radius-card':r.cardPx+'px','radius-control':r.controlPx+'px','radius-sidebar':r.sidebarPx+'px',
    'radius-tag':r.tagPx+'px','radius-window':r.windowPx+'px',icon:s.iconPx+'px',
    row:s.rowPx+'px',button:s.buttonPx+'px','scale-pad':s.paddingPx+'px','density-gap':s.gapPx+'px',
  }
}

// App branding remains local to the host, independent from the saved theme.
export function variables(d:Design,dark:boolean,reduce=false,brand?:Brand):Record<string,string> {
  const t=designTokens(d)
  const colors=visual(t,dark?'dark':'light')
  if(brand){
    colors.accent=dark?brand.dark:brand.light
    colors['on-accent']=dark?brand.onDark??'#1c181b':brand.onLight??'#fff'
    colors.wash='color-mix(in srgb,var(--accent) '+(dark?16:10)+'%,var(--base))'
  }
  return Object.fromEntries(Object.entries({...colors,...metrics(t,reduce)}).map(([key,v])=>['--'+key,v]))
}

// Keep the public v1 CSS spellings. The unsuffixed color follows the active
// scheme. Explicit -dark swatches remain available to existing consumers.
const names:Record<string,string>={
  'rail-bg':'sidebar',hairline:'stroke','field-stroke':'field','card-depth':'shadow',
  'radius-card':'card-radius','radius-control':'control-radius','radius-tag':'tag-radius',
  'radius-window':'window-radius','radius-sidebar':'sidebar-radius',motion:'transition-time',
  'soft-motion':'soft-transition-time','scale-pad':'padding','density-gap':'gap',button:'button-height',row:'row-height',
}
function block(selector:string,values:Record<string,string>,suffix='') {
  const lines=Object.entries(values).map(([key,val])=>'  --serein-'+(names[key]??key)+suffix+': '+val+';')
  return selector+' {\n'+lines.join('\n')+'\n}\n'
}

export function designCSS(t:DesignTokens) {
  const light=visual(t,'light'), dark=visual(t,'dark')
  const header='/* '+t.kind+' v'+t.version+' · '+t.theme+' · '+t.density+' */\n'
  const base=block(':root',{...light,...metrics(t,false)})+block(':root',dark,'-dark')
  const system=t.mode==='system'?'@media (prefers-color-scheme: dark) {\n'+
    block(':root:not([data-scheme])',dark)+'}\n':''
  const active=block(t.mode==='dark'?':root:not([data-scheme="light"])':':root[data-scheme="dark"]',dark)
  const reduced='@media (prefers-reduced-motion: reduce) {\n'+
    block(':root',{motion:'0ms','soft-motion':'0ms'})+'}\n'
  return header+base+system+active+reduced
}
