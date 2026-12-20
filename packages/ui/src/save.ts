import { useEffect, useRef, useState } from 'react'

export type SavePhase = 'idle'|'editing'|'saving'|'saved'|'error'
/**
 * Mount one editor per record (key by id). One write in flight at most.
 * A newer edit replaces only the pending snapshot. A stale completion cannot
 * roll back the field or acknowledge a newer draft. No retries without intent.
 */
export function useAutosave<T>(initial:T,write:(value:T)=>Promise<void>,delay=500) {
  const [draft,show]=useState(initial)
  const [phase,setPhase]=useState<SavePhase>('idle')
  const next=useRef(initial)
  const revision=useRef(0),confirmed=useRef(0)
  const timer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined)
  const sending=useRef(false),queued=useRef(false),active=useRef(true),held=useRef(false)
  const commit=useRef(write)
  commit.current=write
  useEffect(()=>{
    active.current=true
    return ()=>{active.current=false;clearTimeout(timer.current)}
  },[])
  function flush(){
    clearTimeout(timer.current)
    if(!active.current||held.current||revision.current===confirmed.current)return
    if(sending.current){queued.current=true;return}
    const ticket=revision.current, snapshot=next.current
    sending.current=true
    setPhase('saving')
    async function send(){
      try{
        await commit.current(snapshot)
        if(!active.current)return
        confirmed.current=ticket
        if(revision.current===ticket)setPhase('saved')
      }catch{
        if(active.current&&revision.current===ticket)setPhase('error')
      }finally{
        sending.current=false
        if(active.current&&queued.current){queued.current=false;flush()}
      }
    }
    void send()
  }
  function edit(value:T,policy:'debounce'|'hold'|'now'='debounce') {
    revision.current++
    next.current=value
    show(value)
    setPhase('editing')
    clearTimeout(timer.current)
    queued.current=false
    held.current=policy==='hold'
    if(policy==='now')flush()
    if(policy==='debounce')timer.current=setTimeout(flush,delay)
  }
  return {draft,phase,edit,flush,retry:flush,dirty:phase!=='idle'&&phase!=='saved'}
}
