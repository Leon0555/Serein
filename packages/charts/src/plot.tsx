import {useId, useLayoutEffect, useMemo, useRef, useState, type RefObject} from 'react'
import {useSerein} from '@serein/ui'
import {color as paintColor, graphic, init, use} from 'echarts/core'
import {LineChart} from 'echarts/charts'
import {GridComponent} from 'echarts/components'
import {SVGRenderer} from 'echarts/renderers'
import type {TrendProps} from './index'

use([LineChart, GridComponent, SVGRenderer])

type PlotProps=Pick<TrendProps,'times'|'series'> & {
  ref:RefObject<HTMLDivElement|null>
  current:number
  hidden:string|null
  filled:boolean
  precision:number
  number:(v:number|null)=>string
}
const smoothing=.34
const clamp=(value:number,min:number,max:number)=>Math.max(min,Math.min(max,value))

// Identical domains on both hosts. Visibility never changes the vertical scale.
function scale(series:PlotProps['series'],precision:number){
  let peak=0
  for(const item of series)for(const n of item.values)if(n!==null)peak=Math.max(peak,n)
  const step=Math.max(10**-precision,10**Math.floor(Math.log10((peak||1)/3)))
  return Math.max(1,Math.ceil(peak/3/step))*step*3
}
function labels(ys:number[],height:number){
  const centers=ys.map(y=>clamp(y,13,height-13))
  if(centers.length===2&&Math.abs(centers[0]-centers[1])<30){
    const middle=clamp((centers[0]+centers[1])/2,28,height-28)
    const d=ys[0]<=ys[1]?15:-15
    return [middle-d,middle+d]
  }
  return centers
}

// Trace just the selected bucket and its neighbours. Match the x-monotone
// tangents at the ends of each actual run, including an internal gap.
function highlight(values:readonly (number|null)[],at:number,dx:number,y:(v:number)=>number){
  if(values[at]==null)return ''
  const left=at-(values[at-1]!=null?1:0)
  const right=at+(values[at+1]!=null?1:0)
  if(left===right)return ''
  let path='M '+(left-at)*dx+' '+y(values[left]!)
  for(let i=left;i<right;i++){
    const x1=(i-at)*dx, x2=x1+dx
    const y1=y(values[i]!),y2=y(values[i+1]!)
    const c1=x1+(values[i-1]!=null?smoothing*dx:0)
    const c2=x2-(values[i+2]!=null?smoothing*dx:0)
    path+=' C '+[c1,y1,c2,y2,x2,y2].join(' ')
  }
  return path
}

