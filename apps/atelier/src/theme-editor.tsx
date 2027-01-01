import { useEffect, useState } from 'react'
import { BookmarkPlus, Check, CircleAlert, CircleCheck, Heart, Images, Moon, Redo2, RotateCcw, Sun, Undo2, X } from 'lucide-react'
import { decodeTheme, encodeTheme, hexColor, swatches, themes, type Design, type Swatch } from '@serein/tokens'
import { Button, DesignPreview, IconButton, Range, Row, Segments, Selector, Switch, TextInput, useSerein, type Notice } from '@serein/ui'
import { Scene } from './controls'
import { Exchange } from './exchange'
import { useNames } from './locale'
import { type Studio, type Pane } from './studio'

function useLabels():Record<Swatch,string>{
  const {t}=useSerein()
  return {
    accent:t('强调色','Accent'),onAccent:t('按钮文字','On accent'),base:t('页面背景','Canvas'),
    panel:t('卡片','Card'),rail:t('侧栏','Sidebar'),stroke:t('边框','Border'),
    ink:t('正文','Text'),muted:t('次级文字','Secondary text'),field:t('输入框边线','Field outline'),
  }
}
type Shared={studio:Studio;notify:Notice}
export function StudioActions({studio:s,notify,save}:Shared&{save:()=>void}){
  const {t}=useSerein()
  function valid(){
    const first=s.invalid[0]
    if(!first)return true
    s.reveal(first.scheme,first.key)
    return false
  }
  return <div className="actions studio-head">
    <Exchange kind="theme" notify={notify} parse={decodeTheme} report={s.report} source={()=>valid()?encodeTheme(s.preview):null}
      receive={d=>{s.importFile(d);notify(t('已载入草稿，保存后可在「我的预设」使用','Draft imported. Save it to My presets to keep it.'))}}/>
    <Button icon={<BookmarkPlus/>} variant="primary" label={t('保存主题','Save theme')} onClick={()=>{if(valid())save()}}/>
  </div>
}

function Sample({design:d,s,liked,toggle,sync,change,field,search,find}:{
  design:Design;s:Studio;liked:boolean;toggle:()=>void;sync:boolean;change:(v:boolean)=>void
  field:boolean;search:string;find:(value:string)=>void
}){
  const {t}=useSerein()
  const title=t('自动同步','Auto-sync')
  return <DesignPreview design={d} scheme={s.scheme} className="album-view">
    <div className="album-window">
      <div className="album-nav" aria-hidden="true"><Images/><Heart fill={liked?'currentColor':'none'}/></div>
      <div className="album-content">
        <div className="album-card">
          <div className="album-cover"><Scene id={d.theme}/></div>
          <div className="album-copy">
            <div><h3>{t('旅行相册','Travel album')}</h3><small>{t('24 张照片','24 photos')}</small></div>
            <Button variant="primary" size="sm" label={liked?t('已收藏','Saved'):t('收藏','Save')} icon={liked?<Check/>:<Heart/>} onClick={toggle}/>
          </div>
        </div>
        <div className="album-sync">
          {field?<TextInput isLabelHidden label={t('搜索照片','Find a photo')} placeholder={t('搜索照片','Find a photo')}
            value={search} onChange={find}/>:<><span>{title}</span><Switch label={title} isLabelHidden value={sync} onChange={change}/></>}
        </div>
      </div>
    </div>
  </DesignPreview>
}

function Comparison({studio:s,field}:{studio:Studio;field:boolean}){
  const {t}=useSerein()
  const [sync,change]=useState(true)
  const [liked,set]=useState(false)
  const [search,find]=useState('')
  const shared={field,search,find,liked,sync,change,toggle:()=>set(v=>!v),s}
  return <div className="studio-pair">
    {([s.origin,s.preview]).map((d,i)=>{
      const label=i?t('当前草稿','Draft'):t('原主题','Original')
      return <section key={label} aria-label={label} className="studio-side">
        <div className="design-caption"><h2>{label}</h2>
          {i===1&&s.dirty&&<span className="draft-dot">{t('未保存','Unsaved')}</span>}
        </div>
        <Sample design={d} {...shared}/>
      </section>
    })}
  </div>
}

function Colors({studio:s,inspect}:{studio:Studio;inspect:(field:boolean)=>void}){
  const {t}=useSerein()
  const label=useLabels()
  return <div className="ink-grid surface">
    {swatches.map(key=>{
      const hex=s.palette[s.scheme][key]
      const valid=hexColor(hex)
      const name=label[key]
      return <div key={key} className="ink-cell" data-invalid={!valid} onFocusCapture={()=>inspect(key==='field')}>
        <label htmlFor={'color-'+key}>{name}</label>
        <div className="ink-input">
          <input type="color" aria-label={name+t('取色',' picker')} value={valid?hex:'#000000'}
            onChange={e=>s.color(key,e.target.value.toUpperCase())}/>
          <input id={'color-'+key} value={hex} aria-invalid={!valid} maxLength={7} autoComplete="off" spellCheck={false}
            onFocus={e=>e.currentTarget.select()} onChange={e=>{
              const val=e.target.value.trim().toUpperCase()
              s.color(key,val.length===6&&!val.includes('#')?'#'+val:val)
            }}/>
        </div>
      </div>
    })}
  </div>
}

