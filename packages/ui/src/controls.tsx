/** @jsxRuntime automatic */
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Button as AstryxButton, type ButtonProps } from '@astryxdesign/core/Button'
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog'
import { SegmentedControl, SegmentedControlItem } from '@astryxdesign/core/SegmentedControl'
import { Slider } from '@astryxdesign/core/Slider'
import { X } from 'lucide-react'
import { useSerein } from './provider'

export { IconButton } from '@astryxdesign/core/IconButton'
export { TextInput } from '@astryxdesign/core/TextInput'
export { CheckboxInput } from '@astryxdesign/core/CheckboxInput'
export { Switch } from '@astryxdesign/core/Switch'
export { Selector } from '@astryxdesign/core/Selector'
export { SegmentedControl, SegmentedControlItem, Slider }
export type { ButtonProps, ButtonVariant } from '@astryxdesign/core/Button'

/** Sync listeners and single-flight async actions share the same button. */
export function Button({variant,className,onClick,isDisabled,isLoading, ...rest}:
  Omit<ButtonProps,'variant'> & {variant?:ButtonProps['variant']|'text'}) {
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
  return <SegmentedControl label={label} value={value} size="md" layout={icons ? 'hug':'fill'} onChange={v=>onChange(v as T)}>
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


const sizes={sm:360,md:480,lg:640,xl:840}
export function Modal({title,close,children,width,size='md',dirty=false}:
  {title:string;close:()=>void;children:ReactNode;width?:number;size?:keyof typeof sizes;dirty?:boolean}) {
  const {t}=useSerein()
  const [confirm,ask]=useState(false)
  const [opener]=useState(()=>document.activeElement as HTMLElement|null)
  const back=useRef<HTMLElement|null>(null)
  const keep=useRef<HTMLButtonElement>(null)
  useEffect(()=>()=>{requestAnimationFrame(()=>{
    if(opener?.isConnected&&!document.querySelector('dialog[open]'))opener.focus({preventScroll:true})
  })},[opener])
  useEffect(()=>{if(confirm)keep.current?.focus()},[confirm])
  function resume(){
    ask(false)
    requestAnimationFrame(()=>back.current?.focus())
  }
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
    <div hidden={confirm} className="dialog-body">{children}</div>
    {confirm&&<div className="dialog-body">
      <p>{t('关闭后会丢失刚才的输入。','Closing will discard your edits.')}</p>
      <div className="actions">
        <Button ref={keep} label={t('继续编辑','Keep editing')} onClick={resume}/>
        <Button label={t('放弃修改','Discard changes')} variant="destructive" onClick={close}/>
      </div>
    </div>}
  </Dialog>
}

export type Notice = (text:string,undo?:()=>void)=>void
export type ToastMessage = {text:string;undo?:()=>void}
export function Toast({value,dismiss}:{value:ToastMessage;dismiss:()=>void}){
  const {t}=useSerein()
  const [paused,pause]=useState(false)
  const fn=useRef(dismiss)
  fn.current=dismiss
  useEffect(()=>{
    if(paused)return
    const timer=setTimeout(()=>fn.current(),value.undo?6000:2600)
    return ()=>clearTimeout(timer)
  },[value,paused])
  return <div className="toast" role="status" onMouseEnter={()=>pause(true)} onMouseLeave={()=>pause(false)}
    onFocus={()=>pause(true)} onBlur={()=>pause(false)}>
    <span>{value.text}</span>
    {value.undo&&<button onClick={()=>{value.undo?.();dismiss()}}>{t('撤销','Undo')}</button>}
    <button aria-label={t('关闭提示','Dismiss')} onClick={dismiss}><X size={14}/></button>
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
export { TreeList, type TreeListItemData, type TreeListProps } from '@astryxdesign/core/TreeList'
export { DateInput, type DateInputProps, type DateInputEntryError } from '@astryxdesign/core/DateInput'
export { TimeInput, type TimeInputProps, type TimeInputEntryError } from '@astryxdesign/core/TimeInput'
