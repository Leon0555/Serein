import { useState } from 'react'
import { Archive } from 'lucide-react'
import { Button, NumberInput, SettingsCard, Switch, TextInput, useSerein } from '@serein/ui'

export default function BackupSettings() {
  const {t} = useSerein()
  const [enabled, enable] = useState(true)
  const [name, rename] = useState(t('工作文稿', 'Documents'))
  const [minutes, setMinutes] = useState<number | null>(30)
  const [invalid, setInvalid] = useState(false)
  const [preview, show] = useState('')
  const title = t('自动备份', 'Auto backup')
  const empty = !name.trim()
  const ready = enabled && !empty && !invalid && minutes !== null

  return <SettingsCard title={title} icon={<Archive />}
    action={<Switch label={title} isLabelHidden value={enabled}
      onChange={v => {enable(v); show('')}} />}
    footer={<>
      <output>{preview}</output>
      <Button label={t('试运行', 'Test run')} variant="primary" isDisabled={!ready}
        onClick={() => show(name.trim() + t(' · 每 ' + minutes + ' 分钟备份一次', ' · Every ' + minutes + ' min'))} />
    </>}>
    <TextInput label={t('备份名称', 'Backup name')} value={name} isDisabled={!enabled}
      onChange={v => {rename(v); show('')}}
      status={enabled && empty ? {type:'error', message:t('请输入备份名称', 'Enter a backup name')} : undefined} />
    <NumberInput label={t('备份间隔', 'Interval')} units={t('分钟', 'min')}
      min={1} max={1440} hasClear statusVariant="detached" isIntegerOnly hasNumberSteppers isDisabled={!enabled}
      value={minutes} onChange={v => {setMinutes(v); show('')}}
      onEntryErrorChange={error => setInvalid(!!error)}
      status={enabled && (invalid || minutes === null)
        ? {type:'error', message:t('请输入 1 至 1440 的整数', 'Enter 1 to 1440 minutes')} : undefined} />
  </SettingsCard>
}
