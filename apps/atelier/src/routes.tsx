import { useLayoutEffect, useRef, useState } from 'react'
import { CircleCheck, Clock3, FlaskConical, Globe, History, Pause, Play, Plus, Search, Server, Trash2 } from 'lucide-react'
import { Button, IconButton, Modal, Row, StatusPanel, Switch, TextInput, useAutosave, useSerein, type Notice, type Translate } from '@serein/ui'
import { SplitLayout } from '@serein/layouts'

type Route={id:number;name:string;host:string;enabled:boolean}
type EventKind='add'|'examples'|'save'|'failed'|'remove'|'undo'|'start'|'apply'|'stop'|'discard'
type Entry={key:number;at:Date;kind:EventKind;label:string}
const blank:Route={id:0,name:'',host:'',enabled:true}
type Model=ReturnType<typeof useRoutes>
function invalid(d:Route,rows:Route[],t:Translate) {
  const name=d.name.trim()
  const duplicate=rows.some(r=>r.id!==d.id&&r.name.trim().toLowerCase()===name.toLowerCase())
  return {
    name:!name||name.length>48?t('名称需为 1 至 48 个字符','Use 1–48 characters.'):duplicate?t('名称已存在，请换一个名称','Name already in use. Choose another.'):'',
    host:!d.host.trim()||d.host.trim().length>96||/\s/.test(d.host.trim())?t('请输入不含空格的地址','Enter an address without spaces.'):'',
  }
}
const clean=(d:Route)=>({...d,name:d.name.trim(),host:d.host.trim()})
const matches=(r:Route,q:string)=>(r.name+' '+r.host).toLowerCase().includes(q.trim().toLowerCase())

export function useRoutes(notify:Notice,withdraw:(owner:object)=>void){
  const {t}=useSerein()
  const [rows,store]=useState<Route[]>([])
  const [active,select]=useState(0)
  const [filter,search]=useState('')
  const [seen,setSeen]=useState(false)
  const [applied,apply]=useState<Route[]|null>(null)
  const [version,refresh]=useState(0)
  const index=useRef(1)
  const serial=useRef(0)
  const [entries,log]=useState<Entry[]>([])
  function note(kind:EventKind,label=''){
    const entry={key:++serial.current,at:new Date(),kind,label}
    log(list=>[entry,...list.slice(0,49)])
  }
  const lock=useRef<{message:string;shown:boolean}|null>(null)
  const canLeave=()=>{
    if(!lock.current)return true
    lock.current.shown=true
    notify(lock.current.message,undefined,lock.current)
    return false
  }
  function add(items:Route[]){
    const copies=items.map(d=>({...clean(d),id:index.current++}))
    note(copies.length===1?'add':'examples',copies.length===1?copies[0].name:'')
    store(old=>[...copies,...old])
    select(copies[0].id)
    search('')
    setSeen(true)
  }
  function remove(route:Route){
    const pos=rows.indexOf(route)
    const rest=rows.filter(r=>r.id!==route.id)
    note('remove',route.name)
    store(rest)
    select(rest[Math.min(pos,rest.length-1)]?.id??0)
    search('')
    notify(t('已删除「'+route.name+'」','Deleted “'+route.name+'”'),()=>{
      note('undo',route.name)
      store(current=>{
        if(current.some(r=>r.id===route.id))return current
        const next=current.slice()
        next.splice(pos,0,route)
        return next
      })
      if(!lock.current){select(route.id);search('')}
    })
  }
  const current=rows.find(row=>row.id===active)
  return {rows,active,current,select,filter,search,seen,add,remove,lock,canLeave,withdraw,version,entries,note,
    discard:()=>{note('discard',current?.name);refresh(v=>v+1)},
    update:(route:Route)=>{note('save',route.name.trim());store(list=>list.map(r=>r.id===route.id?clean(route):r))},
    running:applied!==null,pending:applied!==null&&JSON.stringify(applied)!==JSON.stringify(rows),
    commit:()=>{note(applied?'apply':'start');apply(rows)},stop:()=>{note('stop');apply(null)}}
}

function AddRoute({model,close}:{model:Model;close:()=>void}){
  const {t}=useSerein()
  const [draft,set]=useState(blank)
  const [attempted,check]=useState(false)
  const errors=invalid(draft,model.rows,t)
  const form=useRef<HTMLDivElement>(null)
  const composing=useRef(false)
  const submit=()=>{
    if(composing.current)return
    if(errors.name||errors.host){
      check(true)
      form.current?.querySelectorAll('input')[errors.name?0:1]?.focus()
      return
    }
    model.add([draft])
    close()
  }
  return <Modal title={t('新增线路','New route')} close={close} dirty={!!(draft.name||draft.host)}>
    {cancel => <>
      <div ref={form} className="route-fields" onCompositionStart={()=>{composing.current=true}} onCompositionEnd={()=>{composing.current=false}}>
        <TextInput label={t('线路名称','Route name')} hasAutoFocus placeholder={t('例如，工作室','e.g. Studio')}
          value={draft.name} onChange={name=>set({...draft,name})}
          status={attempted&&errors.name?{type:'error',message:errors.name}:undefined}/>
        <TextInput label={t('目标地址','Destination')} value={draft.host} placeholder="studio.example.test"
          onChange={host=>set({...draft,host})} onEnter={submit}
          status={attempted&&errors.host?{type:'error',message:errors.host}:undefined}/>
      </div>
      <div className="actions">
        <Button label={t('取消','Cancel')} onClick={cancel}/>
        <Button variant="primary" label={t('添加','Add')} onClick={submit}/>
      </div>
    </>}
  </Modal>
}

