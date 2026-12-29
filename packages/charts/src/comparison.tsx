import {useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent} from 'react'
import {Layers, Pin} from 'lucide-react'
import {useSerein} from '@serein/ui'
import {graphic, init, use, color as paint, type EChartsCoreOption} from 'echarts/core'
import {BarChart as Bars, PieChart as Pie} from 'echarts/charts'
import {GridComponent} from 'echarts/components'
import {SVGRenderer} from 'echarts/renderers'

use([Bars,Pie,GridComponent,SVGRenderer])

type Item={id:string;label:string}
type Base={title:string;onPin?:()=>void;live?:boolean}
export type BarItem=Item&{values:readonly [number,number]}
export type Slice=Item&{value:number}

function useCanvas(options:(css:CSSStyleDeclaration)=>EChartsCoreOption){
  const host=useRef<HTMLDivElement>(null)
  const chart=useRef<ReturnType<typeof init>|null>(null)
  useLayoutEffect(()=>{
    const el=host.current!
    const instance=init(el,undefined,{renderer:'svg'})
    chart.current=instance
    const resize=new ResizeObserver(()=>{
      if(el.clientWidth&&el.clientHeight)instance.resize({animation:{duration:0}})
    })
    resize.observe(el)
    return ()=>{resize.disconnect();instance.dispose();chart.current=null}
  },[])
  useLayoutEffect(()=>{
    const frame=requestAnimationFrame(()=>chart.current?.setOption(options(getComputedStyle(host.current!)),true))
    return ()=>cancelAnimationFrame(frame)
  },[options])
  return host
}

// One Tab stop per graphic. A stable key also survives a reordered data set.
function useReading(items:readonly Item[],onPin?:()=>void,live?:boolean){
  const [selected,select]=useState<string|null>(null)
  const [pinned,pin]=useState(false)
  const index=items.findIndex(x=>x.id===selected)
  const fixed=pinned&&index>=0
  useLayoutEffect(()=>{if(live){pin(false);select(null)}},[live])
  useLayoutEffect(()=>{if(index<0&&selected!==null){pin(false);select(null)}},[index,selected])
  const at=Math.max(0,index)
  function move(i:number){if(!fixed)select(items[i]?.id??null)}
  function release(){pin(false);select(null)}
  function toggle(i:number){
    if(fixed&&i===index){release();return}
    if(!items[i])return
    pin(true);select(items[i].id);onPin?.()
  }
  function key(e:KeyboardEvent){
    if(e.key==='Enter'||e.key===' ')toggle(at)
    else if(e.key==='Escape'&&index>=0)release()
    else{
      const last=items.length-1
      const keys:Record<string,number>={ArrowLeft:at-1,ArrowRight:at+1,ArrowDown:at+1,ArrowUp:at-1,Home:0,End:last}
      if(!Object.hasOwn(keys,e.key))return
      select(items[Math.min(last,Math.max(0,keys[e.key]))]?.id??null)
    }
    e.preventDefault();e.stopPropagation()
  }
  return {at,index,fixed,toggle,move,props:{
    role:'slider',tabIndex:0,'aria-valuemin':0,'aria-valuemax':items.length-1,'aria-valuenow':at,
    onKeyDown:key,onPointerLeave:()=>move(-1),onBlur:()=>move(-1)
  }}
}

const paintSeries=(css:CSSStyleDeclaration)=>['--accent','--sc-alt','--negative'].map(k=>css.getPropertyValue(k).trim())

