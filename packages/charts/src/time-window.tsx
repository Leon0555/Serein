import {useState} from 'react'
import {CalendarDays, Pause, Play} from 'lucide-react'
import {Button, Modal, TimePicker, useSerein, type TimeValue} from '@serein/ui'

/** Absolute minute keys in the displayed time zone. A preset includes the last bucket. */
export type TimeWindow = {minutes:15|30|60; end?:number; start?:number}
export function bounds(view:TimeWindow,now:number):[number,number]{
  const end=view.end??now
  return [view.start??end-view.minutes+1,end]
}
export function clock(minute:number){
  const t=((minute%1440)+1440)%1440
  return String(Math.floor(t/60)).padStart(2,'0')+':'+String(t%60).padStart(2,'0')
}
function parse(time:string){
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(time)?Number(time.slice(0,2))*60+Number(time.slice(3)):-1
}
export function selectTime(view:TimeWindow,start:string,end:string,now:number):TimeWindow|'invalid'|'order'|'future'{
  const a=parse(start),b=parse(end)
  if(a<0||b<0)return 'invalid'
  if(a>b)return 'order'
  let day=now-now%1440
  if(day+b>now&&day>=1440)day-=1440
  if(day+b>now)return 'future'
  return {minutes:view.minutes,start:day+a,end:day+b}
}

export function TimeRangePicker({value,now,zone,onChange,disabled=false}:{
  value:TimeWindow; now:number; zone:string; onChange:(value:TimeWindow)=>void; disabled?:boolean
}){
  const {t}=useSerein()
  const [open,show]=useState(false),[start,first]=useState<TimeValue>({draft:''}),[end,last]=useState<TimeValue>({draft:''})
  const [message,error]=useState('')
  const live=value.end==null
  const custom=value.start!=null
  function edit(){
    const [lo,hi]=bounds(value,now)
    first({draft:clock(lo)})
    last({draft:clock(hi)})
    error('');show(true)
  }
  function save(){
    const next=selectTime(value,start.draft,end.draft,now)
    if(typeof next==='string'){
      error(next==='invalid'?t('请输入有效的 24 小时时间','Use a 24-hour time'):next==='order'?
        t('结束时间不能早于开始时间','End must not precede start'):t('结束时间不能晚于最新采样','End exceeds the latest sample'))
      return
    }
    onChange(next);show(false)
  }
  return <div className="sc-ranges">
    <div className="sc-presets" role="group" aria-label={t('时间范围','Time range')}>
      {([15,30,60] as const).map((minutes,i)=>
        <button key={minutes} type="button" disabled={disabled} aria-pressed={!custom&&value.minutes===minutes}
          onClick={()=>onChange({minutes,end:value.end})}>{[t('15 分钟','15 min'),t('30 分钟','30 min'),t('1 小时','1 hr')][i]}</button>)}
      <button type="button" disabled={disabled} aria-pressed={custom} aria-label={t('自定义时间','Custom range')}
        onClick={edit}><CalendarDays size={14}/>{t('自定义','Custom')}</button>
    </div>
    <Button label={live?t('暂停','Pause'):t('恢复实时','Go live')} variant={live?'secondary':'primary'}
      isDisabled={disabled} icon={live?<Pause/>:<Play/>}
      onClick={()=>onChange(live?{...value,end:now}:{minutes:value.minutes})}/>
    {open&&<Modal title={t('自定义时间','Custom range')+' · '+zone} width={422} close={()=>show(false)}>
      <div className="sc-range-form">
        <div className="sc-range-times">
          <TimePicker label={t('开始时间','Start time')} value={start} onChange={v=>{first(v);error('')}}/>
          <TimePicker label={t('结束时间','End time')} value={end} onChange={v=>{last(v);error('')}}/>
        </div>
        {message?<span role="alert">{message}</span>:<span>{t('按分钟查看历史，包含起止时刻。','Includes both the first and last minutes.')}</span>}
        <div className="sc-range-actions">
          <Button variant="ghost" label={t('取消','Cancel')} onClick={()=>show(false)}/>
          <Button variant="primary" label={t('应用','Apply')} onClick={save}/>
        </div>
      </div>
    </Modal>}
  </div>
}
