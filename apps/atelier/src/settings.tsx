import { version } from '../package.json'
import { useState } from 'react'
import { Moon, Sun, Monitor, PanelLeft, RotateCcw, Search } from 'lucide-react'
import { Button, Range, Row, Segments, Switch } from '@serein/ui'
import { SettingsCenter } from '@serein/layouts'
import type { Mode } from '@serein/tokens'
import type { CloseAction } from '@serein/electron/bridge'
import type { State } from './state'
import { useNames } from './locale'
import mark from '../assets/brand/app.svg'

const host=window.serein
let tray=host?.tray==='shown'
let action=host?.closeAction??'quit'
function TrayOption(){
  const {t}=useNames()
  const [visible,show]=useState(tray)
  const [choice,choose]=useState<CloseAction>(action)
  const [pending,wait]=useState(false)
  const [error,fail]=useState(false)
  if(!host?.setTray||!host.setCloseAction)return null
  async function change(enabled:boolean|CloseAction){
    if(pending||!host?.setTray||!host.setCloseAction)return
    wait(true)
    try{
      if(typeof enabled==='boolean'){
        tray=await host.setTray(enabled)
        show(tray)
        if(!tray){action='quit';choose(action)}
        fail(tray!==enabled)
      }else{
        action=await host.setCloseAction(enabled)
        choose(action)
        fail(action!==enabled)
      }
    }catch{fail(true)}
    finally{wait(false)}
  }
  const label=t('显示托盘图标','Show tray icon')
  const onClose=t('关闭窗口时','When closing')
  return <>
    <Row label={label}><Switch label={label} isLabelHidden isDisabled={pending} value={visible} onChange={change}/></Row>
    {visible&&<Row label={onClose}><div className="choice wide">
      <Segments<CloseAction> label={onClose} values={{quit:t('退出','Quit'),tray:t('收至托盘','Keep in tray'),ask:t('询问','Ask')}}
        value={choice} onChange={change}/>
    </div></Row>}
    {error&&<p role="alert">{t('无法更新托盘偏好，请重试。','Could not update tray preferences. Try again.')}</p>}
  </>
}

export function Preferences({state,patch,chooseMode,reset,commands}:{
  state:State;patch:(v:Partial<State>)=>void;chooseMode:(mode:Mode)=>void;reset:()=>void;commands?:()=>void
}){
  const {t,modes}=useNames()
  const mode=t('明暗模式','Appearance'), expand=t('展开侧栏','Expanded sidebar'), width=t('侧栏宽度','Sidebar width')
  return <SettingsCenter sections={[
    {id:'general',title:t('常规','General'),content:<>
      <Row label={t('界面语言','Language')}><div className="choice wide">
        <Segments label={t('界面语言','Language')} values={{'zh-CN':'简体中文',en:'English'}}
          value={state.language} onChange={language=>patch({language})}/>
      </div></Row>
      <TrayOption/>
    </>},
    {id:'appearance',title:t('外观','Appearance'),content:<>
      <Row label={mode}><div className="choice wide"><Segments label={mode} values={modes}
        icons={{system:<Monitor/>,light:<Sun/>,dark:<Moon/>}} value={state.design.mode} onChange={chooseMode}/></div></Row>
      <Row label={expand} icon={<PanelLeft/>}><Switch label={expand} isLabelHidden value={!state.collapsed} onChange={v=>patch({collapsed:!v})}/></Row>
      <Row label={width}><Range label={width} min={168} max={320} value={state.rail} onChange={rail=>patch({rail})}/></Row>
      <Row label={t('工作台外观','Workspace appearance')}><Button label={t('恢复默认','Reset')} icon={<RotateCcw/>} onClick={reset}/></Row>
    </>},
    {id:'keys',title:t('快捷键','Shortcuts'),enabled:!!commands,content:<>
      <Row label={t('命令面板','Command palette')}><Button icon={<Search/>} label={t('查找命令','Find command')} endContent={<kbd>Ctrl K</kbd>} onClick={commands}/></Row>
      <Row label={t('切换侧栏','Toggle sidebar')}><kbd>Ctrl B</kbd></Row>
      <Row label={t('打开设置','Open settings')}><kbd>Ctrl ,</kbd></Row>
    </>},
    {id:'about',title:t('关于','About'),plain:true,content:<div className="surface about"><img alt="" src={mark}/>
      <div><h3>Serein Atelier</h3><p className="subtle">{version} · {t('设计工具','Design tools')}</p></div></div>},
  ]}/>
}
