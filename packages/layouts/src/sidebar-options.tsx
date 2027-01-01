/** @jsxRuntime automatic */
import type {Design,ThemeID} from '@serein/tokens'
import {Check} from 'lucide-react'
import {useSerein} from '@serein/ui'

const layouts=[
  ['floating','悬浮侧栏','Floating'],['flush','沉浸侧栏','Flush'],
  ['groove','流动凹槽','Groove'],['inset','嵌入式内容区','Inset content']
] as const
const tones=[
  ['theme','跟随主题','Match theme'],['jade','宝石','Emerald'],['orange','橙光','Orange Glow'],
  ['iris','紫霭','Violet'],['ocean','星海','Starry Sea'],['midnight','炭黑','Charcoal']
] as const
export type SidebarStyle={layout:typeof layouts[number][0];tone:typeof tones[number][0]}
export const defaultSidebar:Readonly<SidebarStyle>=Object.freeze({layout:'floating',tone:'theme'})
export function readSidebar(value?:Partial<SidebarStyle>|null):SidebarStyle{
  return {layout:layouts.find(([id])=>id===value?.layout)?.[0]??'floating',
          tone:tones.find(([id])=>id===value?.tone)?.[0]??'theme'}
}

const completeThemes: Record<Exclude<SidebarStyle['tone'],'theme'>,ThemeID>={jade:'jade',orange:'vermilion',iris:'lavender',ocean:'stellar',midnight:'mist'}
export function themedSidebar(theme:ThemeID,layout:SidebarStyle['layout']='floating',dark=false):SidebarStyle{
  if(theme==='mist'&&!dark)return {layout,tone:'theme'}
  const tone=tones.find(([id])=>id!=='theme'&&completeThemes[id]===theme)?.[0]??'theme'
  return {layout,tone}
}
// One-way migration for the preview which stored a separate rail color. Keep custom swatches.
export function restoreAppearance(design:Design,saved?:Partial<SidebarStyle>){
  const {layout,tone}=readSidebar(saved)
  return {design:tone==='theme'||design.theme==='mist'||themedSidebar(design.theme).tone!=='theme'?design:{...design,theme:completeThemes[tone]},sidebar:{layout,tone:'theme' as const}}
}
export function SidebarOptions({value,onChange,layoutOnly=false}:{value:SidebarStyle;onChange:(next:SidebarStyle)=>void;layoutOnly?:boolean}){
  const {t}=useSerein()
  const layout=t('窗口布局','Window layout'),tone=t('侧栏配色','Sidebar color')
  return <div className="sr-sidebar-options">
    <section><h2>{layout}</h2>
      <div className="sr-choices" role="group" aria-label={layout}>
        {layouts.map(([id,zh,en])=><button key={id} type="button" aria-pressed={value.layout===id}
          onClick={()=>onChange({...value,layout:id})}>
          <span aria-hidden="true" className="sr-mini sr-tone" data-tone={value.tone} data-shape={id}><i/></span>
          <span>{t(zh,en)}</span>
        </button>)}
      </div>
    </section>
    {!layoutOnly&&<section><h2>{tone}</h2>
      <div className="sr-choices sr-tones" role="group" aria-label={tone}>
        {tones.map(([id,zh,en])=><button key={id} type="button" aria-pressed={value.tone===id}
          onClick={()=>onChange({...value,tone:id})}>
          <span className="sr-dot sr-tone" data-tone={id} aria-hidden="true">{value.tone===id&&<Check size={14} strokeWidth={2.6}/>}</span>
          <span>{t(zh,en)}</span>
        </button>)}
      </div>
    </section>}
  </div>
}
