/** @jsxRuntime automatic */
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Button as AstryxButton, type ButtonProps as CoreButtonProps, type ButtonVariant as CoreButtonVariant } from '@astryxdesign/core/Button'
import { AlertDialog } from '@astryxdesign/core/AlertDialog'
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog'
import { SegmentedControl, SegmentedControlItem } from '@astryxdesign/core/SegmentedControl'
import { Slider } from '@astryxdesign/core/Slider'
import { TreeList as AstryxTreeList, type TreeListProps } from '@astryxdesign/core/TreeList'
import { X } from 'lucide-react'
import { useSerein } from './provider'

export { IconButton } from '@astryxdesign/core/IconButton'
export { TextInput } from '@astryxdesign/core/TextInput'
export { CheckboxInput } from '@astryxdesign/core/CheckboxInput'
export { Switch } from '@astryxdesign/core/Switch'
export { Selector } from '@astryxdesign/core/Selector'
export { SegmentedControl, SegmentedControlItem, Slider }
export type ButtonVariant = CoreButtonVariant | 'text'
export type ButtonProps = Omit<CoreButtonProps, 'variant'> & { variant?: ButtonVariant }

/** Use indentation by default. Opt into connectors with variant="lineGuides". */
export function TreeList({variant='noGuides', ...props}: TreeListProps) {
  return <AstryxTreeList {...props} variant={variant}/>
}

/** Sync listeners and single-flight async actions share the same button. */
export function Button({variant,className,onClick,isDisabled,isLoading, ...rest}: ButtonProps) {
  const lock=useRef(false)
  const [pending,setPending]=useState(false)
  const link=variant==='text'
  return <AstryxButton {...rest} variant={link?'ghost':variant} className={[className,!rest.size?'sr-auto-size':'',link?'sr-text-button':''].filter(Boolean).join(' ')}
    isLoading={isLoading||pending} isDisabled={isDisabled||pending}
    onClick={onClick?e=>{
      if(lock.current||isDisabled||isLoading)return
      const result:unknown=onClick(e)
      if(result && typeof (result as PromiseLike<unknown>).then==='function'){
        lock.current=true
        setPending(true)
        const finish=()=>{lock.current=false;setPending(false)}
        void Promise.resolve(result).finally(finish)
      }
    }:undefined}/>
}
export function Row({icon,label,children}: {icon?:ReactNode;label:string;children:ReactNode}) {
  return <div className="row"><span className="row-label">{icon}{label}</span>{children}</div>
}

export function Segments<T extends string>({label,values,value,onChange,icons,compact=false}:
  {label:string;values:Record<T,string>;value:T;onChange:(next:T)=>void;icons?:Record<T,ReactNode>;compact?:boolean}) {
  return <SegmentedControl label={label} value={value} size="md" layout="fill"
    className={icons && !compact ? 'sr-segments sr-segments-icons' : 'sr-segments'} onChange={v=>onChange(v as T)}>
    {(Object.keys(values) as T[]).map(k=><SegmentedControlItem key={k} label={values[k]} value={k}
      isLabelHidden={compact} icon={icons?.[k]}/>)}
  </SegmentedControl>
}

export function Range({label, min, max, value,onChange,unit='px',step=1}:
  {label:string;min:number;max:number;value:number;onChange:(v:number)=>void;unit?:string;step?:number}) {
  return <div className="range">
    <Slider label={label} isLabelHidden value={value} onChange={onChange} min={min} max={max} step={step}
      valueDisplay="none" formatValue={n=>n+' '+unit}/>
    <span>{value}<small>{unit}</small></span>
  </div>
}


function useDialogReturn() {
  const [opener]=useState(()=>document.activeElement as HTMLElement|null)
  useEffect(()=>()=>{requestAnimationFrame(()=>{
    const active=document.activeElement
    if(opener?.isConnected && (!active||active===document.body) &&
      !document.querySelector('dialog[open],[role="dialog"][aria-modal="true"]'))opener.focus({preventScroll:true})
  })},[opener])
}

export type ConfirmDialogProps = {
  title: string
  description: string
  confirmLabel: string
  cancelLabel?: string
  errorMessage?: string
  onConfirm: () => void | Promise<void>
  onClose: () => void
}

/** Mount for one decision. Leave the object and the dialog intact on rejection. */
export function ConfirmDialog({ title, description, confirmLabel, cancelLabel, errorMessage,
  onConfirm, onClose }: ConfirmDialogProps) {
  const {t} = useSerein()
  const [busy, setBusy] = useState(false)
  const [failed, report] = useState(false)
  const pending = useRef(false)
  useDialogReturn()
  async function confirm() {
    if (pending.current) return
    pending.current = true
    setBusy(true)
    try {
      await onConfirm()
    } catch {
      pending.current = false
      setBusy(false)
      report(true)
      return
    }
    onClose()
  }
  const error = errorMessage ?? t('操作失败，请重试。','Could not complete the action. Try again.')
  return <AlertDialog isOpen title={title} description={failed ? description + ' ' + error : description}
    cancelLabel={cancelLabel ?? t('取消','Cancel')} actionLabel={confirmLabel}
    onAction={confirm} isActionLoading={busy} aria-live="polite"
    onOpenChange={open => { if (!open && !pending.current) onClose() }} />
}

