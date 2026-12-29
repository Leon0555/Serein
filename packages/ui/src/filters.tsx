/** @jsxRuntime automatic */
import { useId, useLayoutEffect, useState } from 'react'
import { FieldStatus } from '@astryxdesign/core/Field'
import { DateInput, type DateInputProps } from '@astryxdesign/core/DateInput'
import { FormLayout } from './fields'
import { useSerein } from './provider'
import './filters.css'

export type { SelectorProps, SelectorOptionType } from '@astryxdesign/core/Selector'

export type DateRangeValue = { start?: DateInputProps['value']; end?: DateInputProps['value'] }
export type DateRangeFieldProps = {
  value: DateRangeValue
  onChange: (value: DateRangeValue) => void
  /** Withhold results while either draft is invalid or the interval is reversed. */
  onInvalidChange?: (invalid: boolean) => void
  isDisabled?: boolean
}

/** Inclusive ISO dates. Clearing an endpoint makes that side unbounded. */
export function DateRangeField({value, onChange, onInvalidChange, isDisabled}: DateRangeFieldProps) {
  const {t} = useSerein()
  const [badStart, rejectStart] = useState(false)
  const [badEnd, rejectEnd] = useState(false)
  const {start, end} = value
  const rangeError = useId()
  const reversed = !!start && !!end && start > end && !badStart && !badEnd
  const invalid = badStart || badEnd || reversed
  useLayoutEffect(() => { onInvalidChange?.(invalid) }, [invalid, onInvalidChange])

  return <FormLayout className="sr-date-range" role="group" aria-label={t('日期范围', 'Date range')}>
    <DateInput statusVariant="detached" controlStyle={{minWidth:0}} label={t('开始日期', 'Start date')} value={start} hasClear isDisabled={isDisabled}
      onChange={next => onChange({start:next, end})} onEntryErrorChange={error => rejectStart(!!error)} />
    <DateInput statusVariant="detached" controlStyle={{minWidth:0}} label={t('结束日期', 'End date')} value={end} hasClear isDisabled={isDisabled}
      onChange={next => onChange({start, end:next})} onEntryErrorChange={error => rejectEnd(!!error)}
      status={reversed ? {type:'error'} : undefined} aria-describedby={reversed ? rangeError : undefined} />
    {reversed && <FieldStatus id={rangeError} type="error" variant="detached"
      message={t('结束日期不能早于开始日期', 'End date must be on or after start date')} />}
  </FormLayout>
}
