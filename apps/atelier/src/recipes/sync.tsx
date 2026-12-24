import { useState } from 'react'
import { FolderSync } from 'lucide-react'
import { Button, MultiSelector, RadioList, RadioListItem, SettingsCard, TextArea, useSerein } from '@serein/ui'

export default function SyncPreferences() {
  const {t} = useSerein()
  const [selected, setSelected] = useState(['docs'])
  const [policy, choose] = useState('wifi')
  const [note, edit] = useState('')
  const [preview, show] = useState(false)
  const folders = [
    {value:'docs', label:t('文稿', 'Documents')},
    {value:'images', label:t('照片', 'Photos')},
    {value:'music', label:t('音乐', 'Music')},
  ]
  const policies = {wifi:t('仅 Wi-Fi', 'Wi-Fi only'), manual:t('仅手动', 'Manual')}
  const summary = folders.filter(f => selected.includes(f.value))
    .map(f => f.label).join(t('、', ', '))

  return <SettingsCard title={t('同步偏好', 'Sync preferences')} icon={<FolderSync />}
    footer={<>
      <output>{preview && summary + ' · ' + (policy === 'wifi' ? policies.wifi : policies.manual)}</output>
      <Button label={t('预览选择', 'Preview')} variant="primary"
        isDisabled={!selected.length} onClick={() => show(true)} />
    </>}>
    <MultiSelector label={t('同步内容', 'Folders')} options={folders} value={selected}
      triggerDisplay="labels" onChange={items => {setSelected(items); show(false)}}
      status={selected.length ? undefined : {type:'error', message:t('请至少选一项', 'Choose at least one')}} />
    <RadioList orientation="horizontal" label={t('同步方式', 'Sync policy')} value={policy}
      onChange={v => {choose(v); show(false)}}>
      <RadioListItem value="wifi" label={policies.wifi} />
      <RadioListItem value="manual" label={policies.manual} />
    </RadioList>
    <TextArea label={t('备注', 'Notes')} rows={2} value={note} onChange={edit}
      placeholder={t('添加补充说明', 'Add a note')} />
  </SettingsCard>
}