export function TrendPlot({series,times,ref,current,hidden,filled,number,precision}:PlotProps){
  const {design,dark,reduce}=useSerein()
  const host=useRef<HTMLDivElement>(null)
  const engine=useRef<ReturnType<typeof init>|null>(null)
  const [size,measure]=useState({w:0,h:0})
  const id=useId()
  const max=useMemo(()=>scale(series,precision),[series,precision])
  useLayoutEffect(()=>{
    const el=host.current!
    const chart=init(el,undefined,{renderer:'svg'})
    engine.current=chart
    const resize=()=>{
      const w=el.clientWidth,h=el.clientHeight
      if(!w||!h)return
      if(chart.getWidth()!==w||chart.getHeight()!==h)chart.resize({animation:{duration:0}})
      measure(old=>old.w===w&&old.h===h?old:{w,h})
    }
    const watch=new ResizeObserver(resize)
    watch.observe(el)
    resize()
    return ()=>{watch.disconnect();chart.dispose();engine.current=null}
  },[])
  useLayoutEffect(()=>{
    const el=host.current!,chart=engine.current!
    // The provider commits the CSS palette in its parent layout effect.
    const paint=requestAnimationFrame(()=>{
      const css=getComputedStyle(el)
      chart.setOption({
        animation:false,
        grid:{left:0,right:0,top:0,bottom:0,outerBoundsMode:'none'},
        xAxis:{type:'category',boundaryGap:false,data:[...times],show:false},
        yAxis:{type:'value',min:0,max,show:false},
        series:series.map((s,i)=>{
          const color=css.getPropertyValue(i?'--sc-alt':'--sc-main').trim()
          const wash=(alpha:number)=>paintColor.modifyAlpha(color,alpha) ?? color
          return {id:s.id,type:'line',silent:true,data:s.id===hidden?[]:[...s.values],
            animation:false,clip:false,connectNulls:false,smooth:smoothing,smoothMonotone:'x',
            showSymbol:true,showAllSymbol:true,symbol:i?'rect':'circle',
            symbolSize:(_:unknown,{dataIndex:j}:{dataIndex:number})=>s.values[j-1]==null&&s.values[j+1]==null?6:0,
            itemStyle:{color},emphasis:{disabled:true},
            lineStyle:{color,width:i?2.1:2.45,type:i?[6,5]:'solid',cap:'round',join:'round'},
            areaStyle:filled?{opacity:1,origin:0,color:new graphic.LinearGradient(0,0,0,1,[
              {offset:0,color:wash(i ? .145 : .195)},{offset:1,color:wash(0)}
            ])}:undefined}
        })
      },true)
    })
    return ()=>cancelAnimationFrame(paint)
  },[series,times,hidden,max,filled,design,dark])

  const {w,h}=size
  const last=times.length-1, dx=last?w/last:0
  const x=(i:number)=>last?dx*i:w/2
  const y=(v:number)=>h*(1-v/max)
  const step=Math.max(1,Math.ceil(times.length*109/Math.max(1,w)))
  const reading=current>=0
  const at=reading?current:last
  const pos=x(at)
  const shown=series.flatMap((s,i)=>s.id===hidden?[]:[{s,i,v:s.values[at]}])
  const centers=labels(shown.map(({v})=>v===null?13:y(v)),h)
  return <div className="sc-area" aria-hidden ref={ref}>
    {[0,1,2,3].map(i=><div key={i} className="sc-grid" style={{bottom:(i*100/3)+'%'}}>
      <span>{number(max*i/3)}</span>
    </div>)}
    <div className="sc-canvas" ref={host}/>
    {times.map((time,i)=> (i===last||(!(i%step)&&(last-i)*dx>=61))&&
      (!reading||Math.abs(x(i)-pos)>53)&&<span className="sc-tick" key={time} style={{left:x(i)}}>{time}</span>)}
    {w>0&&h>0&&<div className="sc-inspection" data-reading={reading} style={{left:pos}}>
      {reading&&<span className="sc-stamp">{times[at]}</span>}
      {shown.map(({s,i,v},j)=>{
        const halo=reading?highlight(s.values,at,dx,y):''
        const gid=id+'-fade-'+i
        return <div className={'sc-anchor'+(i?' sc-second':'')} key={s.id}>
          {halo&&<svg className="sc-highlight" style={{width:w,height:h,left:-pos}}>
            <defs><linearGradient id={gid} gradientUnits="userSpaceOnUse" x1={-dx} x2={dx} y1="0" y2="0">
              <stop stopColor="currentColor" stopOpacity="0"/><stop offset=".5" stopColor="currentColor"/>
              <stop offset="1" stopColor="currentColor" stopOpacity="0"/>
            </linearGradient></defs>
            <path d={halo} transform={'translate('+pos+' 0)'} fill="none" stroke={'url(#'+gid+')'} strokeWidth={9} opacity=".16" strokeLinecap="round"/>
          </svg>}
          {v!==null&&<i className="sc-dot" style={{top:y(v)}}/>}
          {reading&&<span className="sc-badge" data-before={pos>w/2} data-missing={v===null}
            style={{top:centers[j],animationDuration:reduce?'0ms':undefined}}><i/>{number(v)}</span>}
        </div>
      })}
    </div>}
  </div>
}
