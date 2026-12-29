import {useId, useLayoutEffect, useMemo, useRef, useState} from 'react'
import {ArrowDownRight, ArrowUpRight, ChartLine, PinOff, Table2} from 'lucide-react'
import {Segments, useSerein} from '@serein/ui'
import {TrendPlot} from './plot'

type Reading = number | null
export type TrendSeries = {id:string; label:string; values:readonly Reading[]}
export type TrendSummary = {
  labels:readonly [string,string,string]
  /** Goal for the sum of the two series, independent of legend visibility. */
  goal:number
  comparison:string
}
export type TrendProps = {
  title:string
  /** Unique, evenly spaced bucket keys in chronological order. */
  times:readonly string[]
  series:readonly [TrendSeries, TrendSeries]
  unit:string
  precision?:number
  summary?:TrendSummary
  live?:boolean
  onPin?:()=>void
}
function useNumber(precision:number){
  const {locale,t}=useSerein()
  const format=useMemo(()=>new Intl.NumberFormat(locale,{minimumFractionDigits:precision, maximumFractionDigits:precision}),[precision,locale])
  return (v:Reading)=>v===null?t('缺测','Missing'):format.format(v)
}

export function Sparkline({values,area=false}:{values:readonly Reading[];area?:boolean}){
  const wash=useId()
  let min=Infinity,max=-Infinity
  for(const n of values)if(n!==null){min=Math.min(min,n);max=Math.max(max,n)}
  const parts:number[][][]=[]
  values.forEach((v,i)=>{
    if(v===null)return
    if(i===0||values[i-1]===null)parts.push([])
    parts.at(-1)!.push([values.length===1?50:2+96*i/(values.length-1),max===min?16:29-26*(v-min)/(max-min)])
  })
  return <svg aria-hidden="true" className="sc-mini" viewBox="0 0 100 34">
    {area&&<defs><linearGradient id={wash} x1="0" x2="0" y1="0" y2="1">
      <stop stopColor="currentColor" stopOpacity=".2"/><stop offset="1" stopColor="currentColor" stopOpacity="0"/>
    </linearGradient></defs>}
    {parts.map((p,i)=>p.length===1?<circle key={i} cx={p[0][0]} cy={p[0][1]} r="2" fill="currentColor"/>:
      <g key={i}>{area&&<polygon points={[[p[0][0],33],...p,[p.at(-1)![0],33]].join(' ')} fill={'url(#'+wash+')'}/>}
      <polyline points={p.join(' ')} stroke="currentColor" strokeLinejoin="round" strokeLinecap="round" fill="none" strokeWidth="1.7"/></g>)}
  </svg>
}
export function ProgressRing({value,label}:{value:number;label:string}){
  const pct=Math.min(100,Math.max(0,value))
  return <svg className="sc-ring" viewBox="0 0 56 56" role="progressbar" aria-label={label} aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
    <g fill="none" strokeWidth="5.5" stroke="currentColor">
      <circle cx="28" cy="28" r="23" opacity=".16"/>
      {pct>0&&<circle cx="28" cy="28" r="23" pathLength="100" strokeDasharray={pct+' 100'} strokeLinecap="round" transform="rotate(-90 28 28)"/>}
      <path d="M21 35 35 21M22 21H35V34" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
    </g>
  </svg>
}
type MetricProps={
  label:string;value:Reading;unit:string;precision?:number;previous?:Reading;better?:'higher'|'lower'|'neutral'
  values?:readonly Reading[];area?:boolean;progress?:boolean;caption:string;time?:string;secondary?:boolean
}
function Measure({label,value,unit,precision=0,previous,better='neutral',values,area,progress,caption,time,secondary}:MetricProps){
  const {t}=useSerein(),number=useNumber(precision),percent=useNumber(1)
  const change=previous==null||previous===0||value===null?null:(value-previous)/Math.abs(previous)*100
  const tone=change===null||change===0||better==='neutral'?'nav-ink':(change>0)===(better==='higher')?'positive':'negative'
  const noComparison=value===null?t('暂无采样','No reading'):previous===null?t('上期缺测','Previous missing'):t('上期为 0','Previous value 0')
  const Arrow=change!==null&&change>0?ArrowUpRight:ArrowDownRight
  return <span className={'sc-measure'+(secondary?' sc-second':'')}>
    <span className="sc-label">{values&&<i/>}{label}{time&&<time>{time}</time>}</span>
    <strong className={value===null?'sc-na':''}>
      {progress&&value===null?'—':number(value)}{value!==null&&<small>{unit}</small>}
    </strong>
    <span className="sc-caption">{previous!==undefined&&change===null?noComparison:<>{change!==null&&<b style={{color:'var(--'+tone+')'}}>
      {change===0?t('持平','Flat'):<><Arrow size={14} aria-hidden/><span className="sc-sr">{change>0?'+':'−'}</span>{percent(Math.abs(change))}%</>}
    </b>}{caption}</>}</span>
    {progress?value!==null&&<ProgressRing label={label} value={value}/>:values&&<Sparkline values={values} area={area}/>}
  </span>
}
export function MetricCard(props:MetricProps){
  return <article className="sc-card" aria-label={props.label}><Measure {...props}/></article>
}

