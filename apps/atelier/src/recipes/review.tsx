import {type ComponentProps,useEffect,useId,useRef,useState} from 'react'
import {ActivityLog,SplitLayout} from '@serein/layouts'
import {Button,StatusPanel,Tab,TabList,TextArea,useSerein} from '@serein/ui'

const documents=['guide','poster','archive','icons'] as const
type Doc=typeof documents[number]
type Notes=Partial<Record<Doc,string>>

// The timer stands in for a bounded stream from the host application.
type Reading=NonNullable<ComponentProps<typeof ActivityLog>['reading']>
function Journal({name,visible,reading,start}:{name:string;visible:boolean;reading:Reading;start:number}){
  const {t}=useSerein()
  const [now,tick]=useState(Date.now)
  const last=30+Math.max(0,Math.floor((now-start)/2000))
  useEffect(()=>{
    if(!visible)return
    tick(Date.now())
    const id=setInterval(()=>tick(Date.now()),2000)
    return ()=>clearInterval(id)
  },[visible])
  const messages=[t('检查文件','Checking files'),t('同步完成','Synced'),t('等待重试','Waiting to retry'),t('校验通过','Verified')]
  const entries=Array.from({length:Math.min(last,200)},(_,i)=>{
    const id=Math.max(1,last-199)+i
    const level=id%13===0?'error' as const:id%7===0?'warn' as const:'info' as const
    return {id,time:new Date((36000+id*2)*1000).toISOString().slice(11,19),level,
      message:name+' · '+(level==='error'?t('写入失败','Write failed'):messages[level==='warn'?2:id%3===2?3:id%3])}
  })
  return <ActivityLog entries={entries} visible={visible} reading={reading}/>
}

export function useReview(){
  const [start]=useState(Date.now)
  const [readings]=useState<Record<Doc,Reading>>(()=>({guide:{},poster:{},archive:{},icons:{}}))
  const [ids,list]=useState<Doc[]>([...documents])
  const [current,pick]=useState<Doc>('guide')
  const [notes,save]=useState<Notes>({})
  const [drafts,edit]=useState<Notes>({})
  const [removed,remember]=useState<{id:Doc,index:number}[]>([])
  const [tab,change]=useState('detail')
  const [expanded,expand]=useState<Doc|null>(null)
  const [folded,fold]=useState(false)
  const [side,resize]=useState(284)
  return {ids,list,current,pick,notes,save,drafts,edit,removed,remember,tab,change,
    expanded,expand,folded,fold,side,resize,readings,start}
}

export default function Review(){
  const model=useReview()
  return <ReviewPanel model={model}/>
}

export function ReviewPanel({model}:{model:ReturnType<typeof useReview>}){
  const {t}=useSerein()
  const group=useId()
  const {ids,list,current,pick,notes,save,drafts,edit,removed,remember,tab,change,
    expanded,expand,folded,fold,side,resize,readings,start}=model
  const editor=useRef<HTMLDivElement>(null)
  const origin=useRef<HTMLDivElement>(null)
  const labels={guide:t('湖畔手册','Lake guide'),poster:t('展览海报','Exhibition poster'),archive:t('季度归档','Quarterly archive'),icons:t('品牌图标','Brand icons')}
  const tabs=[['detail',t('详情','Details')],['files',t('附件','Files')],['activity',t('操作日志','Activity')]]
  const draft=drafts[current]
  function finish(commit:boolean){
    if(commit)save({...notes,[current]:draft})
    edit({...drafts,[current]:undefined})
    requestAnimationFrame(()=>origin.current?.querySelector('button')?.focus())
  }
  function remove(){
    const index=ids.indexOf(current)
    const next=ids.filter(id=>id!==current)
    remember([...removed,{id:current,index}])
    list(next)
    pick(next[index]??next.at(-1)??current)
    requestAnimationFrame(()=>document.getElementById(group+'-undo')?.querySelector('button')?.focus())
  }
  function undo(){
    const {id,index}=removed.at(-1)!
    list(ids.toSpliced(index,0,id))
    remember(removed.slice(0,-1))
    pick(id)
    requestAnimationFrame(()=>document.getElementById(group+'-tab-'+tab)?.focus())
  }
  return <div className="sr-inspect">
    <div className="sr-inspect-actions">
      <Button variant="secondary" label={folded?t('展开列表','Show list'):t('收起列表','Hide list')} onClick={()=>fold(!folded)}/>
      {removed.length>0&&<span id={group+'-undo'}><Button label={t('撤销移除','Undo removal')} onClick={undo}/></span>}
    </div>
    <SplitLayout label={t('文稿','Documents')} detailLabel={t('记录详情','Record details')}
      resizable collapsed={folded} side={284} onResize={resize} preferred={side}
      list={<div>{ids.map(id=><div key={id}>
        <div className="sr-review-row">
        <Button label={labels[id]+(drafts[id]!==undefined?t(' · 草稿',' · Draft'):'')}
        aria-pressed={id===current} variant={id===current?'secondary':'ghost'} onClick={()=>pick(id)}/>
        <button type="button" aria-expanded={expanded===id} aria-label={labels[id]+t('摘要',' summary')}
          onClick={()=>expand(expanded===id?null:id)}><svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="m6 4 4 4-4 4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/></svg></button>
        </div>
        {expanded===id&&<p className="sr-review-note">{drafts[id]||notes[id]||t('暂无备注','No notes yet')}</p>}
      </div>)}</div>}>
      {!ids.length?<StatusPanel status="empty" title={t('暂无记录','No records')} detail={t('可撤销上一次移除','Undo to restore a record')}/>:<>
        <TabList role="tablist" aria-label={t('文稿信息','Document info')} value={tab} onChange={change} overflow="visible">
          {tabs.map(([id,label])=><Tab key={id} value={id} id={group+'-tab-'+id} panelId={group+'-'+id} label={label}/>)}
        </TabList>
        {tabs.map(([id])=><div key={id} id={group+'-'+id} role="tabpanel" aria-labelledby={group+'-tab-'+id} hidden={tab!==id}>
          {id==='activity'?<Journal key={current} start={start} reading={readings[current]} name={labels[current]} visible={tab===id}/>:id==='files'?
            <StatusPanel status="empty" title={t('暂无附件','No attachments')} detail={labels[current]}/>:<>
            <h3>{labels[current]}</h3>
            <details key={current}><summary>{t('记录信息','Record info')}</summary>{'ID · '+current}</details>
            {draft===undefined?<><p>{notes[current]||t('暂无备注','No notes yet')}</p>
              <div className="sr-inspect-actions" ref={origin}>
                <Button label={t('编辑备注','Edit note')} variant="primary" onClick={()=>{
                  edit({...drafts,[current]:notes[current]??''})
                  requestAnimationFrame(()=>editor.current?.querySelector('textarea')?.focus())
                }}/>
                <Button label={t('移除','Remove')} variant="ghost" onClick={remove}/>
              </div></>:<div ref={editor} onKeyDown={e=>{if(e.key==='Escape'&&!e.nativeEvent.isComposing)finish(false)}}>
              <TextArea key={current} rows={3} label={t('备注','Note')} value={draft} onChange={value=>edit({...drafts,[current]:value})}/>
              <div className="sr-inspect-actions" style={{marginTop:12}}>
                <Button label={t('保存','Save')} variant="primary" onClick={()=>finish(true)}/>
                <Button label={t('取消','Cancel')} onClick={()=>finish(false)}/>
              </div>
            </div>}
          </>}
        </div>)}
      </>}
    </SplitLayout>
  </div>
}
