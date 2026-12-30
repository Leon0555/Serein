import { useRef, useState } from 'react'
import { Bell } from 'lucide-react'
import { Button, CheckboxInput, SettingsCard, Switch, useAutosave, useSerein } from '@serein/ui'

// Use in SereinProvider. Replace the local write function with the host's persistence API.
export default function Settings() {
  const {t}=useSerein()
  const failOnce=useRef(true)
  const heading=useRef<HTMLElement>(null)
  const [stored,commit]=useState({alerts:false,sound:false})
  const {draft,edit,phase,retry}=useAutosave(stored,async value=>{
    if(failOnce.current){
      failOnce.current=false
      throw new Error('Simulated write failure')
    }
    commit(value)
  })
  // An edit after a failed write updates the draft. Only Retry restarts persistence.
  const [paused,hold]=useState(false)
  const failed=paused||phase==='error'
  function update(value:typeof stored){
    hold(failed)
    edit(value,failed?'hold':'now')
  }
  function resume(){
    heading.current?.focus()
    if(paused){
      hold(false)
      edit(draft,'now')
    }else retry()
  }
  const name=t('任务提醒','Task alerts')
  const status={
    idle:t('更改后自动保存','Changes save automatically'),
    editing:t('等待保存','Pending'),saving:t('正在保存','Saving'),
    saved:t('已保存','Saved'),error:t('保存失败，已保留修改','Save failed. Changes kept.')
  }[failed?'error':phase]
  return <SettingsCard title={name} icon={<Bell/>} focusRef={heading}
    action={<Switch label={name} isLabelHidden value={draft.alerts}
      onChange={alerts=>update({...draft,alerts})}/>}
    footer={<>
      <output aria-live="polite">{status}</output>
      {failed&&<Button label={t('重试','Retry')} variant="primary"
        onClick={resume}/>}
    </>}>
    <CheckboxInput label={t('播放提示音','Play a sound')} value={draft.sound}
      isDisabled={!draft.alerts} onChange={sound=>update({...draft,sound})}/>
    <div>{t('已写入的设置','Last saved settings')} · {stored.alerts
      ? stored.sound?t('提醒和提示音','Alerts with sound'):t('仅提醒','Alerts only')
      : t('关闭','Off')}</div>
  </SettingsCard>
}