type LegendProps=Pick<TrendProps,'series'|'times'|'unit'|'summary'> & {
  precision:number; index:number; hidden:string|null; toggle:(id:string|null)=>void
}
function Legend({summary,times,series,unit,precision,index,hidden,toggle}:LegendProps){
  const {t}=useSerein(),format=useNumber(precision),groupId=useId()
  const left=series[0].values[index],right=series[1].values[index]
  const total=left===null||right===null?null:left+right
  const percent=summary&&summary.goal>0&&total!==null?total/summary.goal*100:null
  return <div className={summary?'sc-metrics':'sc-legend'}>
    {series.map(({id,values,label},i)=>{
      const on=hidden!==id, only=hidden===series[1-i].id
      const description=groupId+'-'+i
      return <button type="button" key={id} aria-label={label} aria-pressed={on} aria-disabled={only}
        aria-describedby={description}
        title={only?t('至少显示一条曲线','Keep at least one series visible'):(on?t('隐藏','Hide '):t('显示','Show '))+label}
        onClick={()=>{if(!only)toggle(on?id:null)}}>
        <span className="sc-sr" id={description}>{times[index]} {format(values[index])} {values[index]!==null&&unit}</span>
        {summary?<Measure label={summary.labels[i]} value={values[index]} previous={values[index-1]}
          unit={unit} precision={precision} values={values} area secondary={i===1} caption={index?summary.comparison:t('首个采样','First reading')}/>:
          <><i className={i?'sc-second':''}/>{label}<b>{on?format(values[index]):'—'}</b></>}
      </button>
    })}
    {summary&&<div className="sc-goal">
      <Measure label={summary.labels[2]} value={percent} precision={1} unit="%" progress
        caption={total===null?t('采样不完整','Incomplete data'):format(total)+' / '+format(summary.goal)+' '+unit}/>
    </div>}
  </div>
}