const sizes={sm:360,md:480,lg:640,xl:840}
export type ModalProps = {
  title: string
  close: () => void
  /** Wire dismissing actions to cancel. Only a successful save should call close directly. */
  children: ReactNode | ((cancel: () => void) => ReactNode)
  width?: number
  size?: keyof typeof sizes
  dirty?: boolean
}
export function Modal({title,close,children,width,size='md',dirty=false}: ModalProps) {
  const {t}=useSerein()
  const [confirm,ask]=useState(false)
  useDialogReturn()
  const back=useRef<HTMLElement|null>(null)
  const keep=useRef<HTMLButtonElement>(null)
  // Restore focus as the form becomes visible. A later frame could steal
  // focus from a field the user has already selected.
  useLayoutEffect(()=>{
    if(confirm) {
      keep.current?.focus()
    } else {
      const target=back.current
      back.current=null
      if(target?.isConnected)target.focus({preventScroll:true})
    }
  },[confirm])
  function resume(){ask(false)}
  function exit() {
    if(confirm)return resume()
    if(!dirty)return close()
    back.current=document.activeElement as HTMLElement|null
    ask(true)
  }
  return <Dialog purpose="form" width={'min('+(width??sizes[size])+'px, calc(100dvw - 40px))'}
    maxHeight="calc(100dvh - 42px)" isOpen onOpenChange={open=>{if(!open)exit()}}>
    <DialogHeader title={confirm?t('放弃未保存的修改？','Discard unsaved changes?'):title} endContentEdgeCompensation="all" endContent={
      <button type="button" className="dialog-dismiss" aria-label={t('关闭弹窗','Close dialog')} onClick={exit}><X size={17}/></button>
    }/>
    <div hidden={confirm} className="dialog-body">{typeof children === 'function' ? children(exit) : children}</div>
    {confirm&&<div className="dialog-body">
      <p>{t('关闭后会丢失刚才的输入。','Closing will discard your edits.')}</p>
      <div className="actions">
        <Button ref={keep} label={t('继续编辑','Keep editing')} onClick={resume}/>
        <Button label={t('放弃修改','Discard changes')} variant="destructive" onClick={close}/>
      </div>
    </div>}
  </Dialog>
}

export type ToastMessage = { text: string; undo?: () => unknown; feedback?: string }
export type Notice = (text: string, undo?: ToastMessage['undo'], owner?: object) => void
// Spreading a message to attach feedback must not create a new undo operation.
// Keep the key internal. Standalone Toast consumers can still pass a plain value.
const noticeKey = Symbol('notice')
type Message = ToastMessage & { [noticeKey]: object; owner?: object; feedbackOwner?: object }

/** Show one message at a time. Each undoable change keeps its own turn. */
export function useNotices() {
  const [messages, set] = useState<Message[]>([])
  const notify = useCallback<Notice>((text, undo, owner) => {
    const key = {}
    set(list => {
      const actions = list.filter(message => message.undo)
      // A successful save can coexist with a recent deletion. Keep the undo
      // next to the original action, even if the pointer pauses the toast.
      if (!undo && actions.length) return [{...actions[0], feedback:text, feedbackOwner:owner}, ...actions.slice(1)]
      return [{[noticeKey]: key, text, undo, owner}, ...actions]
    })
  }, [])
  // A temporary notice can be attached to a pending undo. Retire only its own
  // part, even when a later operation is now at the front of the queue.
  const withdraw = useCallback((owner:object) => set(list => list
    .filter(m => m.owner !== owner)
    .map(m => m.feedbackOwner === owner ? {...m, feedback:undefined, feedbackOwner:undefined} : m)
  ), [])
  const toast: Message | undefined = messages[0]
  // An undo may post a new notification. Dismiss only the message acted on.
  const active = toast?.[noticeKey]
  const dismiss = useCallback(() => set(list => list.filter(m => m[noticeKey] !== active)), [active])
  const clear = useCallback(() => set([]), [])
  return {notify, toast, dismiss, withdraw, clear, pending: messages.filter(m => m.undo).length}
}

