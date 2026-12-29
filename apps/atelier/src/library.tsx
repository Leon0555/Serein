import { ReorderList } from '@serein/layouts'
import { useId, useState } from 'react'
import { createPortal } from 'react-dom'
import { ArrowRight, ArrowUpRight, RotateCcw } from 'lucide-react'
import { Button, DesignPreview, Modal, Range, Row, Segments, Selector, Switch, Tab, TabList, TextInput, useSerein, type Notice } from '@serein/ui'
import { themes, type Design, type ThemeID, type Scheme } from '@serein/tokens'
import { useNames } from './locale'
import { Recipe, isRecipe } from './recipe'
import { StateSample } from './states'
import { Usage, q, sample, uiImport, useStateImport, iconImport } from './usage'

type View='single'|'scheme'|'theme'
type Sample={design:Design;scheme:Scheme}
type Size='sm'|'md'|'lg'

export function Library({notify,actions}:{notify:Notice;actions:HTMLDivElement|null}){
  const {t,theme,en}=useNames()
  const {design,dark}=useSerein()
  const variants={primary:t('主要','Primary'),secondary:t('次要','Secondary'),ghost:t('透明','Ghost'),
    destructive:t('危险','Danger'),text:t('文字','Text'),icon:t('图标','Icon')}
  const normal=t('继续','Continue')
  const [variant,setVariant]=useState<keyof typeof variants>('primary')
  const [caption,setCaption]=useState(normal)
  const [icon,toggleIcon]=useState(true)
  const [disabled,setDisabled]=useState(false)
  const [loading,setLoading]=useState(false)
  const [size,resize]=useState<Size>('md')
  const [view,compare]=useState<View>('single')
  const other:ThemeID=design.theme==='ocean'?'sunset':'ocean'
  const [palette,tone]=useState<ThemeID>(other)
  const [show,setShow]=useState(false)
  const [name,setName]=useState('')
  const [level,setLevel]=useState(60)
  const [checked,setChecked]=useState(true)
  const [choice,choose]=useState('mine')
  const group=useId()
  const [example,select]=useState('button')
  const samples={
    button:t('按钮','Button'), fields:t('表单','Form'), choice:t('选择','Choices'), backup:t('设置卡片','Settings'),
    recordFields:t('组合表单','Field groups'), schedule:t('日期时间','Date & time'), attachments:t('文件选择','Files'), filters:t('筛选记录','Filters'),
    reorder:t('手动排序','Reorder'), records:t('管理记录','Manage records'), tree:t('树形列表','Tree'), paging:t('分页','Pagination'), menu:t('操作菜单','Actions'),
    dialog:t('弹窗','Dialog'), decisions:t('确认与撤销','Confirm & undo'), progress:t('进度反馈','Progress'), states:t('页面状态','Page states'),
  }
  const [revision,restart]=useState(0)
  const reset=()=>{
    if(example==='button'){
      setVariant('primary');setCaption(normal);toggleIcon(true);setDisabled(false);setLoading(false)
      resize('md');compare('single');tone(other)
    }
    if(example==='fields'){setName('');setLevel(60);setChecked(true);choose('mine')}
    restart(i=>i+1)
  }
  const scheme=dark?'dark':'light'
  const previews:Sample[]=view==='single'?[{design,scheme}]:view==='scheme'?
    [{design,scheme:'light'},{design,scheme:'dark'}]:[{design,scheme},{design:{...design,theme:palette,colors:undefined},scheme}]
  const text=caption.trim()||normal
  const solo=variant==='icon'
  const style=solo?'ghost':variant
  const button=<Button label={text} variant={style} isIconOnly={solo} isDisabled={disabled} isLoading={loading} size={size}
    icon={icon||solo?<ArrowRight/>:undefined} onClick={()=>notify(t('已点击「'+text+'」','Clicked “'+text+'”'))}/>
  const code=sample((icon||solo?iconImport('ArrowRight'):'')+uiImport('Button, DesignPreview'),[
    '  const action = <Button',
    '    label={'+q(text)+'}',
    '    variant='+q(style)+' size='+q(size),
    icon||solo?'    icon={<ArrowRight />}':'',
    solo?'    isIconOnly':'',
    disabled?'    isDisabled':'',
    loading?'    isLoading':'',
    '    onClick={() => console.log('+q(text)+')}',
    '  />',
    '  return (<>',
    ...previews.map(p=>'    <DesignPreview scheme='+q(p.scheme)+'\n      design={'+q(p.design)+'}>\n      {action}\n    </DesignPreview>'),
    '  </>)',
  ].filter(Boolean).join('\n'))
  const tips={
    primary:t('突出当前任务的主要操作。','Emphasize the main action in this task.'),
    secondary:t('与主操作并列，提供另一个选择。','Offer a secondary choice alongside the main action.'),
    ghost:t('适合紧凑工具栏里的常用操作。','Use for frequent actions in a compact toolbar.'),
    destructive:t('仅用于删除或难以撤销的操作。','Reserve for destructive actions that are difficult to undo.'),
    text:t('轻量的辅助操作，适合放在相关内容旁。','Place a quiet action next to the related content.'),
    icon:t('图标按钮仍需提供清晰的无障碍名称。','Give icon-only buttons a descriptive accessible name.'),
  }
  const hint=loading?t('正在处理时，按钮会阻止重复点击。','Repeated clicks are blocked while loading.'):
    disabled?t('禁用时无法触发操作，应让用户知道原因。','Explain why the action is unavailable.'):tips[variant]
  const fieldLabel=t('名称','Name'),placeholder=t('输入文件夹名称','Enter folder name')
  const place=t('保存位置','Location'),star=t('加入收藏','Add to favorites'),slider=t('滑块','Slider')
  const places=[{label:t('个人空间','Personal'),value:'mine'},{label:t('共享空间','Shared'),value:'shared'},{label:t('本地','Local'),value:'local'}]
  const fields=sample(useStateImport+uiImport('Range, Selector, Switch, TextInput'),[
    '  const [name, rename] = useState('+q(name)+')',
    '  const [path, move] = useState('+q(choice)+')',
    '  const [saved, save] = useState('+q(checked)+')',
    '  const [level, adjust] = useState('+level+')',
    '  return (<>',
    '    <TextInput label={'+q(fieldLabel)+'} value={name}',
    '      placeholder={'+q(placeholder)+'} onChange={rename} />',
    '    <Selector label={'+q(place)+'} value={path}',
    '      options={'+q(places)+'} onChange={move} />',
    '    <Switch label={'+q(star)+'} value={saved} onChange={save} />',
    '    <Range label={'+q(slider)+'} value={level} unit="%"',
    '      min={0} max={100} onChange={adjust} />',
    '  </>)',
  ].join('\n'))
  const open=t('打开弹窗','Open dialog'),title=t('弹窗预览','Dialog preview')
  const cancel=t('取消','Cancel'),ok=t('确定','Confirm')
  const copy=t('可以试试用键盘操作，关闭后焦点会回到刚才的按钮。','Try the keyboard. Closing this dialog returns focus to the opener.')
  const dialog=sample(useStateImport+iconImport('ArrowUpRight')+uiImport('Button, Modal'),[
    '  const [show, setShow] = useState(false)',
    '  const close = () => setShow(false)',
    '  return (<>',
    '    <Button label={'+q(open)+'} icon={<ArrowUpRight />}',
    '      onClick={() => setShow(true)} variant="primary" />',
    '    {show && <Modal title={'+q(title)+'} close={close}>',
    '      <p>{'+q(copy)+'}</p>',
    '      <div className="actions">',
    '        <Button label={'+q(cancel)+'} onClick={close} />',
    '        <Button label={'+q(ok)+'} variant="primary" onClick={close} />',
    '      </div>',
    '    </Modal>}',
    '  </>)',
  ].join('\n'))
  const sizeLabel=t('尺寸','Size')
  const vsLabel=t('对照主题','Compare with')
  const btnTitle=t('按钮样式','Button style')
  const inputLabel=solo?t('无障碍名称','Accessible name'):t('按钮文字','Button label')
  return <div className="content-block library">
    {actions&&example!=='dialog'&&createPortal(
      <Button variant="ghost" label={t('重置参数','Reset controls')} icon={<RotateCcw/>} onClick={reset}/>,actions)}
    <div className="library-tabs">
      <TabList role="tablist" aria-label={t('组件类型','Component')} overflow="visible" value={example} onChange={select}>
        {Object.entries(samples).map(([value,label])=><Tab key={value} id={group+'-tab-'+value}
          panelId={group+'-panel-'+value} value={value} label={label}/>)}
      </TabList>
    </div>
    {Object.keys(samples).filter(key=>key!==example).map(key=>
      <div key={key} role="tabpanel" id={group+'-panel-'+key} aria-labelledby={group+'-tab-'+key} hidden/>)}
    <div role="tabpanel" className="content-block" id={group+'-panel-'+example} aria-labelledby={group+'-tab-'+example}>
    {example==='reorder'?<OrderSample key={revision} notify={notify}/>:isRecipe(example)?<Recipe key={example+revision} name={example} notify={notify}/>:example==='states'?<StateSample key={revision} notify={notify}/>:example==='button'?<>
      <div className="specimens" data-paired={view!=='single'}>{previews.map((p,i)=>
        <DesignPreview key={i} design={p.design} scheme={p.scheme} className="button-preview">
          <div className="stage button-stage">
            <span className="specimen-name">{p.design.colors?t('自定义','Custom'):theme(p.design.theme)} · {p.scheme==='dark'?t('深色','Dark'):t('浅色','Light')}</span>
            {button}
          </div>
        </DesignPreview>)}
      </div>
      <div className="studio-bar">
        <div className="compare-controls"><Segments<View> label={t('预览方式','Preview')} value={view} onChange={compare}
          values={{single:t('当前','Current'),scheme:t('明暗对照','Light & dark'),theme:t('主题对照','Themes')}}/></div>
        {view==='theme'&&<div className="base-select"><span>{vsLabel}</span>
          <Selector value={palette} label={vsLabel} isLabelHidden onChange={v=>tone(v as ThemeID)}
            options={themes.map(({id})=>({value:id,label:theme(id)}))}/></div>}
      </div>
      <div className="inspect-grid">
        <div className="surface setting-list knobs">
          {en?<Row label={btnTitle}><div className="choice">
            <Selector label={btnTitle} isLabelHidden value={variant} onChange={value=>setVariant(value as keyof typeof variants)}
              options={Object.entries(variants).map(([value,label])=>({value,label}))}/>
          </div></Row>:<div className="style-picker"><Segments label={btnTitle} value={variant} values={variants} onChange={setVariant}/></div>}
          <Row label={sizeLabel}><div className="choice"><Segments<Size> label={sizeLabel} value={size}
            values={{sm:t('小','S'),md:t('中','M'),lg:t('大','L')}} onChange={resize}/></div></Row>
          <Row label={inputLabel}><div className="choice"><TextInput label={inputLabel} isLabelHidden value={caption}
            onChange={v=>setCaption(Array.from(v).slice(0,24).join(''))}/></div></Row>
          {!solo&&<Row label={t('显示图标','Show icon')}><Switch label={t('显示图标','Show icon')} isLabelHidden value={icon} onChange={toggleIcon}/></Row>}
          <Row label={t('加载中','Loading')}><Switch label={t('加载中','Loading')} isLabelHidden value={loading} onChange={setLoading}/></Row>
          <Row label={t('禁用','Disabled')}><Switch label={t('禁用','Disabled')} isLabelHidden value={disabled} onChange={setDisabled}/></Row>
        </div>
        <Usage code={code} tip={hint} notify={notify}/>
      </div>
    </>:example==='fields'?<div className="inspect-grid forms-case">
      <div className="content-block">
        <div className="stage demo-stage"><div className="sheet">
          <TextInput label={fieldLabel} placeholder={placeholder} value={name} onChange={setName}/>
          <Selector label={place} options={places} value={choice} onChange={choose}/>
          <Switch label={star} value={checked} onChange={setChecked}/>
        </div></div>
        <div className="surface setting-list"><Row label={slider}><Range label={slider} min={0} max={100} unit="%" value={level} onChange={setLevel}/></Row></div>
      </div>
      <Usage code={fields} tip={t('输入框、选项与滑块共用一份表单状态。','All form controls share the same state.')} notify={notify}/>
    </div>:<>
      <div className="stage demo-stage"><Button label={open} icon={<ArrowUpRight/>} onClick={()=>setShow(true)} variant="primary"/></div>
      <Usage code={dialog} tip={t('按 Esc 关闭弹窗，按 Tab 在弹窗内移动焦点。','Esc closes the dialog. Tab moves focus within it.')} notify={notify}/>
    </>}
    </div>
    {show&&<Modal title={title} close={()=>setShow(false)}>
      <p>{copy}</p>
      <div className="actions"><Button label={cancel} onClick={()=>setShow(false)}/><Button label={ok} variant="primary" onClick={()=>{setShow(false);notify(t('已确认','Confirmed'))}}/></div>
    </Modal>}
  </div>
}

