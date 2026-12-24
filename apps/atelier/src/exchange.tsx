import { useRef, useState, type ChangeEvent } from 'react'
import { Copy, Download, Upload } from 'lucide-react'
import { fileLimit, type FileIssue, type Decode } from '@serein/tokens'
import { Button, useSerein, type Notice, type Translate } from '@serein/ui'

export async function saveText(name:string,format:'json'|'css'|'ts'|'rs',source:string,t:Translate,notify:Notice){
  try{
    if(window.serein){
      if(!window.serein.saveText)throw Error('Not available')
      const result=await window.serein.saveText(name,format,source)
      if(result==='cancel')return
      if(result!=='ok')throw Error('Could not save')
    }else{
      const link=document.createElement('a')
      link.href=URL.createObjectURL(new Blob([source],{type:format==='css'?'text/css':format==='json'?'application/json':'text/plain'}))
      link.download=name+'.'+format
      link.click()
      setTimeout(()=>URL.revokeObjectURL(link.href),1500)
    }
    notify(t('已导出 '+format.toUpperCase()+' 文件',format.toUpperCase()+' file exported'))
  }catch{notify(t('导出失败，请检查文件名和保存位置','Could not export. Check the name and folder.'))}
}
export function CopyCode({value,notify}:{value:string;notify:Notice}){
  const {t}=useSerein()
  return <Button size="sm" icon={<Copy/>} label={t('复制代码','Copy code')} onClick={async()=>{
    try{await navigator.clipboard.writeText(value);notify(t('已复制代码','Code copied'))}
    catch{notify(t('复制失败，请检查剪贴板权限','Could not copy. Check clipboard access.'))}
  }}/>
}
function message(issue:FileIssue,kind:'theme'|'motion',t:Translate){
  switch(issue){
    case 'too-large':return t('文件过大，请选择不超过 32 KB 的 JSON 文件。','Choose a JSON file up to 32 KB.')
    case 'syntax':return t('JSON 不完整或格式有误，请检查文件内容。','Check the file for incomplete or invalid JSON.')
    case 'version':return t('暂不支持此文件的版本。','This file version is unsupported.')
    case 'read':return t('无法读取文件，请重新选择。','Could not read this file. Choose it again.')
    case 'palette':return t('请检查两套配色是否完整，颜色应为六位十六进制值。','Both palettes need all nine six-digit hex colors.')
    case 'design':return kind==='theme'?t('主题参数缺失或超出范围，请检查主题、模式和圆角等设置。','Check the theme, mode, corners and remaining design settings.'):
      t('动效参数缺失或超出范围，请检查文件。','Some motion settings are missing or outside the allowed range.')
    default:return kind==='theme'?t('请选择 Serein 主题 JSON 文件。','Select a Serein theme JSON file.'):
      t('请选择 Serein 动效 JSON 文件。','Select a Serein motion JSON file.')
  }
}

// Only the selected file's contents are read. No file-system paths enter IPC.
export function Exchange<T>({kind,source,parse,receive,report,notify}:{
  kind:'theme'|'motion';source:()=>string|null;parse:(s:string)=>Decode<T>
  receive:(value:T)=>void;report:(error:string)=>void;notify:Notice
}){
  const {t}=useSerein()
  const node=useRef<HTMLInputElement>(null)
  const [reading,busy]=useState(false)
  async function read(e:ChangeEvent<HTMLInputElement>){
    const file=e.currentTarget.files?.[0]
    e.currentTarget.value=''
    if(!file||reading)return
    if(file.size>fileLimit){report(message('too-large',kind,t));return}
    busy(true)
    try{
      const result=parse(await file.text())
      if(!node.current)return
      if(result.ok){report('');receive(result.value)}
      else report(message(result.issue,kind,t))
    }catch{report(message('read',kind,t))}
    finally{busy(false)}
  }
  return <>
    <input type="file" hidden ref={node} accept=".json,application/json" onChange={read}
      aria-label={kind==='theme'?t('选择主题文件','Choose theme file'):t('选择动效文件','Choose motion file')}/>
    <Button icon={<Upload/>} variant="ghost" label={t('导入','Import')} onClick={()=>node.current?.click()} isLoading={reading}/>
    <Button icon={<Download/>} label={t('导出','Export')} isDisabled={reading} onClick={()=>{
      const value=source()
      if(value!==null)return saveText('serein-'+kind,'json',value,t,notify)
    }}/>
  </>
}
