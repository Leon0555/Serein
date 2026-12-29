import { useId, useRef, useState } from 'react'
import { Archive } from 'lucide-react'
import { Button, FormLayout, InputGroup, InputGroupText, NumberInput, SettingsCard, Switch, TextInput,
  useSerein, type InputStatus } from '@serein/ui'

export default function RecordSettings() {
  const {t} = useSerein()
  const form = useId()
  const nameInput = useRef<HTMLInputElement>(null)
  const daysInput = useRef<HTMLInputElement>(null)
  const [limited, limit] = useState(true)
  const [days, keep] = useState<number | null>(30)
  const [rejected, reject] = useState(false)
  const [name, rename] = useState('')
  const [checked, check] = useState(false)
  const [state, setState] = useState<'initial' | 'editing' | 'failed' | 'saved'>('initial')
  const edited = () => { if (state !== 'initial') setState('editing') }
  const nameError: InputStatus | undefined = checked && !name.trim()
    ? {type:'error', message:t('请输入文件名', 'Enter a file name')} : undefined
  const badDays = limited && (rejected || days === null || days < 1 || days > 365)

  const suffix = /\.csv$/i.test(name.trim()) ? '' : '.csv'
  const unit = t('天', days === 1 ? 'day' : 'days')
  const retention = limited ? days + ' ' + unit : t('永久保留', 'No expiry')
  const failed = state === 'failed'

  return <SettingsCard title={t('记录归档', 'Archive records')} icon={<Archive />}
    footer={<>
      <output style={{overflowWrap:'anywhere'}}>
        {failed && <span style={{color:'var(--negative)'}}>{t('保存失败，输入已保留', 'Save failed. Your edits are intact.')}</span>}
        {state === 'saved' && t('已保存', 'Saved') + ' · ' + name.trim() + suffix + ' · ' + retention}
      </output>
      <Button type="submit" form={form} variant="primary"
        label={failed ? t('重试保存', 'Retry save') : t('保存', 'Save')} />
    </>}>
    <form id={form} onInput={edited} onSubmit={event => {
      event.preventDefault()
      check(true)
      if (!name.trim()) return nameInput.current?.focus()
      if (badDays) return daysInput.current?.focus()
      // Simulate a single failure. This example never writes a file.
      setState(state === 'initial' ? 'failed' : 'saved')
    }}>
      <FormLayout defaultOptionality="required">
        <InputGroup label={t('归档文件', 'Archive file')} status={nameError}
          description={t('自动添加 .csv 后缀', 'The .csv extension is added automatically')}>
          <TextInput ref={nameInput} label={t('名称', 'Name')} isLabelHidden
            value={name} onChange={rename} status={nameError} />
          {suffix && <InputGroupText>{suffix}</InputGroupText>}
        </InputGroup>
        <Switch label={t('限时保留', 'Limit retention')} labelPosition="start" labelSpacing="spread"
          value={limited} onChange={limit} />
        <NumberInput ref={daysInput} label={t('保留时长', 'Retention')} units={unit}
          value={days} onChange={value => {keep(value); edited()}} hasClear statusVariant="detached" isIntegerOnly isDisabled={!limited}
          onEntryErrorChange={error => reject(!!error)}
          status={badDays && (checked || rejected)
            ? {type:'error', message:t('请输入 1 至 365 的整数', 'Enter a whole number from 1 to 365')} : undefined} />
      </FormLayout>
    </form>
  </SettingsCard>
}
