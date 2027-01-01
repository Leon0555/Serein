import { useLayoutEffect, useState } from 'react'
import { useSerein, type Notice } from '@serein/ui'
import type { Edge } from '@serein/tokens'
import type { WindowMetrics } from '@serein/electron/bridge'

export function useFrame(edge:Edge,notify:Notice,tinted=false){
  const [info,setInfo]=useState<WindowMetrics|null>(null)
  const {dark,locale,t}=useSerein()
  useLayoutEffect(()=>{
    const radius=info?.shaped&&edge!=='native'?edge+'px':'0px'
    document.documentElement.style.setProperty('--window-radius',radius)
    document.documentElement.dataset.outline=radius==='0px'?'system':'custom'
  },[info,edge])
  useLayoutEffect(()=>{
    const host=window.serein
    if(!host)return
    let live=true
    const off=host.listen(setInfo)
    host.style(dark,edge,locale,tinted).then(next=>{if(live)setInfo(next)}).catch(()=>{
      if(live)notify(t('外框调整失败，请试用系统原生轮廓','Could not change the frame. Try the system frame.'))
    })
    return ()=>{live=false;off()}
  },[dark,edge,locale,tinted,notify,t])
  return info
}
