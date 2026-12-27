/** @jsxRuntime automatic */
import { createContext, useContext, useLayoutEffect, useMemo, type CSSProperties, type ReactNode } from 'react'
import { Theme } from '@astryxdesign/core/theme'
import { neutralTheme } from '@astryxdesign/theme-neutral/built'
import { InternationalizationProvider } from '@astryxdesign/core/i18n'
import zhCN from '@astryxdesign/core/locales/zh-CN.generated.js'
import { MotionConfig, useAppearance } from '@serein/motion'
import { defaults, durations, variables, type Brand, type Design } from '@serein/tokens'

export type Translate = (zh:string,en:string)=>string
export type LanguagePack = { locale:string; labels?:Readonly<Record<string,string>> }
const base = {locale:'zh-CN',t:((zh:string)=>zh) as Translate,design:defaults,dark:false,ms:320,reduce:false}
const Context=createContext(base)
export const useSerein=()=>useContext(Context)
const builtIn={'zh-CN':zhCN}

// One provider per document so that portalled Astryx dialogs inherit the theme.
export function SereinProvider({design=defaults,brand,locale='zh-CN',labels,children}:
  LanguageProps & {design?:Design;brand?:Brand;children:ReactNode}) {
  const {dark,reduce,motion,ms}=useAppearance(design)
  const t=useMemo<Translate>(()=>(zh,en)=>labels?.[en]??(locale.startsWith('zh')?zh:en),[locale,labels])
  const value=useMemo(()=>({locale,design,dark,reduce,ms,t}),[design,dark,reduce,ms,locale,t])
  // Restore host styles only on unmount. Removing them between React commits
  // lets child layout reads start transitions from the light stylesheet defaults.
  useLayoutEffect(()=>{
    const root=document.documentElement
    const attrs=['lang','data-scheme','data-palette','data-density','data-motion','data-brand']
    const previous=attrs.map(a=>root.getAttribute(a))
    const keys=[...Object.keys(variables(defaults,false)),'color-scheme']
    const vars=keys.map(k=>[k,root.style.getPropertyValue(k),root.style.getPropertyPriority(k)])
    return ()=>{
      attrs.forEach((k,i)=>previous[i]===null?root.removeAttribute(k):root.setAttribute(k,previous[i]!))
      vars.forEach(([k,v,p])=>v?root.style.setProperty(k,v,p):root.style.removeProperty(k))
    }
  },[])
  useLayoutEffect(()=>{document.documentElement.lang=locale},[locale])
  useLayoutEffect(()=>{
    const root=document.documentElement
    const scheme=dark?'dark':'light'
    root.dataset.scheme=scheme
    root.dataset.palette=design.theme
    root.dataset.density=design.density
    root.dataset.motion=motion
    root.toggleAttribute('data-brand',!!brand)
    root.style.colorScheme=scheme
    for(const [key,v] of Object.entries(variables(design,dark,reduce,brand)))root.style.setProperty(key,v)
  },[design,dark,reduce,motion,brand])
  return <Context.Provider value={value}>
    <InternationalizationProvider locale={locale} messages={builtIn}>
      <Theme theme={neutralTheme} mode={dark?'dark':'light'}>
        <MotionConfig reducedMotion={ms?'user':'always'}>{children}</MotionConfig>
      </Theme>
    </InternationalizationProvider>
  </Context.Provider>
}
type LanguageProps=Partial<LanguagePack>

// A local sample may differ from the document in both mode and palette.
// It never writes document-level variables, preferences or host-window state.
export function DesignPreview({design,scheme,children,className=''}:{
  design:Design;scheme:'light'|'dark';children:ReactNode;className?:string
}){
  const outer=useSerein()
  const dark=scheme==='dark'
  const ms=outer.reduce?0:durations[design.motion]
  const style={...variables(design,dark,outer.reduce),colorScheme:scheme} as CSSProperties
  return <Context.Provider value={{...outer,dark,ms,design}}>
    <div className={'sr-design-sample '+className} style={style} data-scheme={scheme} data-density={design.density}>
      <Theme theme={neutralTheme} mode={scheme}>
        <MotionConfig reducedMotion={ms?'user':'always'}>{children}</MotionConfig>
      </Theme>
    </div>
  </Context.Provider>
}