// The chart paints only. Cursor, summary, legend and table share the same bucket keys.
export function TrendChart({title,times,series,unit,precision=0,summary,live,onPin}:TrendProps){
  const {t}=useSerein(),number=useNumber(precision)
  const [hidden,hide]=useState<string|null>(null)
  const [selected,select]=useState<string|null>(null)
  const [pinned,pin]=useState(false)
  const [table,showTable]=useState(false)
  const [mode,setMode]=useState<'area'|'line'>('area')
  const area=useRef<HTMLDivElement>(null),rows=useRef<HTMLDivElement>(null),frame=useRef<HTMLDivElement>(null)
  const returnFocus=useRef(false),hint=useId()
  const last=times.length-1,found=selected===null?-1:times.indexOf(selected),at=found<0?last:found
  const active=pinned&&found>=0
  const visible=series.filter(s=>s.id!==hidden)
  const release=()=>{pin(false);select(null)}
  useLayoutEffect(()=>{if(live)release()},[live])
  useLayoutEffect(()=>{if(found<0&&selected!==null)release()},[found,selected])
  const focusPlot=()=>{frame.current?.focus({preventScroll:true})}
  const switchView=()=>{returnFocus.current=true;showTable(!table)}
  useLayoutEffect(()=>{
    if(!returnFocus.current)return
    returnFocus.current=false
    if(!table){focusPlot();return}
    rows.current?.focus({preventScroll:true})
    const row=rows.current?.querySelector<HTMLElement>('[aria-current]')
    if(row&&rows.current)rows.current.scrollTop=row.offsetTop-rows.current.clientHeight/2
  },[table])
  if(last<0||series.some(s=>s.values.length!==times.length))return <section className="sc-trend">{t('暂无数据','No data')}</section>
  const label=times[at]+' · '+visible.map(s=>s.label+' '+number(s.values[at])+(s.values[at]===null?'':' '+unit)).join(' · ')
  const locate=(x:number)=>{
    const rect=area.current!.getBoundingClientRect()
    return Math.max(0,Math.min(last,Math.round((x-rect.left)/Math.max(1,rect.width)*last)))
  }
  const choose=(next:number)=>select(times[Math.max(0,Math.min(last,next))])
  return <section className="sc-trend" aria-label={title} onKeyDown={e=>{
    if(e.key!=='Escape'||(!table&&found<0))return
    e.preventDefault();e.stopPropagation()
    if(table)switchView()
    else release()
  }}>
    <div className="sc-top">
      <h3>{title}<small>{times[0]}{last>0&&' – '+times[last]}</small></h3>
      <div className="sc-tools">
        {!table&&<div className="sc-modes"><Segments label={t('图形','Chart type')} value={mode}
          values={{area:t('面积','Area'),line:t('折线','Line')}} onChange={setMode}/></div>}
        <button type="button" className="sc-view" onClick={switchView}>{table?<ChartLine size={15}/>:<Table2 size={15}/>}
          {table?t('趋势图','Chart'):t('数据表','Data table')}</button>
      </div>
    </div>
    <Legend {...{series,unit,times,precision,summary,hidden}} index={summary&&!active?last:at} toggle={hide}/>
    {table?<div className="sc-table" ref={rows} tabIndex={0}>
      <table aria-label={title}><thead><tr><th>{t('时间','Time')}</th>{visible.map(s=><th key={s.id}>{s.label} ({unit})</th>)}</tr></thead>
      <tbody>{times.map((x,i)=><tr key={x} aria-current={at===i?true:undefined}>
        <th scope="row">{x}</th>{visible.map(s=><td key={s.id}>{number(s.values[i])}</td>)}
      </tr>)}</tbody></table>
    </div>:<div className="sc-frame" ref={frame} data-fixed={active} tabIndex={0} role="slider" aria-label={title} aria-describedby={hint}
      aria-valuemin={0} aria-valuemax={last} aria-valuenow={at} aria-valuetext={label}
      onPointerMove={e=>{if(!active&&e.pointerType!=='touch')choose(locate(e.clientX))}}
      onPointerLeave={()=>{if(!active)select(null)}}
      onBlur={()=>{if(!active)select(null)}}
      onClick={e=>{
        focusPlot()
        const index=e.detail?locate(e.clientX):at
        if(active&&index===at)release()
        else{choose(index);pin(true);onPin?.()}
      }}
      onKeyDown={e=>{
        const targets:Record<string,number>={ArrowLeft:at-1,ArrowRight:at+1,ArrowDown:at-1,ArrowUp:at+1,Home:0,End:last}
        if(Object.hasOwn(targets,e.key))choose(targets[e.key])
        else if(e.key==='Enter'||e.key===' '){if(active)release();else{choose(at);pin(true);onPin?.()}}
        else return
        e.preventDefault()
      }}>
      <TrendPlot {...{series,times,hidden,number,precision}} ref={area} current={found} filled={mode==='area'}/>
    </div>}
    <div id={hint} className="sc-help">
      <span>{active?t('已固定','Pinned'):t('最新','Latest')} <time>{times[active?at:last]}</time></span>
      {active&&!table?<button type="button" onClick={()=>{release();focusPlot()}}>
        <PinOff size={14}/>{t('取消固定','Unpin')}<kbd>Esc</kbd></button>:
       <span>{table?t('按 Esc 返回趋势图','Esc to return to chart'):t('左右键读数 · 单击或按 Enter 固定','Arrow keys to inspect · Click or Enter to pin')}</span>}
    </div>
  </section>
}

export {BarChart, DonutChart, type BarItem, type Slice} from './comparison'
export {TimeRangePicker, bounds, clock, selectTime, type TimeWindow} from './time-window'
