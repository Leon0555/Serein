import {useState} from 'react'
import {BarChart, DonutChart, MetricCard, ProgressRing, Sparkline, TimeRangePicker, TrendChart, bounds, clock, type TimeWindow} from '@serein/charts'
import '@serein/charts/styles.css'

// Copy into a monitoring project. Render inside SereinProvider.
// The host supplies absolute minute keys in the displayed zone.
export default function Charts({now=899}:{now?:number}){
  const [view,change]=useState<TimeWindow>({minutes:15})
  const [start,end]=bounds(view,now)
  const ticks=Array.from({length:end-start+1},(_,i)=>start+i)
  const desktop=ticks.map(m=>m%7===0?null:10+m%4)
  const web=ticks.map(m=>m%7===0?null:6+m%5)
  const sum=(values:(number|null)[])=>values.reduce<number>((s,v)=>s+(v??0),0)
  const a=sum(desktop),b=sum(web),total=a+b
  const pin=()=>change(v=>v.end==null?{...v,end:now}:v)
  return <section className="sc-board">
    <TimeRangePicker value={view} onChange={change} zone="UTC+8" now={now}/>
    {desktop.every(v=>v===null)?<p>没有完整采样</p>:<>
      <MetricCard label="请求量" unit="次" value={total} caption="仅汇总完整采样"/>
      <div>桌面端 <Sparkline area values={desktop}/> 桌面端占比
        <ProgressRing label="桌面端占比" value={100*a/total}/></div>
      <TrendChart title="每分钟请求" unit="次/分" times={ticks.map(clock)} live={view.end==null} onPin={pin}
        series={[{id:'desktop',label:'桌面端',values:desktop},{id:'web',label:'网页端',values:web}]}/>
      <BarChart title="服务请求" series={['桌面端','网页端']} live={view.end==null} onPin={pin}
        items={[{id:'sync',label:'同步',values:[a,b]}]}/>
      <DonutChart title="请求来源" onPin={pin} live={view.end==null}
        items={[{id:'desktop',label:'桌面端',value:a},{id:'web',label:'网页端',value:b},{id:'other',label:'其他',value:0}]}/>
    </>}
  </section>
}
