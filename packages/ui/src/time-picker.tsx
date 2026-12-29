/** @jsxRuntime automatic */
import { useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import { Popover } from '@astryxdesign/core/Popover'
import { TextInput, type TextInputProps } from '@astryxdesign/core/TextInput'
import { Clock } from 'lucide-react'
import { Button } from './controls'
import { useSerein } from './provider'
import './time-picker.css'

/** The host owns the draft, so navigating away never discards a rejected edit. */
export type TimeValue = { draft: string; committed?: string; invalid?: boolean }
export type TimePickerProps = Pick<TextInputProps, 'label' | 'ref' | 'isDisabled'> & {
  value: TimeValue
  onChange: (next: TimeValue) => void
}
const valid = /^(?:[01]\d|2[0-3]):[0-5]\d$/
const two = (n: number) => String(n).padStart(2, '0')

/** An Astryx 24-hour field with a cancellable chooser. Text rejections keep the typed draft. */
export function TimePicker({ value, onChange, ...props }: TimePickerProps) {
  const { t } = useSerein()
  const [open, show] = useState(false)
  const [hour, setHour] = useState(0)
  const [minute, setMinute] = useState(0)
  const trigger = useRef<HTMLButtonElement>(null)
  const name = t('选择时间', 'Choose time')
  const toggle = (next: boolean) => {
    if (next) {
      const [h, m] = (valid.test(value.draft) ? value.draft : '00:00').split(':')
      setHour(Number(h))
      setMinute(Number(m))
    }
    show(next)
  }
  const choice = two(hour) + ':' + two(minute)
  function commit(draft: string) {
    if (!draft) onChange({ draft })
    else if (valid.test(draft)) onChange({ draft, committed: draft })
    else onChange({ draft, invalid: true })
  }
  const accept = () => {
    commit(choice)
    show(false)
    trigger.current?.focus()
  }
  return <div className="sr-clock">
    <TextInput {...props} value={value.draft} placeholder="HH:mm" hasClear
      onChange={draft => onChange(draft ? { ...value, draft } : {draft})}
      onBlur={() => commit(value.draft)} onEnter={() => commit(value.draft)}
      statusVariant="detached" status={value.invalid ? { type: 'error',
        message: t('请输入 00:00 至 23:59 的时间', 'Enter a time from 00:00 to 23:59') } : undefined}
      onKeyDown={e => {
        if (e.altKey && e.key === 'ArrowDown' && !e.nativeEvent.isComposing) {
          e.preventDefault()
          trigger.current?.click()
        }
      }}/>
    <Popover label={name} width={222} padding={2} hasCloseButton={false}
      isEnabled={!props.isDisabled} isOpen={open} onOpenChange={toggle} content={
      <div className="sr-clock-menu">
        <Column count={24} value={hour} set={setHour} label={t('时', 'Hour')} onEnter={accept}/>
        <Column count={60} value={minute} set={setMinute} label={t('分', 'Minute')} onEnter={accept}/>
        <footer><strong>{choice}</strong><Button label={t('确定', 'Done')} variant="primary" onClick={accept}/></footer>
      </div>}>
      {({ ref, ...opener }) => <button type="button" {...opener} disabled={props.isDisabled}
        ref={el => { ref(el); trigger.current = el }} aria-label={name} title={name}>
        <Clock aria-hidden size={16}/>
      </button>}
    </Popover>
  </div>
}

function Column({ count, value, set, label, onEnter }: {
  count: number; value: number; set: (v: number) => void; label: string; onEnter: () => void
}) {
  const active = useRef<HTMLButtonElement>(null)
  useLayoutEffect(() => {
    const option = active.current
    const list = option?.parentElement
    // Centre the two chosen numbers without scrolling the host page.
    if (option && list) list.scrollTop = option.offsetTop - (list.clientHeight - option.offsetHeight) / 2
  }, [value])
  function navigate(e: KeyboardEvent) {
    if (e.nativeEvent.isComposing) return
    const key = e.key
    if (key === 'Enter') {
      e.preventDefault()
      if (!e.repeat) onEnter()
      return
    }
    const next = key === 'ArrowDown' ? (value + 1) % count : key === 'ArrowUp' ? (value + count - 1) % count
      : key === 'Home' ? 0 : key === 'End' ? count - 1 : undefined
    if (next === undefined) return
    e.preventDefault()
    set(next)
    requestAnimationFrame(() => active.current?.focus())
  }
  return <div className="sr-clock-column">
    <span aria-hidden>{label}</span>
    <div role="listbox" aria-label={label} onKeyDown={navigate}>
      {Array.from({length:count}, (_, n) => <button type="button" role="option" key={n}
        aria-label={two(n) + ' ' + label} aria-selected={value === n} tabIndex={value === n ? 0 : -1}
        ref={value === n ? active : undefined} onClick={() => set(n)}>{two(n)}</button>)}
    </div>
  </div>
}
