/** @jsxRuntime automatic */
import {useLayoutEffect,useRef,useState} from 'react'
import {Button,useSerein} from '@serein/ui'

type Entry={id:number;time:string;level:'info'|'warn'|'error';message:string}
type Reading={snapshot?:Entry[]|null;top?:number}
/** Key by stream. Optionally retain one reading object per stream across unmounts. */
export function ActivityLog({entries,limit=200,visible=true,reading}:{entries:readonly Entry[];limit?:number;visible?:boolean;reading?:Reading}){
  const {t}=useSerein()
  const [snapshot,freeze]=useState<Entry[]|null>(()=>reading?.snapshot??null)
  const [result,report]=useState('')
  const viewport=useRef<HTMLDivElement>(null)
  const cap=Math.max(1,Math.trunc(limit))
  const rows=(snapshot??entries).slice(-cap)
  const tail=rows.at(-1)?.id
  const paused=snapshot!==null
  const labels={info:t('信息','Info'),warn:t('警告','Warning'),error:t('错误','Error')}
  const text=(e:Entry)=>[e.time,labels[e.level],e.message].join('  ')
  useLayoutEffect(()=>{
    const el=viewport.current!
    if(reading)reading.snapshot=snapshot
    if(!visible||!el.clientHeight)return
    if(!paused)el.scrollTop=el.scrollHeight
    else if(reading?.top!==undefined)el.scrollTop=reading.top
  },[tail,paused,visible,reading,snapshot])
  useLayoutEffect(()=>{
    if(!result)return
    const id=setTimeout(()=>report(''),2200)
    return ()=>clearTimeout(id)
  },[result])
  async function copy(value:string){
    try{await navigator.clipboard.writeText(value);report(t('已复制','Copied'))}
    catch{report(t('复制失败，请手动选择文本','Copy failed. Select text manually'))}
  }
  return <div className="sr-events">
    <div className="sr-log-tools">
      <Button label={paused?t('回到最新','Jump to latest'):t('暂停跟随','Pause follow')}
        variant={paused?'primary':'secondary'} onClick={()=>freeze(paused?null:rows)}/>
      <Button label={t('复制全部','Copy all')} isDisabled={!rows.length} onClick={()=>copy(rows.map(text).join('\n'))}/>
      <span role="status">{result}</span>
    </div>
    <div ref={viewport} role="region" aria-label={t('日志内容','Log entries')} tabIndex={0}
      onScroll={e=>{
        const el=e.currentTarget
        if(!visible||!el.clientHeight)return
        if(reading)reading.top=el.scrollTop
        if(!paused&&el.scrollTop+el.clientHeight<el.scrollHeight-3)freeze(rows)
      }}>
      {!rows.length&&<p>{t('暂无日志','No entries')}</p>}
      {rows.map(e=><div key={e.id} data-level={e.level}>
        <time>{e.time}</time><strong>{labels[e.level]}</strong><span>{e.message}</span>
        <button type="button" aria-label={t('复制','Copy')+' '+e.time+' '+e.message} onClick={()=>copy(text(e))}>{t('复制','Copy')}</button>
      </div>)}
    </div>
  </div>
}
