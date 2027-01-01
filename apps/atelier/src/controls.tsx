import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { Button, Modal, Range, Row, Segments, Selector, Switch, TextInput, type Notice } from '@serein/ui'
import { themes, exportDesign, type ThemeID, type Design, type Mode, type DesignFormat } from '@serein/tokens'
import {themedSidebar} from '@serein/layouts'
import { Check, Copy, Download, FileCode2, Monitor, Sun, Moon, Maximize2, SlidersHorizontal, Radius,
  SquareRoundCorner, Layers2, Zap } from 'lucide-react'
import { saveText } from './exchange'
import { useNames, scenes } from './locale'

export type Patch = (changes: Partial<Design>) => void

export function Scene({id}: {id:ThemeID}) {
  const scene=scenes[id]
  return <span data-theme-art={id} className={scene.extra?"scene extra-landscape":"scene"} aria-hidden="true" style={{
    '--strip': scene.strip, '--focus': scene.left
  } as CSSProperties} />
}

export function ThemePicker({design,update,chooseMode}:{design:Design;update:Patch;chooseMode:(m:Mode)=>void}) {
  const {t,modes,theme}=useNames()
  const activeFamily=themedSidebar(design.theme).tone==='theme'?'classic':'deep'
  const [browsing,browse]=useState<'classic'|'deep'>(activeFamily)
  useEffect(()=>browse(activeFamily),[activeFamily,design.theme])
  const choices=themes.filter(p=>(themedSidebar(p.id).tone==='theme')===(browsing==='classic'))
  return <section className="swatches" aria-label={t('外观主题',"Appearance themes")}>
    <div className="section-heading"><div className="theme-group"><h2>{design.colors?t('自定义主题 · ','Custom theme · ')+theme(design.theme):t('主题','Theme')}</h2>
      <Segments label={t("主题系列","Theme family")} values={{classic:t("经典","Classic"),deep:t("深邃","Deep")}} value={browsing} onChange={browse}/></div>
      <div className="mode-picker"><Segments label={t('明暗模式',"Appearance")} values={modes} value={design.mode} onChange={chooseMode}
        icons={{system:<Monitor/>,light:<Sun/>,dark:<Moon/>}}/></div>
    </div>
    <div className="themes" style={{gridTemplateColumns:"repeat("+choices.length+",minmax(0,1fr))"}} role="radiogroup" aria-label={t('选择主题',"Choose theme")}>
      {choices.map((palette,i)=>{
        const active=palette.id===design.theme
        return <button key={palette.id} role="radio" aria-checked={active} tabIndex={active||browsing!==activeFamily&&i===0?0:-1} className="palette"
          onClick={()=>update({theme:palette.id,colors:undefined})} onKeyDown={e=>{
            const delta:Record<string,number>={ArrowLeft:-1,ArrowRight:1,ArrowUp:-1,ArrowDown:1,Home:-i,End:choices.length-i-1}
            if(!Object.hasOwn(delta,e.key)) return
            e.preventDefault()
            const index=(i+delta[e.key]+choices.length)%choices.length
            const target=e.currentTarget.parentElement?.children[index] as HTMLButtonElement
            target.focus()
            update({theme:choices[index].id,colors:undefined})
          }}>
          <span className="painting"><Scene id={palette.id}/>{active && <span className="picked"><Check size={13} strokeWidth={3}/></span>}</span>
          <span className="caption">{theme(palette.id)}</span>
        </button>
      })}
    </div>
  </section>
}

export function Tuning({design:d,update}:{design:Design;update:Patch}) {
  const {t,motions,densities}=useNames()
  return <section className="tuning">
    <div className="section-heading"><h2>{t('界面调节',"Customize")}</h2></div>
    <div className="surface tuning-rows">
      <Row label={t('界面密度',"Density")} icon={<SlidersHorizontal/>}>
        <div className="choice"><Segments label={t('界面密度',"Density")} values={densities} value={d.density} onChange={density=>update({density})}/></div>
      </Row>
      <Row label={t('卡片圆角',"Card radius")} icon={<SquareRoundCorner/>}>
        <Range label={t('卡片圆角',"Card radius")} min={8} max={24} value={d.card} onChange={card=>update({card})}/>
      </Row>
      <Row label={t('控件圆角',"Control radius")} icon={<Radius/>}>
        <Range label={t('控件圆角',"Control radius")} min={4} max={16} value={d.control} onChange={control=>update({control})}/>
      </Row>
      <Row label={t('动效',"Motion")} icon={<Zap/>}>
        <div className="choice"><Segments label={t('动效',"Motion")} values={motions} value={d.motion} onChange={motion=>update({motion})}/></div>
      </Row>
      <Row label={t('卡片阴影',"Card shadow")} icon={<Layers2/>}><Switch label={t('卡片阴影',"Card shadow")} isLabelHidden value={d.shadows} onChange={shadows=>update({shadows})}/></Row>
    </div>
  </section>
}

