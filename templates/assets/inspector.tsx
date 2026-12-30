import { useId, useState } from 'react'
import { SplitLayout } from '@serein/layouts'
import { Button, Modal, StatusPanel, Tab, TabList, TextArea, useSerein } from '@serein/ui'

// Render under SereinProvider. This example changes local data only.
export default function Inspector() {
  const {t}=useSerein()
  const group=useId()
  const [tab,setTab]=useState('detail')
  const [current,select]=useState(0)
  const [notes,setNotes]=useState(['',''])
  const [draft,edit]=useState<string|null>(null)
  const names=[t('湖畔手册','Lake guide'),t('展览清单','Exhibit list')]
  const tabs=[['detail',t('详情','Details')],['files',t('附件','Files')]]
  const name=names[current]
  const note=notes[current]
  return <div style={{container:'body-area / inline-size',minWidth:0}}>
    <SplitLayout label={t('文稿','Documents')} detailLabel={t('文稿详情','Document details')} side={220}
      list={<div style={{display:'grid',gap:8}}>
        {names.map((item,index)=><Button key={item} label={item} aria-pressed={current===index}
          variant={current===index?'secondary':'ghost'} onClick={()=>select(index)}/>)}
      </div>}>
      <div style={{display:'grid',gap:16,minWidth:0}}>
        <TabList role="tablist" aria-label={t('文稿信息','Document info')}
          value={tab} overflow="visible" onChange={setTab}>
          {tabs.map(([id,label])=><Tab key={id} id={group+'-tab-'+id} value={id}
            panelId={group+'-'+id} label={label}/>)}
        </TabList>
        {tabs.map(([id])=><div key={id} id={group+'-'+id} role="tabpanel"
          aria-labelledby={group+'-tab-'+id} hidden={tab!==id} tabIndex={0}>
          {id==='detail'?<>
            <h3 style={{fontSize:18,marginBottom:8}}>{name}</h3>
            <p style={{overflowWrap:'anywhere',whiteSpace:'pre-wrap',color:note?'var(--ink)':'var(--muted)',marginBottom:16}}>{note||t('暂无备注','No notes yet')}</p>
            <Button label={t('编辑备注','Edit note')} variant="primary" onClick={()=>edit(note)}/>
          </>:<StatusPanel status="empty" title={t('暂无附件','No attachments')} detail={name}/>}
        </div>)}
      </div>
    </SplitLayout>
    {draft!==null&&<Modal title={t('编辑备注','Edit note')} dirty={draft!==note} close={()=>edit(null)}>
      {requestClose=><>
        <TextArea label={t('备注','Note')} rows={3} value={draft} onChange={edit}/>
        <div className="actions">
          <Button label={t('取消','Cancel')} onClick={requestClose}/>
          <Button label={t('保存','Save')} variant="primary" onClick={()=>{
            setNotes(notes.map((v,i)=>i===current?draft:v))
            edit(null)
          }}/>
        </div>
      </>}
    </Modal>}
  </div>
}