function OrderSample({notify}:{notify:Notice}){
  const {t}=useSerein()
  const title=t('章节顺序','Chapter order')
  const names=[t('封面','Cover'),t('正文','Body'),t('附录','Appendix')]
  const [order,setOrder]=useState([0,1,2])
  const [before,remember]=useState<number[]>()
  const items=order.map(i=>({id:String(i),name:names[i]}))
  const code=sample(useStateImport+"import { ReorderList } from '@serein/layouts'",
    '  const [chapters, change] = useState([\n'+items.map(item=>'    '+q(item)+',').join('\n')+'\n  ])\n  return <ReorderList label='+q(title)+' items={chapters} onChange={change}/>')
  return <div className="inspect-grid">
    <section className="surface usage">
      <div className="usage-label"><h2>{title}</h2>
        <Button label={t('撤销排序','Undo reorder')} size="sm" variant="ghost" icon={<RotateCcw/>}
          isDisabled={!before} onClick={()=>{if(before)setOrder(before);remember(undefined)}}/></div>
      <ReorderList label={title} items={items} onChange={next=>{remember(order);setOrder(next.map(item=>Number(item.id)))}}/>
    </section>
    <Usage code={code} tip={t('拖动手柄或用上下箭头调整顺序。','Drag a handle or use the move buttons.')} notify={notify}/>
  </div>
}