export function LivePreview({design,notify}:{design:Design;notify:Notice}) {
  const {t}=useNames()
  const [open,setOpen]=useState(false)
  const [customName,rename]=useState<string>()
  const [format,change]=useState<DesignFormat>('css')
  const [saving,setSaving]=useState(false)
  const [copied,setCopied]=useState(false)
  const timeout=useRef<number>(0)
  const label=customName ?? (format==='rs'?'serein_':'serein-')+design.theme
  const ext=format==='tokens'?'json':format
  const stem=label.trim().replace(/(?:\.tokens)?\.(css|json|ts|rs)$/i,'').replace(/[. ]+$/,'')
  const name=stem+(format==='tokens'?'.tokens':'')
  const options=[
    {label:t('CSS 变量','CSS variables'),value:'css'},
    {label:t('主题预设 JSON','Theme preset JSON'),value:'json'},
    {label:t('设计值 JSON','Design tokens JSON'),value:'tokens'},
    {label:'TypeScript',value:'ts'},
    {label:'Rust',value:'rs'},
  ] satisfies {label:string;value:DesignFormat}[]
  const source=exportDesign(design,format)
  const invalid=!stem || name.length>64 || label.length>64 || /[\\/:*?"<>|]/.test(label)
  useEffect(()=>()=>window.clearTimeout(timeout.current),[])
  useEffect(()=>setCopied(false),[source])
  const copy=async()=>{
    try {
      await navigator.clipboard.writeText(source)
      setCopied(true)
      window.clearTimeout(timeout.current)
      timeout.current=window.setTimeout(()=>setCopied(false),1900)
    } catch { notify(t('复制失败，请检查剪贴板权限',"Could not copy. Check clipboard access.")) }
  }
  async function save(){
    if(saving||invalid)return
    setSaving(true)
    try {
      await saveText(name,ext,source,t,notify)
    } finally {setSaving(false)}
  }
  const sheet=<>
    <div className="export-form">
      <TextInput label={t('文件名',"File name")} value={label} onChange={rename} placeholder={t('输入文件名',"Enter a file name")}
        status={invalid?{type:'error',message:t('请填写有效的文件名（最多 64 个字符）',"Enter a valid name of up to 64 characters.")}:undefined}/>
      <Selector label={t('格式',"Format")} options={options}
        value={format} onChange={v=>change(options.find(o=>o.value===v)?.value??'css')}/>
    </div>
    <div className="actions">
      <Button label={copied?t('已复制',"Copied"):t('复制',"Copy")} icon={copied?<Check/>:<Copy/>} onClick={copy} />
      <Button label={t('导出',"Export")} variant="primary" icon={<Download/>} onClick={save} isLoading={saving} isDisabled={invalid}/>
    </div>
  </>
  return <section className="preview">
    <div className="section-heading"><h2>{t('实时预览',"Live preview")}</h2>
      <button className="icon-button" title={t('预览代码',"Preview code")} aria-label={t('预览代码',"Preview code")} onClick={()=>setOpen(true)}><Maximize2 size={16}/></button>
    </div>
    <div className="stage">
      <div className="sheet">
        <h3><FileCode2/>{t('导出样式',"Export styles")}</h3>
        {sheet}
      </div>
    </div>
    {open&&<Modal title={t('样式代码',"Style code")} width={530} close={()=>setOpen(false)}>
      <pre className="code" tabIndex={0}>{source}</pre>
      <div className="actions"><Button label={t('关闭',"Close")} onClick={()=>setOpen(false)}/><Button label={copied?t('已复制',"Copied"):t('复制代码',"Copy code")} variant="primary" icon={copied?<Check/>:<Copy/>} onClick={copy}/></div>
    </Modal>}
  </section>
}