function Geometry({studio:s}:{studio:Studio}){
  const {t,densities}=useNames()
  const d=s.value
  const card=t('卡片圆角','Card radius'),control=t('控件圆角','Control radius')
  const density=t('界面密度','Density'),shadow=t('卡片阴影','Card shadows')
  return <div className="surface setting-list studio-size">
    <Row label={card}><Range label={card} value={d.card} min={8} max={24} onChange={card=>s.edit({card},'card')}/></Row>
    <Row label={control}><Range label={control} value={d.control} min={4} max={16} onChange={control=>s.edit({control},'control')}/></Row>
    <Row label={density}><div className="choice"><Segments label={density} value={d.density} values={densities}
        onChange={density=>s.edit({density})}/></div></Row>
    <Row label={shadow}><Switch label={shadow} isLabelHidden value={d.shadows} onChange={shadows=>s.edit({shadows})}/></Row>
  </div>
}

function Checks({studio:s}:{studio:Studio}){
  const {t}=useSerein()
  const label={...useLabels(),positive:t('成功','Success'),negative:t('错误','Error'),warning:t('警告','Warning')}
  return <div className="contrast-grid">
    {s.checks.filter(r=>r.scheme===s.scheme).sort((a,b)=>Number(a.pass)-Number(b.pass))
      .map(({scheme,foreground,background,min,ratio,pass,ink,surface,edit})=>{
      return <button type="button" key={foreground+background} className="contrast-item" data-pass={pass}
        onClick={()=>s.reveal(scheme,edit)}>
        <span className="aa" aria-hidden="true" style={{background:surface,color:ink}}>
          {foreground==='field'?<span className="outline-sample"/>:'Aa'}
        </span>
        <span><strong>{label[foreground]} · {label[background]}</strong>
          <small>{ratio.toFixed(2)}∶1　{t('目标','Target')} {min}∶1</small></span>
        {pass?<CircleCheck aria-label={t('通过','Pass')}/>:<CircleAlert aria-label={t('建议调整','Review')}/>}
      </button>
    })}
  </div>
}

export function ThemeEditor({studio:s}:{studio:Studio}){
  const {t,theme}=useNames()
  const labels=useLabels()
  const [field,inspect]=useState(false)
  const first=s.invalid[0]
  useEffect(()=>{
    function key(e:KeyboardEvent){
      if(e.isComposing||e.defaultPrevented||!(e.ctrlKey||e.metaKey)||e.altKey)return
      if(document.querySelector('dialog[open],[role=listbox]')||e.target instanceof Element&&e.target.closest('input,textarea,[contenteditable=true]'))return
      const k=e.key.toLowerCase()
      if(k==='z'||k==='y'){e.preventDefault();if(k==='y'||e.shiftKey)s.redo();else s.undo()}
    }
    window.addEventListener('keydown',key)
    return ()=>window.removeEventListener('keydown',key)
  },[s])
  const notice=s.warnings.length
  const source=s.origin.colors?'custom':s.origin.theme
  const options:{label:string;value:string}[]=themes.map(({id})=>({value:id as string,label:theme(id)}))
  if(s.origin.colors)options.unshift({value:'custom',label:t('自定义主题','Custom theme')})
  const before=s.warnings[0]
  return <div className="theme-studio">
    <div className="studio-bar">
      <div className="base-select"><span>{t('起始主题','Start with')}</span>
        <Selector isLabelHidden label={t('起始主题','Start with')} value={source} options={options} onChange={v=>{
          const item=themes.find(p=>p.id===v)
          if(item&&item.id!==source)s.base({...s.origin,theme:item.id,colors:undefined})
        }}/>
      </div>
      <div className="studio-bar-end">
        <Segments label={t('预览模式','Preview mode')} values={{light:t('浅色','Light'),dark:t('深色','Dark')}}
          icons={{light:<Sun/>,dark:<Moon/>}} value={s.scheme} onChange={s.modeTo}/>
        <span className="tool-line"/>
        <IconButton variant="ghost" label={t('撤销','Undo')} tooltip="Ctrl Z" icon={<Undo2/>} isDisabled={!s.past} onClick={s.undo}/>
        <IconButton variant="ghost" label={t('重做','Redo')} tooltip="Ctrl Y" icon={<Redo2/>} isDisabled={!s.future} onClick={s.redo}/>
        <IconButton variant="ghost" label={t('还原草稿','Revert draft')} icon={<RotateCcw/>} isDisabled={!s.dirty} onClick={s.reset}/>
      </div>
    </div>
    {s.error&&!first&&<div className="editor-error" role="alert">
      <span>{s.error}</span>
      <IconButton variant="ghost" label={t('关闭提示','Dismiss error')} icon={<X/>} onClick={()=>s.report('')}/>
    </div>}
    <Comparison studio={s} field={field&&s.pane==='colors'}/>
    <div className="studio-bar">
      <div className="studio-tabs">
        <Segments<Pane> label={t('调校项目','Adjust')} value={s.pane} onChange={s.choose} values={{
          colors:t('颜色','Colors'),shape:t('尺寸','Sizing'),checks:t('对比度','Contrast')}}/>
      </div>
      {first?<button type="button" className="checks-link invalid" onClick={()=>s.reveal(first.scheme,first.key)}>
        <CircleAlert/><span role="alert">{labels[first.key]+t('需填写 6 位色值',' needs 6 hex digits')}</span>
      </button>:<button type="button" className={'checks-link '+(notice?'review':'')} onClick={()=>{
        if(before)s.modeTo(before.scheme)
        s.choose('checks')
      }}>
        {notice?<CircleAlert/>:<CircleCheck/>}
        {notice?t(notice+' / '+s.checks.length+' 组对比度偏低',notice+' of '+s.checks.length+' pairs need review'):t('已检查的 '+s.checks.length+' 组配色达标',s.checks.length+' checked pairs pass')}
      </button>}
    </div>
    {s.pane==='colors'?<Colors studio={s} inspect={inspect}/>:s.pane==='shape'?<Geometry studio={s}/>:<Checks studio={s}/>}
  </div>
}
