import {useEffect, useMemo, useState} from 'react'
import {ChartNoAxesCombined, RotateCw} from 'lucide-react'
import {Button, Segments, Selector, useSerein} from '@serein/ui'
import {BarChart, DonutChart, Sparkline, TrendChart, TimeRangePicker, bounds, clock, type TimeWindow} from '@serein/charts'
import '@serein/charts/styles.css'
import {count, first, latest, pending, services, stepMs, summarize, zone, type Counts, type Scenario} from './monitor-data'
import './monitoring.css'

const average=(v:Counts)=>count(v)?Math.round(v.elapsed/count(v)):null
function useReplay(){
  const [origin]=useState(()=>performance.now())
  const [now,tick]=useState(latest)
  const [view,change]=useState<TimeWindow>({minutes:15})
  const [scenario,select]=useState<Scenario>('normal')
  const [snapshot,retain]=useState({minute:latest,source:scenario})
  const locked=scenario==='expired'||scenario==='failed'
  const current=()=>latest+Math.floor((performance.now()-origin)/stepMs)
  useEffect(()=>{
    if(view.end!=null||locked)return
    function update(){tick(current())}
    update()
    const timer=setInterval(update,Math.min(stepMs,1000))
    document.addEventListener('visibilitychange',update)
    return ()=>{clearInterval(timer);document.removeEventListener('visibilitychange',update)}
  },[origin,view.end,locked])
  function simulate(next:Scenario){
    if(!locked)retain({minute:now,source:scenario})
    tick(current());select(next)
  }
  function setView(next:TimeWindow){tick(current());change(next)}
  const minute=locked?snapshot.minute:now
  const source=locked?snapshot.source:scenario
  const [start,end]=bounds(view,minute)
  const data=useMemo(()=>summarize(start,end,source),[start,end,source])
  function pin(){if(!locked&&view.end==null)change({...view,end:minute})}
  return {minute,view,setView,scenario,simulate,locked,start,end,data,pin}
}

export default function Monitoring(){
  const {t,locale}=useSerein()
  const {minute,view,setView,scenario,simulate,locked,start,end,data,pin}=useReplay()
  const outside=end<first
  const {totals,byService,rows,gaps,empty}=data
  const [group,by]=useState<'time'|'service'|'trend'>('time')
  const fmt=(v:number)=>v.toLocaleString(locale)
  const ms=(v:Counts)=>average(v)===null?'—':fmt(average(v)!)+' ms'
  const labels=services.map(s=>t(s.label,s.en))
  const channels=[t('桌面端','Desktop'),t('网页端','Web')] as const
  const complete=t('已完成','Completed'),queue=t('排队中','Queued'),failed=t('失败','Failed')
  const measurements=[count,(c:Counts)=>c.completed,average]
  const status=locked?(scenario==='failed'?t('加载失败','Failed'):t('数据过期','Stale')):
    empty?t('无采样','No samples'):view.end!=null?t('已暂停','Paused'):t('实时','Live')
  const sources:Record<Scenario,string>={normal:t('模拟数据','Simulated'),partial:t('部分缺测','Partial'),empty:t('无数据','Empty'),
    expired:t('数据过期','Stale'),failed:t('加载失败','Failed')}
  const entries=group==='time'?rows.map(r=>({key:r.minute,name:clock(r.minute),value:r.value})):
    byService.map((v,i)=>({key:services[i].id,name:labels[i],value:v}))
  const ordered=rows.slice().reverse()
  const title=t('事件明细','Event details')
  return <div className="sc-board sm-board">
    <div className="sm-toolbar">
      <div className="sm-caption">
        <span className="sm-badge" data-tone={locked?'error':empty||view.end!=null?'muted':'live'} role="status">{status}</span>
        <span className="sm-time">{locked&&!empty&&<span className="sm-last">{t('上次采样','Last snapshot')} </span>}{clock(start)} – {clock(end)} <span>{zone}</span></span>
        {locked?<Button label={scenario==='failed'?t('重试','Retry'):t('刷新','Refresh')} variant="text"
          icon={<RotateCw/>} onClick={()=>simulate('normal')}/>:!!gaps&&!empty&&
          <span className="sm-gaps">{t('缺测 '+gaps+' 分钟',gaps+' min missing')}</span>}
      </div>
      <TimeRangePicker value={view} now={minute} zone={zone} onChange={setView} disabled={locked}/>
      <div className="sm-source"><Selector isLabelHidden label={t('模拟场景','Scenario')} value={scenario}
        options={Object.entries(sources).map(([value,label])=>({value,label}))}
        onChange={value=>simulate(value as Scenario)}/></div>
    </div>
    {empty?<section className="sm-empty">
      <ChartNoAxesCombined size={28}/><h3>{t('暂无数据','No data')}</h3>
      <Button label={outside?t('回到最新时段','Latest samples'):t('恢复数据','Restore data')} variant="secondary"
        onClick={()=>{simulate('normal');if(outside)setView({minutes:view.minutes})}}/>
    </section>:<>
      <div className="sm-metrics">
        {[t('请求总量','Total requests'),complete,t('平均耗时','Mean latency')].map((label,i)=>
          <div key={label}><div><span>{label}</span><strong>{[fmt(count(totals)),fmt(totals.completed),ms(totals)][i]}</strong></div>
            <Sparkline area values={rows.map(r=>r.value?measurements[i](r.value):null).reverse()}/></div>)}
      </div>
      <div className="sm-panels">
        <BarChart title={t('服务请求','Requests')} items={byService.map((c,i)=>({
          label:labels[i],id:services[i].id,values:[c.desktop,c.web]
        }))} series={channels} onPin={pin} live={view.end==null}/>
        <DonutChart title={t('处理结果','Outcomes')} center={t('完成率','Completed')} onPin={pin} live={view.end==null}
          items={[{id:'completed',label:complete,value:totals.completed},
            {id:'pending',label:queue,value:pending(totals)},{id:'failed',label:failed,value:totals.failed}]}/>
      </div>
      <section className="sm-history">
        <header><h3>{title}</h3>
          <div className="sm-group"><Segments<'time'|'service'|'trend'> label={t('明细分组','Group by')} value={group} onChange={by}
            values={{time:t('按时间','Time'),service:t('按服务','Service'),trend:t('趋势图','Trend')}}/></div>
        </header>
        {group==='trend'?<TrendChart title={t('每分钟请求','Requests per minute')} unit={t('次/分','/min')}
          times={ordered.map(r=>clock(r.minute))} series={[
            {id:'desktop',label:channels[0],values:ordered.map(r=>r.value?.desktop??null)},
            {id:'web',label:channels[1],values:ordered.map(r=>r.value?.web??null)}
          ]} live={view.end==null} onPin={pin}/>:<div className="sm-scroll" tabIndex={0} role="region" aria-label={t('浏览明细','Browse details')} key={group}>
          <table aria-label={title}>
            <thead><tr>{[group==='time'?t('时间','Time'):t('服务','Service'),...channels,complete,queue,failed,
              t('平均耗时','Mean latency')].map(v=><th scope="col" key={v}>{v}</th>)}</tr></thead>
            <tbody>{entries.map(({key,name,value:v})=><tr key={key}>
              <th scope="row">{name}</th>
              {v?<>{[v.desktop,v.web,v.completed,pending(v),v.failed].map((n,i)=><td key={i}>{fmt(n)}</td>)}<td>{ms(v)}</td></>:
                <td className="sm-missing" colSpan={6}>{t('缺测','Missing')}</td>}
            </tr>)}</tbody>
          </table>
        </div>}
      </section>
    </>}
  </div>
}
