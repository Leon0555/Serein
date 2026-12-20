import { useSyncExternalStore, useCallback, useRef, useEffect } from 'react'
import { flushSync } from 'react-dom'
import { durations, timings, type Design, type Mode } from '@serein/tokens'
export * from './recipe'
export { MotionConfig, motion, LayoutGroup, useAnimate } from 'motion/react'

export function useMatch(query: string) {
  return useSyncExternalStore(useCallback(listener=>{
    const media=window.matchMedia(query)
    media.addEventListener('change',listener)
    return ()=>media.removeEventListener('change',listener)
  },[query]),()=>window.matchMedia(query).matches,()=>false)
}

export function useAppearance(d:Design) {
  const system=useMatch('(prefers-color-scheme: dark)')
  const reduce=useMatch('(prefers-reduced-motion: reduce)')
  const dark=d.mode==='system'?system:d.mode==='dark'
  const motion=reduce?'off':d.motion
  return {system,reduce,dark,motion,ms:durations[motion]}
}

// Keep the latest requested mode authoritative even when a previous transition
// has been interrupted before its update callback runs.
export function useModeChange(d:Design, update:(m:Mode)=>void) {
  const {system,dark,ms,motion}=useAppearance(d)
  const transition=useRef<ViewTransition|null>(null)
  const seq=useRef(0)
  useEffect(()=>()=>{seq.current++;transition.current?.skipTransition()},[])
  return (mode:Mode)=>{
    const ticket=++seq.current
    transition.current?.skipTransition()
    if(mode===d.mode)return
    const el=document.activeElement
    const rect=el instanceof HTMLElement?el.getBoundingClientRect():undefined
    const x=rect?.width?rect.left+rect.width/2:innerWidth/2
    const y=rect?.height?rect.top+rect.height/2:innerHeight/2
    const next=mode==='system'?system:mode==='dark'
    if(mode==='system'||dark===next||!ms||!document.startViewTransition){update(mode);return}
    const vt=document.startViewTransition(()=>{if(ticket===seq.current)flushSync(()=>update(mode))})
    transition.current=vt
    vt.ready.then(()=>{
      if(ticket!==seq.current)return
      const radius=Math.hypot(Math.max(x,innerWidth-x),Math.max(y,innerHeight-y))
      document.documentElement.animate({
        clipPath:['circle(0px at '+x+'px '+y+'px)','circle('+radius+'px at '+x+'px '+y+'px)']
      },{duration:motion==='lively'?timings.expressive:timings.normal,easing:'cubic-bezier(.24,.65,.26,1)',pseudoElement:'::view-transition-new(root)'})
    }).catch(()=>{})
    const clear=()=>{if(transition.current===vt)transition.current=null}
    void vt.finished.then(clear,clear)
  }
}
export function slide(ms:number) {
  return ms?{type:'spring' as const,bounce:.14,duration:ms/900}:{duration:0}
}
