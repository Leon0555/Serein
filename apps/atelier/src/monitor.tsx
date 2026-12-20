import { useMemo, useState } from 'react'
import { CircleCheck, Gauge, Search, Waves } from 'lucide-react'
import { Button, DataGrid, StatusPanel, TextInput, useSerein, type GridColumn } from '@serein/ui'
import { DashboardLayout } from '@serein/layouts'

type Event={id:number;code:string;elapsed:string;service:string;time:string;duration:number;result:string;ok:boolean}
const rowKey=(row:Event)=>String(row.id)
function series(count:number,seed:number) {
  return Array.from({length:count},(_,i)=>Math.round(52+6*Math.sin(i/4+seed)+10*Math.cos(i/7+seed)+Math.sin(i*7+4)*10+(i%29===0?26:0)))
}
function Trend({samples}:{samples:number[]}){
  const low=Math.min(...samples),high=Math.max(...samples)
  const points=samples.map((v,i)=>[i*84/(samples.length-1),26-(v-low)*21/Math.max(1,high-low)].join(',')).join(' ')
  return <svg className="trend" viewBox="0 0 84 30" aria-hidden="true">
    <polyline points={points} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round"/>
  </svg>
}
export function MonitorExample(){
  const {t,locale}=useSerein()
  const [query,search]=useState('')
  const [subset,setSubset]=useState<Set<string>|null>(null)
  const [chosen,select]=useState<Set<string>>(new Set())
  const samples=useMemo(()=>{
    const services=[t('图片处理','Image pipeline'),t('备份服务','Backup service'),t('全文索引','Full-text index'),t('文件同步','File sync')]
    return series(1200,1).map((v,i)=>{
      const ok=i%41!==19
      const s=16*3600-i*5
      const time=[Math.floor(s/3600),Math.floor(s/60)%60,s%60].map(n=>String(n).padStart(2,'0')).join(':')
      return {id:i+1,code:'#'+String(i+1).padStart(4,'0'),elapsed:(v+(ok?0:350))+' ms',service:services[i%4],time,duration:v+(ok?0:350),result:ok?t('完成','Done'):t('超时','Timeout'),ok}
    })
  },[t])
  const filtered=useMemo(()=>{
    const q=query.trim().toLocaleLowerCase(locale)
    return !q?samples:samples.filter(r=>[r.service,r.time,r.result,r.code].some(x=>x.toLocaleLowerCase(locale).includes(q)))
  },[query,samples,locale])
  const columns:GridColumn<Event>[]=useMemo(()=>[
    {key:'code',label:t('编号','ID'),width:110,cellClass:()=>'event-id'},
    {key:'service',label:t('服务','Service'),width:194},
    {key:'time',label:t('时间','Time'),width:135},
    {key:'elapsed',label:t('耗时','Duration'),width:122,
      compare:(a,b)=>a.duration-b.duration},
    {key:'result',label:t('结果','Result'),cellClass:r=>r.ok?'event-result good':'event-result warn'},
  ],[t])
  const visible=filtered.length
  const stats=useMemo(()=>{
    const data=Array.from({length:12},(_,i)=>samples.slice(i*100,(i+1)*100)).reverse()
    const mean=(rows:Event[])=>Math.round(rows.reduce((n,r)=>n+r.duration,0)/rows.length)
    const ok=(rows:Event[])=>rows.filter(r=>r.ok).length/rows.length*100
    return [
      {label:t('模拟事件','Sample events'),value:samples.length.toLocaleString(locale),icon:<Waves/>,series:null},
      {label:t('平均耗时','Avg. duration'),value:mean(samples)+' ms',icon:<Gauge/>,series:data.map(mean)},
      {label:t('完成率','Completion'),value:ok(samples).toFixed(1)+'%',icon:<CircleCheck/>,series:data.map(ok)},
    ]
  },[samples,t,locale])
  return <DashboardLayout label={t('监控示例','Monitor sample')} metrics={stats.map(item=>
    <article className="sample-metric surface" key={item.label}>
      <span>{item.icon}{item.label}</span>
      <div><strong>{item.value}</strong>{item.series&&<Trend samples={item.series}/>}</div>
    </article>)}>
    <DataGrid<Event> id="atelier.monitor" label={t('模拟事件记录','Sample event log')} rows={subset?filtered.filter(row=>subset.has(rowKey(row))):filtered} rowKey={rowKey}
      columns={columns} filterKey={JSON.stringify([query,!!subset])} height="clamp(270px,calc(100dvh - 405px),515px)" pinFirst
      selection={{keys:chosen,change:select,describe:r=>r.service+' '+r.id}}
      toolbar={<>
        <div className="log-search"><TextInput type="search" isLabelHidden hasClear label={t('搜索事件','Search events')}
          placeholder={t('搜索服务、时间或结果','Service, time or result')} value={query} onChange={value=>{search(value);select(new Set());setSubset(null)}}/></div>
        {subset?<Button label={t('查看全部','Show all')} onClick={()=>setSubset(null)}/>:chosen.size>0?<Button label={t('只看选中','Selected only')+' ('+chosen.size+')'} variant="ghost"
          onClick={()=>setSubset(new Set(chosen))}/>:<span className="subtle">{t(visible.toLocaleString(locale)+' 条',visible.toLocaleString(locale)+(visible===1?' event':' events'))}</span>}
      </>}
      empty={<StatusPanel status="no-results" icon={<Search/>} title={t('暂无匹配的事件','No matching events')}
        action={<Button label={t('清除搜索','Clear search')} onClick={()=>search('')}/>}/>}/>
  </DashboardLayout>
}
