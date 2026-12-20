import { useState } from 'react'
import { hexColor, swatches, themeColors, contrast, type Design, type Scheme, type Swatch } from '@serein/tokens'

export const schemes=['light','dark'] as const
type Frame={origin:Design;value:Design}
type History={now:Frame;past:Frame[];future:Frame[];group?:string;time:number}
const start=(design:Design):History=>({now:{origin:design,value:design},past:[],future:[],time:0})
const same=(a:Design,b:Design)=>JSON.stringify(a)===JSON.stringify(b)
const safe=(raw:Design,fallback:Design)=>{
  if(!raw.colors)return raw
  const colors={light:{...raw.colors.light},dark:{...raw.colors.dark}}
  for(const scheme of schemes)for(const key of swatches){
    if(!hexColor(colors[scheme][key]))colors[scheme][key]=themeColors(fallback)[scheme][key]
  }
  return {...raw,colors}
}
const checks:[Swatch,Swatch,number][]=[
  ['ink','base',4.5],['ink','panel',4.5],['ink','rail',4.5],['muted','base',4.5],['onAccent','accent',4.5],['accent','base',4.5],
]
export function assess(design:Design) {
  const palettes=themeColors(design)
  return schemes.flatMap(scheme=>checks.map(([foreground,background,min])=>{
    const c=palettes[scheme]
    const ratio=contrast(c[foreground],c[background])
    return {scheme,foreground,background,min,ratio,pass:ratio>=min}
  }))
}

export type Pane='colors'|'shape'|'checks'
export type Studio=ReturnType<typeof useStudio>
export function useStudio(current:Design,dark:boolean){
  const [saved,record]=useState<History>()
  const [mode,modeTo]=useState<Scheme>()
  const [pane,choose]=useState<Pane>('colors')
  const [error,report]=useState('')
  const history=saved??start(current)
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
      return {now:next,past:merged?h.past:[...h.past.slice(-59),h.now],future:[],group,time}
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
    record(h=>!h?.past.length?h:{
      now:h.past.at(-1)!,past:h.past.slice(0,-1),future:[h.now,...h.future],time:0,
    })
  }
  function redo(){
    report('')
    record(h=>!h?.future.length?h:{
      now:h.future[0],past:[...h.past,h.now],future:h.future.slice(1),time:0,
    })
  }
  function reveal(side:Scheme,key:Swatch){
    modeTo(side)
    choose('colors')
    requestAnimationFrame(()=>document.getElementById('color-'+key)?.focus())
  }
  return {origin,value,palette,preview,scheme,modeTo,pane,choose,checks,warnings,
    error,report,past:past.length,future:future.length,invalid,dirty:!same(value,origin),
    edit,color,undo,redo,reveal,
    base:(design:Design)=>push(()=>({origin:design,value:design})),
    reset:()=>push(f=>({origin:f.origin,value:f.origin})),
    importFile:(design:Design)=>{push(f=>({...f,value:design}));choose('colors')},
    saved:(design?:Design)=>{record(design?start(design):undefined);report('')},
  }
}
