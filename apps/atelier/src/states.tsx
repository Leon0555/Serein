import { useEffect, useRef, useState } from 'react'
import { CircleAlert, CloudOff, Folder, FolderPlus, LoaderCircle, Search, ShieldOff, Inbox } from 'lucide-react'
import { Button, Row, Selector, StatusPanel, useSerein, type Notice, type ViewStatus } from '@serein/ui'

import { Usage, q, sample, uiImport, iconImport } from './usage'

export function StateSample({notify}:{notify:Notice}){
  const {t}=useSerein()
  const [status,select]=useState<ViewStatus>('first')
  const [resuming,resume]=useState(false)
  const next=(value:ViewStatus)=>{resume(false);select(value)}
  useEffect(()=>{
    if(!resuming)return
    const id=setTimeout(()=>{resume(false);select('ready')},620)
    return ()=>clearTimeout(id)
  },[resuming])
  const states:Record<ViewStatus,{name:string;title:string;icon?:React.ReactNode;detail?:string;action?:string}>={
    first:{name:t('首次使用','First visit'),title:t('创建第一个文件夹','Create your first folder'),icon:<FolderPlus/>,action:t('新建文件夹','New folder')},
    loading:{name:t('加载中','Loading'),title:t('正在读取文件夹…','Loading folders…'),icon:<LoaderCircle className="state-spinner"/>},
    ready:{name:t('正常','Ready'),title:t('我的文稿','My documents')},
    empty:{name:t('空数据','Empty'),title:t('暂无文件夹','No folders'),icon:<Inbox/>,action:t('新建文件夹','New folder')},
    'no-results':{name:t('无结果','No results'),title:t('没有匹配的文件夹','No matching folders'),icon:<Search/>,action:t('清除搜索','Clear search')},
    error:{name:t('错误','Error'),title:t('无法读取文件夹','Couldn’t load folders'),icon:<CircleAlert/>,action:t('重试','Try again')},
    offline:{name:t('离线','Offline'),title:t('网络已断开','You’re offline'),icon:<CloudOff/>,
      detail:t('恢复连接后即可查看云端文稿。','Reconnect to see cloud documents.'),action:t('重新连接','Reconnect')},
    disabled:{name:t('已禁用','Disabled'),title:t('文件夹同步已关闭','Folder sync is off'),icon:<ShieldOff/>,action:t('开启同步','Enable sync')},
  }
  const key=resuming?'loading':status
  const entry=states[key]
  const task=useRef<HTMLDivElement>(null)
  const reload=()=>{
    if(['error','offline','disabled'].includes(key))resume(true)
    else next('ready')
    task.current?.focus()
  }
  const label=t('页面状态','Page state')
  const glyph={first:'FolderPlus',loading:'LoaderCircle',ready:'Folder',empty:'Inbox','no-results':'Search',error:'CircleAlert',offline:'CloudOff',disabled:'ShieldOff'}[key]
  const code=sample(iconImport(glyph)+uiImport(entry.action?'Button, StatusPanel':'StatusPanel'),[
    '  return <StatusPanel status='+q(key),
    '    title={'+q(entry.title)+'}',
    key!=='ready'?'    icon={<'+glyph+' />}':'',
    entry.detail?'    detail={'+q(entry.detail)+'}':'',
    entry.action?'    action={<Button variant="primary" label={'+q(entry.action)+'}\n      onClick={() => console.log('+q(entry.action)+')} />}':'',
    key==='ready'?'  >\n    <div className="row"><span className="row-label"><Folder />{'+q(entry.title)+'}</span>\n      <span className="subtle">{'+q(t('刚刚','Just now'))+'}</span></div>\n  </StatusPanel>':'  />',
  ].filter(Boolean).join('\n'))
  return <>
    <div className="stage state-sample">
      <div ref={task} tabIndex={-1} className="surface state-card" role="group" aria-label={entry.title}>
        <StatusPanel status={key} title={entry.title} icon={entry.icon} detail={entry.detail}
          action={entry.action?<Button label={entry.action} onClick={reload} variant="primary"/>:null}>
          <div className="row"><span className="row-label"><Folder/>{entry.title}</span><span className="subtle">{t('刚刚','Just now')}</span></div>
        </StatusPanel>
      </div>
    </div>
    <div className="surface setting-list">
      <Row label={label}><div className="choice"><Selector label={label} isLabelHidden
        options={Object.entries(states).map(([value,{name}])=>({value,label:name}))}
        value={key} onChange={v=>next(v as ViewStatus)}/></div></Row>
    </div>
    <Usage code={code} notify={notify} tip={t('保留当前任务的上下文，提供下一步可执行的操作。','Keep the task in context and offer one clear next step.')}/>
  </>
}
