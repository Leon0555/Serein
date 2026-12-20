import { useCallback, useEffect, useState } from 'react'
import { FolderOpen, Check } from 'lucide-react'
import { Button, Row, SereinProvider, Switch, TextInput } from '@serein/ui'
import { CompactLayout } from '@serein/layouts'
import { useNames } from './locale'
import { useFrame } from './frame'
import { loadState, storage } from './state'

export function PreviewWindow(){
  const [value,set]=useState(()=>loadState().state)
  useEffect(()=>{
    const read=()=>{const result=loadState();if(!result.issue)set(result.state)}
    const changed=(event:StorageEvent)=>{if(event.key===storage)read()}
    window.addEventListener('storage',changed)
    read()
    return ()=>window.removeEventListener('storage',changed)
  },[])
  return <SereinProvider design={value.design} locale={value.language}><Preview/></SereinProvider>
}
function Preview(){
  const {t,theme}=useNames()
  const [file,set]=useState('')
  const [saved,save]=useState(false)
  const [keep,toggle]=useState(true)
  const [notice,show]=useState('')
  const notify=useCallback((s:string)=>show(s),[])
  useFrame(window.serein?.edge??'18',notify)
  const text=t('保留原文件','Keep originals')
  return <div className="sr-preview-host">
    <div className="title-bar"/>
    <CompactLayout label={t('整理文件','Organize files')} icon={<FolderOpen/>}
      actions={<>
        <Button label={t('重置','Reset')} onClick={()=>{set('');toggle(true);save(false)}}/>
        <Button label={saved?t('已预览','Preview ready'):t('预览','Preview')} icon={saved?<Check/>:undefined}
          variant="primary" onClick={()=>save(true)}/>
      </>}>
      <TextInput label={t('文件夹名称','Folder name')} value={file} placeholder={theme('ocean')} onChange={s=>{set(s);save(false)}}/>
      <Row label={text}><Switch label={text} isLabelHidden value={keep} onChange={v=>{toggle(v);save(false)}}/></Row>
      {notice&&<p role="alert">{notice}</p>}
    </CompactLayout>
  </div>
}