type BarProps=Base&{items:readonly BarItem[];series:readonly [string,string]}
export function BarChart(props:BarProps){
  const {t}=useSerein()
  if(!props.items.length)return <section className="sc-trend-card"><h3>{props.title}</h3>
    <span role="status">{t('暂无数据','No data')}</span></section>
  return <BarSeries {...props}/>
}
function BarSeries({title,items,series,onPin,live}:BarProps){
  const {t,locale,dark}=useSerein()
  const [vertical,orient]=useState(false),[stacked,stack]=useState(true)
  const r=useReading(items,onPin,live)
  const fmt=(n:number)=>n.toLocaleString(locale)
  const total=(i:BarItem)=>i.values[0]+i.values[1]
  const sum=(j:number)=>items.reduce((v,s)=>v+s.values[j],0)
  const selected=items[r.index]
  const maximum=Math.max(1,...items.map(s=>stacked?total(s):Math.max(...s.values)))
  // The axes and the hit areas use the same category bands.
  const ref=useCanvas(css=>{
    const [primary,second]=paintSeries(css)
    const cat={type:'category',data:items.map(x=>x.id),inverse:!vertical,show:false}
    const val={type:'value',min:0,max:maximum,show:false}
    return {animation:false,grid:{left:0,top:0,right:0,bottom:0,outerBoundsMode:'none'},
      xAxis:vertical?cat:val,yAxis:vertical?val:cat,
      series:[primary,second].map((color,n)=>({
        type:'bar',silent:true,barWidth:stacked?'40%':'22%',barMaxWidth:vertical?(stacked?38:20):(stacked?17:9),
        barGap:'28%',stack:stacked?'all':undefined,clip:false,emphasis:{disabled:true},
        data:items.map((item,i)=>{
          const start=!stacked||n===0||item.values[0]===0?5:0
          const end=!stacked||n===1||item.values[1]===0?5:0
          const fill=new graphic.LinearGradient(0,vertical?1:0,vertical?0:1,0,[
            {offset:0,color:paint.modifyAlpha(color,dark ? .78 : .81)??color},{offset:1,color}
          ])
          return {value:item.values[n],itemStyle:{color:fill,opacity:r.index<0||r.index===i?1:.42,
            borderRadius:vertical?[end,end,start,start]:[start,end,end,start]}}
        })
      }))}
  })
  const hit=(e:PointerEvent|React.MouseEvent)=>{
    const rect=e.currentTarget.getBoundingClientRect()
    const ratio=vertical?(e.clientX-rect.left)/rect.width:(e.clientY-rect.top)/rect.height
    return Math.min(items.length-1,Math.max(0,Math.floor(ratio*items.length)))
  }
  const at=items[r.at]
  const text=at?[at.label,...series.map((label,j)=>label+' '+fmt(at.values[j])),t('合计','Total')+' '+fmt(total(at))].join(' · '):''
  return <section className="sc-comparison sc-trend-card">
    <div className="sc-heading">
      <h3>{title}</h3>
      <div className="sc-tools">
        <div className="sc-presets">
          <button type="button" aria-pressed={!vertical} onClick={()=>orient(false)}>{t('横条','Bars')}</button>
          <button type="button" aria-pressed={vertical} onClick={()=>orient(true)}>{t('竖柱','Columns')}</button>
        </div>
        <button type="button" className="sc-stack" aria-pressed={stacked} onClick={()=>stack(!stacked)}><Layers size={14}/>{t('堆叠','Stack')}</button>
      </div>
    </div>
    <div className={'sc-bars'+(vertical?' sc-vertical':'')} {...r.props} aria-label={title} aria-valuetext={text}
      onPointerMove={e=>r.move(hit(e))} onClick={e=>{e.currentTarget.focus({preventScroll:true});r.toggle(e.detail?hit(e):r.at)}}>
      <div className="sc-bar-canvas" ref={ref} aria-hidden/>
      {items.map((s,i)=><div className="sc-bar-row" aria-hidden key={s.id} data-active={i===r.index}>
        <span>{s.label}</span>
        <b style={vertical?{bottom:'calc(24px + (100% - 46px) * '+(stacked?total(s):Math.max(...s.values))/maximum+')'}:undefined}>
          {fmt(total(s))}
        </b>
      </div>)}
    </div>
    <div className="sc-readout">
      {series.map((label,i)=><span key={i}><i/>{label} <b>{fmt(selected?selected.values[i]:sum(i))}</b></span>)}
      <span>{r.fixed&&<Pin size={12}/>}{selected?.label??t('全部服务','All services')}</span>
    </div>
  </section>
}

export function DonutChart({title,items,onPin,center,live}:Base&{items:readonly [Slice,Slice,Slice];center?:string}){
  const {t,locale}=useSerein(),id=useId()
  const r=useReading(items,onPin,live)
  const total=items.reduce((n,x)=>n+x.value,0)
  const fmt=(v:number)=>v.toLocaleString(locale)
  const share=(v:number)=>total?(100*v/total).toFixed(1)+'%':'—'
  const ref=useCanvas(css=>{
    const colors=paintSeries(css)
    return {animation:false,series:[{type:'pie',radius:['71%','94%'],silent:true,stillShowZeroSum:false,
      label:{show:false},labelLine:{show:false},emphasis:{disabled:true},avoidLabelOverlap:false,
      padAngle:total&&items.every(s=>s.value>total*.02)?3:0,
      data:items.map((s,i)=>({value:s.value,name:s.label,itemStyle:{
        color:colors[i],borderRadius:total&&s.value>total*.02?5:0,opacity:r.index<0||r.index===i?1:.32
      }}))}]}
  })
  const arc=useRef<HTMLDivElement>(null)
  const active=items[r.at]
  function hit(e:PointerEvent|React.MouseEvent){
    const row=(e.target as Element).closest('[data-slice]')
    if(row)return Number(row.getAttribute('data-slice'))
    const rect=arc.current!.getBoundingClientRect()
    const x=e.clientX-rect.left-rect.width/2,y=e.clientY-rect.top-rect.height/2
    const radius=Math.hypot(x,y)/rect.width
    if(!total||radius<.355||radius>.47)return -1
    const value=(Math.atan2(x,-y)/(Math.PI*2)+1)%1*total
    let end=0
    return items.findIndex(s=>(end+=s.value)>value)
  }
  return <section className="sc-donut sc-trend-card">
    <div className="sc-heading"><h3>{title}</h3>{r.fixed&&<Pin size={14}/>}</div>
    <div {...r.props} aria-label={title} className="sc-breakdown" aria-describedby={id}
      aria-valuetext={active.label+' '+fmt(active.value)+' · '+share(active.value)}
      onPointerMove={e=>r.move(hit(e))} onClick={e=>{e.currentTarget.focus({preventScroll:true});r.toggle(e.detail?hit(e):r.at)}}>
      <div className="sc-arc" data-empty={!total} ref={arc} aria-hidden>
        <div className="sc-donut-canvas" ref={ref} style={{opacity:total?1:0}}/>
        <div className="sc-hole"><strong>{share(active.value)}</strong><span>{r.index<0&&center?center:active.label}</span></div>
      </div>
      <div className="sc-slices" id={id}>
        {items.map((s,i)=><div data-slice={i} data-active={r.index===i} key={s.id}>
          <i/>{s.label}<b>{fmt(s.value)}</b>
        </div>)}
      </div>
    </div>
    <div className="sc-readout"><span>{t('合计','Total')}</span><b>{fmt(total)}</b></div>
  </section>
}