export type ToastProps = { value: ToastMessage; dismiss: () => void; pending?: number }
export function Toast({value, dismiss, pending = 0}: ToastProps) {
  const {t} = useSerein()
  const [paused,pause] = useState(false)
  const key = (value as Partial<Message>)[noticeKey] ?? value
  const [failures,mark] = useState<Set<object>>(() => new Set())
  const failed = failures.has(key)
  const fail = () => mark(previous => new Set(previous).add(key))
  function finish() {
    if (failed) mark(previous => {
      const next = new Set(previous)
      next.delete(key)
      return next
    })
    dismiss()
  }
  const [busy,wait] = useState<object>()
  const fn = useRef(dismiss)
  fn.current = dismiss
  useEffect(() => {
    if (paused || busy || failed) return
    const timer = setTimeout(() => fn.current(), value.undo ? 6000 : 2600)
    return () => clearTimeout(timer)
  }, [key, value, paused, busy, failed])
  async function restore() {
    if (!value.undo || busy) return
    wait(key)
    try {
      if (await value.undo() === false) fail()
      else finish()
    } catch { fail() }
    finally { wait(undefined) }
  }
  return <div className="toast" role="status" onMouseEnter={()=>pause(true)} onMouseLeave={()=>pause(false)}
    onFocus={()=>pause(true)} onBlur={()=>pause(false)}>
    <span>{value.feedback && <small>{value.feedback}</small>}{value.text}
      {failed && <small>{t('未能撤销，请重试','Could not undo. Try again.')}</small>}
      {pending>1 && <small>{t(pending+' 项可撤销',pending+' changes to undo')}</small>}
    </span>
    {value.undo && <button type="button" disabled={!!busy} onClick={restore}>
      {failed ? t('重试','Retry') : t('撤销','Undo')}
    </button>}
    <button type="button" disabled={busy===key} aria-label={t('关闭提示','Dismiss')} onClick={finish}><X size={14}/></button>
  </div>
}

export type ViewStatus='first'|'loading'|'ready'|'empty'|'no-results'|'error'|'offline'|'disabled'
export function StatusPanel({status,title,icon,detail,action,children}:{
  status:ViewStatus;title?:string;icon?:ReactNode;detail?:string;action?:ReactNode;children?:ReactNode
}){
  if(status==='ready')return <>{children}</>
  return <div className="sr-state" data-status={status} role={status==='error'?'alert':'status'} aria-busy={status==='loading'}>
    {icon&&<span className="sr-state-icon" aria-hidden="true">{icon}</span>}
    <h3>{title}</h3>{detail&&<p>{detail}</p>}{action&&<div className="actions">{action}</div>}
  </div>
}

export { NumberInput } from '@astryxdesign/core/NumberInput'
export { TabList, Tab } from '@astryxdesign/core/TabList'
export { MultiSelector } from '@astryxdesign/core/MultiSelector'
export { TextArea } from '@astryxdesign/core/TextArea'
export { RadioList, RadioListItem } from '@astryxdesign/core/RadioList'
export { Badge } from '@astryxdesign/core/Badge'
export { Banner } from '@astryxdesign/core/Banner'
export { ProgressBar } from '@astryxdesign/core/ProgressBar'
export { Spinner } from '@astryxdesign/core/Spinner'
export { Skeleton } from '@astryxdesign/core/Skeleton'
export { DropdownMenu } from '@astryxdesign/core/DropdownMenu'
export { StatusDot } from '@astryxdesign/core/StatusDot'
export { Tooltip } from '@astryxdesign/core/Tooltip'
export { Kbd } from '@astryxdesign/core/Kbd'
export { Pagination, type PaginationProps } from '@astryxdesign/core/Pagination'
export { FileInput, type FileInputProps } from '@astryxdesign/core/FileInput'
export type { TreeListItemData, TreeListProps, TreeListVariant } from '@astryxdesign/core/TreeList'
export { DateInput, type DateInputProps, type DateInputEntryError } from '@astryxdesign/core/DateInput'
export { TimeInput, type TimeInputProps, type TimeInputEntryError } from '@astryxdesign/core/TimeInput'

export { Drawer, DrawerHeader, type DrawerProps, type DrawerHeaderProps } from '@astryxdesign/core/Drawer'

export type { IconButtonProps } from '@astryxdesign/core/IconButton'
export type { CheckboxInputProps } from '@astryxdesign/core/CheckboxInput'
export type { SwitchProps } from '@astryxdesign/core/Switch'
export type { TabListProps, TabProps } from '@astryxdesign/core/TabList'
export type { MultiSelectorProps } from '@astryxdesign/core/MultiSelector'
export type { TextAreaProps } from '@astryxdesign/core/TextArea'
export type { RadioListProps, RadioListItemProps } from '@astryxdesign/core/RadioList'
export type { BadgeProps } from '@astryxdesign/core/Badge'
export type { BannerProps } from '@astryxdesign/core/Banner'
export type { ProgressBarProps } from '@astryxdesign/core/ProgressBar'
export type { SpinnerProps } from '@astryxdesign/core/Spinner'
export type { SkeletonProps } from '@astryxdesign/core/Skeleton'
export type { DropdownMenuProps, DropdownMenuOption } from '@astryxdesign/core/DropdownMenu'
export type { StatusDotProps } from '@astryxdesign/core/StatusDot'
export type { TooltipProps } from '@astryxdesign/core/Tooltip'
export type { KbdProps } from '@astryxdesign/core/Kbd'
export type { SegmentedControlProps, SegmentedControlItemProps } from '@astryxdesign/core/SegmentedControl'
export type { SliderProps } from '@astryxdesign/core/Slider'
