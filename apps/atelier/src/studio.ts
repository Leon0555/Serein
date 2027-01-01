import { useState } from 'react'
import { designTokens, hexColor, swatches, themeColors, contrast, type Design, type Scheme, type Swatch } from '@serein/tokens'

export const schemes=['light','dark'] as const
type Frame={origin:Design;value:Design}
type History={source:Design;now:Frame;past:Frame[];future:Frame[];group?:string;time:number}
const start=(design:Design,source=design):History=>({source,now:{origin:design,value:design},past:[],future:[],time:0})
const same=(a:Design,b:Design)=>JSON.stringify(a)===JSON.stringify(b)
const safe=(raw:Design,fallback:Design)=>{
  if(!raw.colors)return raw
  const colors={light:{...raw.colors.light},dark:{...raw.colors.dark}}
  for(const scheme of schemes)for(const key of swatches){
    if(!hexColor(colors[scheme][key]))colors[scheme][key]=themeColors(fallback)[scheme][key]
  }
  return {...raw,colors}
}
type Tone=Swatch|'positive'|'negative'|'warning'
const checks:[Tone,Swatch,number][]=[
  ['ink','base',4.5],['ink','panel',4.5],['ink','rail',4.5],['muted','base',4.5],['muted','panel',4.5],
  ['onAccent','accent',4.5],['accent','base',4.5],
  ['positive','base',4.5],['negative','base',4.5],['warning','base',4.5],
  ['positive','panel',4.5],['negative','panel',4.5],['warning','panel',4.5],
  ['field','base',3],['field','panel',3],
]
export function assess(design:Design) {
  const palettes=designTokens(design).colors
  return schemes.flatMap(scheme=>checks.map(([foreground,background,min])=>{
    const c=palettes[scheme]
    const ink=c[foreground],surface=c[background]
    const ratio=contrast(ink,surface)
    // Status colors are derived from the scheme. Link to the editable surface.
    const edit=foreground==='positive'||foreground==='negative'||foreground==='warning'?background:foreground
    return {scheme,foreground,background,ink,surface,edit,min,ratio,pass:ratio>=min}
  }))
}

export type Pane='colors'|'shape'|'checks'
export type Studio=ReturnType<typeof useStudio>
export function useStudio(current:Design,dark:boolean){
  const [saved,record]=useState<History>()
  const [mode,modeTo]=useState<Scheme>()
  const [pane,choose]=useState<Pane>('colors')
  const [error,report]=useState('')
  // Retain live edits across navigation. A clean undo stack may follow a new workbench.
  const changed=!!saved&&!same(saved.source,current)
  const resetClean=changed&&same(saved.now.origin,saved.now.value)&&(!saved.past.length||same(saved.now.origin,saved.source))
  if(resetClean)record(undefined)
  const history=(!resetClean&&saved)||start(current)
  const stale=!same(history.source,current)&&!same(history.now.value,current)
  const {past,future,now}=history
  const {origin,value}=now
  const scheme=mode??(dark?'dark':'light')
  const preview=safe(value,origin)
  const palette=themeColors(value)
  const invalid=schemes.flatMap(s=>swatches.filter(k=>!hexColor(palette[s][k])).map(key=>({scheme:s,key})))
  const checks=assess(preview)
  const warnings=checks.filter(r=>!r.pass)
  function push(make:(frame:Frame)=>Frame,group?:string) {
    report('')
    const time=performance.now()
    record(last=>{
      const h=last??start(current)
      const next=make(h.now)
      if(same(next.origin,h.now.origin)&&same(next.value,h.now.value))return h
      const merged=group&&h.group===group&&time-h.time<900
      return {source:h.source,now:next,past:merged?h.past:[...h.past.slice(-59),h.now],future:[],group,time}
    })
  }
  function edit(patch:Partial<Design>,group?:string){
    push(f=>({...f,value:{...f.value,...patch}}),group)
  }
  function color(key:Swatch,hex:string){
    push(f=>{
      const colors=themeColors(f.value)
      const next={...colors,[scheme]:{...colors[scheme],[key]:hex}}
      const original=themeColors({...f.value,colors:undefined})
      const custom=schemes.some(side=>swatches.some(k=>next[side][k].toUpperCase()!==original[side][k]))
      return {...f,value:{...f.value,colors:custom?next:undefined}}
    },scheme+key)
  }
  function undo(){
    report('')
    record(h=>!h?.past.length?h:{source:h.source,
      now:h.past.at(-1)!,past:h.past.slice(0,-1),future:[h.now,...h.future],time:0,
    })
  }
  function redo(){
    report('')
    record(h=>!h?.future.length?h:{source:h.source,
      now:h.future[0],past:[...h.past,h.now],future:h.future.slice(1),time:0,
    })
  }
  function reveal(side:Scheme,key:Swatch){
    modeTo(side)
    choose('colors')
    requestAnimationFrame(()=>document.getElementById('color-'+key)?.focus())
  }
  return {stale,origin,value,palette,preview,scheme,modeTo,pane,choose,checks,warnings,
    error,report,past:past.length,future:future.length,invalid,dirty:!same(value,origin),
    edit,color,undo,redo,reveal,
    base:(design:Design)=>push(()=>({origin:design,value:design})),
    reset:()=>push(f=>({origin:f.origin,value:f.origin})),
    importFile:(design:Design)=>{push(f=>({...f,value:design}));choose('colors')},
    saved:(design?:Design)=>{record(design?start(design,current):undefined);report('')},
  }
}