type Completion='retry'|'discard'|'apply'

function EditRoute({route,model,resume}:{route:Route;model:Model;resume:(step:Completion)=>void}){
  const {t}=useSerein()
  const [failNext,simulate]=useState(false)
  const fault=useRef(false)
  const composing=useRef(false)
  const {draft,phase,edit,flush,dirty}=useAutosave(route,async value=>{
    const fail=fault.current
    if(fail){fault.current=false;simulate(false)}
    await new Promise<void>(r=>setTimeout(r,260))
    if(fail){model.note('failed',route.name);throw Error('sample save declined')}
    model.update(value)
  },420)
  const retrying=useRef(false)
  useLayoutEffect(()=>{
    if(!retrying.current || phase==='saving')return
    retrying.current=false
    // Only repair focus lost with the button, never interrupt a newer edit.
    if(phase==='saved' && document.activeElement===document.body)resume('retry')
  },[phase,resume])
  const errors=invalid(draft,model.rows,t)
  const guard=!dirty?'':phase==='error'?t('保存失败，请重试或放弃修改','Retry the failed save or discard your changes.'):
    (errors.name||errors.host)?t('请修正标记的内容，或放弃修改','Fix the marked fields or discard your changes.'):
      t('正在自动保存，请稍候','Saving your changes. Please wait.')
  useLayoutEffect(()=>{
    if(!guard)return
    const request={message:guard,shown:false}
    model.lock.current=request
    return ()=>{
      model.lock.current=null
      if(request.shown)model.withdraw(request)
    }
  },[guard,model.lock,model.withdraw])
  function change(patch:Partial<Route>,now=false){
    const value={...draft,...patch}
    const issue=invalid(value,model.rows,t)
    edit(value,(issue.name||issue.host||composing.current)?'hold':now?'now':'debounce')
  }
  const status=phase==='saving'?t('保存中…','Saving…'):phase==='editing'?t('尚未保存','Not saved'):
      phase==='saved'?t('已自动保存','Saved automatically'):t('自动保存','Auto-save')
  const toggle=t('启用线路','Enable route'),fail=t('模拟下次保存失败','Fail the next save')
  return <div className="route-edit sr-forward">
    <div className="route-heading">
      <div className="route-icon"><Server/></div>
      <div><h3 title={route.name}>{route.name}</h3>
        <span className="subtle" role="status">{phase==='error'?t('未保存','Not saved'):status}</span>
      </div>
      <IconButton variant="ghost" icon={<Trash2/>} label={t('删除线路','Delete route')} isDisabled={dirty}
        onClick={()=>model.remove(route)}/>
    </div>
    <div className="route-fields" onBlur={()=>{if(phase==='editing')flush()}} onCompositionStart={()=>{composing.current=true}}
      onCompositionEnd={e=>{
        composing.current=false
        const input=e.target
        if(input instanceof HTMLInputElement&&['name','host'].includes(input.name))change({[input.name]:input.value})
      }}>
      <TextInput label={t('线路名称','Route name')} htmlName="name" value={draft.name}
        onChange={name=>change({name})} onEnter={flush} status={errors.name?{type:'error',message:errors.name}:undefined}/>
      <TextInput label={t('目标地址','Destination')} htmlName="host" value={draft.host}
        onChange={host=>change({host})} onEnter={flush} status={errors.host?{type:'error',message:errors.host}:undefined}/>
    </div>
    {phase==='error'&&<div role="alert" className="route-failed">
      <span>{t('模拟保存失败，输入已保留。','Simulated save failed. Your changes are still here.')}</span>
      <Button label={t('重试','Retry')} onClick={()=>{retrying.current=true;flush()}} size="sm" variant="secondary"/>
    </div>}
    {(phase==='error'||errors.name||errors.host)&&<button className="sr-link" onClick={()=>{model.discard();resume('discard')}}>{t('放弃修改','Discard changes')}</button>}
    <div className="route-prefs">
      <Row label={toggle}><Switch label={toggle} isLabelHidden value={draft.enabled} onChange={enabled=>change({enabled},true)}/></Row>
      <Row label={fail} icon={<FlaskConical/>}>
        <Switch label={fail} isLabelHidden value={failNext} isDisabled={dirty} onChange={v=>{fault.current=v;simulate(v)}}/>
      </Row>
    </div>
  </div>
}

