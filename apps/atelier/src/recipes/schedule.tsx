import { useState } from 'react'
import { CalendarClock } from 'lucide-react'
import { DateInput, SettingsCard, TimeInput, useSerein,
  type DateInputProps, type TimeInputProps } from '@serein/ui'

export default function ReadingReminder() {
  const {t} = useSerein()
  const [date, setDate] = useState<DateInputProps['value']>()
  const [time, setTime] = useState<TimeInputProps['value']>()
  const [badDate, markDate] = useState(false)
  const [badTime, markTime] = useState(false)
  const preview = badDate || badTime ? t('请检查输入', 'Check your entry')
    : date && time ? date + ' · ' + time.slice(0,5)
    : t('请选择日期和时间', 'Choose a date and time')

  return <SettingsCard title={t('阅读提醒', 'Reading reminder')} icon={<CalendarClock />}
    footer={<output>{preview}</output>}>
    <DateInput statusVariant="detached" label={t('提醒日期', 'Date')} value={date} onChange={setDate}
      hasClear weekStartsOn="mon" onEntryErrorChange={error => markDate(!!error)} />
    <TimeInput statusVariant="detached" label={t('提醒时间', 'Time')} value={time} onChange={setTime}
      hasClear hourFormat="24h" placeholder="09:30"
      onEntryErrorChange={error => markTime(!!error)} />
  </SettingsCard>
}