function Activity({entries,close}:{entries:Entry[];close:()=>void}){
  const {t,locale}=useSerein()
  const words:Record<EventKind,string>={
    add:t('已添加线路','Route added'),examples:t('已载入示例','Examples loaded'),
    save:t('已自动保存','Saved'),failed:t('模拟保存失败','Simulated save failed'),
    remove:t('已删除线路','Route deleted'),undo:t('已恢复线路','Route restored'),
    start:t('已开始模拟','Started simulation'),apply:t('已应用修改','Changes applied'),
    stop:t('已停止模拟','Stopped simulation'),discard:t('已放弃修改','Changes discarded'),
  }
  return <Modal title={t('操作记录','Activity')} close={close}>
    {entries.length?<ol className="activity-list">
      {entries.map(item=><li key={item.key} data-event={item.kind}>
        <time dateTime={item.at.toISOString()}>{item.at.toLocaleTimeString(locale,{hour12:false})}</time>
        <span>{words[item.kind]}</span><strong>{item.label}</strong>
      </li>)}
    </ol>:<p>{t('还没有操作记录','No activity yet')}</p>}
    <p className="subtle">{t('只保留本次体验的最近 50 条记录。','Up to 50 events from this session.')}</p>
  </Modal>
}

export function Routes({model}:{model:Model}){
  const {t}=useSerein()
  const [adding,open]=useState(false)
  const [history,show]=useState(false)
  const row=useRef<HTMLButtonElement>(null)
  const apply=useRef<HTMLButtonElement>(null)
  const activity=useRef<HTMLButtonElement>(null)
  function resume(step:Completion){
    const next=step==='retry'?apply.current:null
    const target=next??row.current??activity.current
    target?.focus()
  }
  const {rows,current,filter,canLeave,search,select}=model
  const visible=rows.filter(r=>matches(r,filter))
  const searching=!!filter.trim()
  function find(value:string){
    if(!canLeave())return
    search(value)
    const first=rows.find(r=>matches(r,value))
    if(!current||!matches(current,value))select(first?.id??0)
  }
  const add=<Button label={t('新增线路','New route')} variant="primary" icon={<Plus/>} onClick={()=>{if(canLeave())open(true)}}/>
  const example=()=>model.add([
    {...blank,name:t('工作室','Studio'),host:'studio.example.test'},
    {...blank,name:t('资料归档','Archive'),host:'archive.example.test'},
    {...blank,name:t('备用线路','Backup'),host:'backup.example.test',enabled:false},
  ])
  return <section className="net-sample">
    <div className="sample-head">
      <h2>{t('模拟网络工具','Network sandbox')}</h2>
      <div className="actions">
        <IconButton ref={activity} label={t('操作记录','Activity')} variant="ghost" icon={<History/>} onClick={()=>show(true)}/>
        {model.pending&&<Button ref={apply} label={t('应用修改','Apply changes')} variant="ghost"
          onClick={()=>{if(canLeave()){model.commit();resume('apply')}}}/>}
        {(!!rows.length||model.running)&&<Button label={model.running?t('停止模拟','Stop'):t('模拟运行','Start')}
          icon={model.running?<Pause/>:<Play/>} onClick={()=>{if(model.running)model.stop();else if(canLeave())model.commit()}}/>}
        {!!rows.length&&add}
      </div>
    </div>
    {rows.length===0?<div className="surface first-route">
      <StatusPanel status={model.seen?'empty':'first'} icon={<Globe/>}
        title={model.seen?t('暂无线路','No routes'):t('添加第一条线路','Add your first route')}
        detail={t('只在内存中模拟，不会连接真实网络。','Changes stay in memory. No network requests are sent.')}
        action={<><Button label={t('载入示例','Load examples')} onClick={example}/>{add}</>}/>
    </div>:<SplitLayout label={t('线路列表','Routes')} detailLabel={t('线路详情','Route details')} list={<>
      <TextInput label={t('搜索线路','Find a route')} type="search" isLabelHidden
        hasClear placeholder={t('搜索线路','Find a route')} value={filter} onChange={find}/>
      <div className="routes">
        {visible.map(r=><button key={r.id} ref={model.active===r.id?row:undefined} className="route-line" aria-pressed={model.active===r.id}
          title={r.name+' · '+r.host} onClick={()=>{if(canLeave())select(r.id)}}>
          <Globe/><span><strong>{r.name}</strong><small>{r.host}</small></span>
          {!r.enabled&&<Pause aria-label={t('已停用','Disabled')}/>}
        </button>)}
      </div>
    </>}>
      {current?<EditRoute key={current.id+':'+model.version} route={current} model={model} resume={resume}/>:
        <StatusPanel status="no-results" title={t('没找到匹配的线路','No matching routes')} icon={<Search/>}
          action={searching&&<Button label={t('清除搜索','Clear search')} onClick={()=>find('')}/>}/>}
    </SplitLayout>}
    {model.running&&<div className="sample-runtime" role="status">
      {model.pending?<Clock3 className="pending" size={16}/>:<CircleCheck size={16}/>}
      {model.pending?t('修改已保存，尚未应用','Changes saved, not yet applied'):t('正在模拟运行','Simulation running')}</div>}
    {history&&<Activity entries={model.entries} close={()=>show(false)}/>}
    {adding&&<AddRoute model={model} close={()=>open(false)}/>}
  </section>
}
