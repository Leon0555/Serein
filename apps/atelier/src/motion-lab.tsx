import { useLayoutEffect, useState } from 'react'
import { Bookmark, Check, CirclePlay, Image, RefreshCcw, RotateCcw, X } from 'lucide-react'
import { decodeMotion, encodeMotion, limits, motionSettings, recipeDefaults, useAnimate, type MotionRecipe, type Parameter } from '@serein/motion'
import { Button, IconButton, Range, Row, Segments, Switch, useSerein, type Notice } from '@serein/ui'
import { Exchange } from './exchange'
import { Scene } from './controls'
import { useNames } from './locale'
import mark from '../assets/brand/app.svg'

type Demo=MotionRecipe['target']
type Cue={sequence:number;on:boolean}
const idle={sequence:0,on:false}

function Player({recipe:r,cue,play}:{recipe:MotionRecipe;cue:Cue;play:(on:boolean)=>void}){
  const {design,t,reduce}=useSerein()
  const [scope,animate]=useAnimate<HTMLDivElement>()
  const {on,sequence}=cue
  const {off,transition,scale,travel}=motionSettings(r,reduce||design.motion==='off')
  const direction=on?1:-1
  const end=r.target==='mark'?(on?r.travel:0)+'%':r.target==='nav'?(on?'50%':'0%'):'0%'
  useLayoutEffect(()=>{
    const element=scope.current?.querySelector<HTMLElement>('[data-move]')
    if(!element)return
    if(off||!sequence){
      // Cancelling a WAAPI tween can leave the first keyframe inline.
      // Explicitly put the control at its actual resting state, including reset.
      element.style.removeProperty('transform')
      if(r.target==='mark'||r.target==='nav')element.style.left=end
      return
    }
    const animation=r.target==='mark'?
      animate(element,{left:[(on?r.travel-travel*100:travel*100)+'%',end],scale:[scale,1]},transition):
      r.target==='nav'?animate(element,{left:[((on?50:0)-direction*50*travel)+'%',end],scale:[scale,1]},transition):
      r.target==='page'?animate(element,{x:[direction*52*travel,0],scale:[scale,1]},transition):
      animate(element,{y:[(r.target==='button'?5:9)*travel,0],scale:[scale,1]},transition)
    return ()=>animation.complete()
  },[r,sequence,on,off,scope,animate,scale,travel,end,direction])
  const current=t('最近','Recent'),saved=t('收藏','Favorites')
  return <div ref={scope} className="stage lab" data-demo={r.target} data-replay={sequence} data-playback={off?'off':r.mode}>
    {r.target==='mark'?<div className="track">
      <img data-move="" alt={t('落霞图标','Serein mark')} draggable={false} src={mark} style={{left:end}}/>
    </div>:r.target==='button'?<div data-move="">
      <Button label={on?t('已收藏','Saved'):t('收藏','Save')} icon={on?<Check/>:<Bookmark/>}
        variant="primary" size="lg" onClick={()=>play(!on)}/>
    </div>:r.target==='switch'?<div data-move="" className="surface demo-switch">
      <Row label={t('自动同步','Auto-sync')}><Switch label={t('自动同步','Auto-sync')} isLabelHidden value={on} onChange={play}/></Row>
    </div>:r.target==='nav'?<div className="demo-nav">
      <i data-move="" aria-hidden="true" style={{left:end}}/>
      <button type="button" aria-pressed={!on} onClick={()=>play(false)}><Image/>{current}</button>
      <button type="button" aria-pressed={on} onClick={()=>play(true)}><Bookmark/>{saved}</button>
    </div>:<button data-move="" type="button" className="demo-page" onClick={()=>play(!on)}>
      <span className="painting"><Scene id={on?'ocean':'sunset'}/></span>
      <span><strong>{on?t('沿海之旅','Coastal journey'):t('落日余晖','Evening glow')}</strong>
        <span className="subtle">{on?t('第 2 页','Page 2'):t('第 1 页','Page 1')}</span></span>
    </button>}
  </div>
}

export function MotionLab({notify}:{notify:Notice}){
  const {t,motions}=useNames()
  const {design,reduce}=useSerein()
  const [r,configure]=useState<MotionRecipe>({...recipeDefaults,mode:design.motion})
  const [cue,seek]=useState<Cue>(idle)
  const [error,report]=useState('')
  const targets:Record<Demo,string>={mark:t('徽标','Mark'),button:t('按钮','Button'),switch:t('开关','Switch'),nav:t('导航','Navigation'),page:t('转场','Page')}
  const fields:Record<Parameter,string>={
    duration:r.mode==='lively'?t('基准时长','Base duration'):t('时长','Duration'),stiffness:t('刚度','Stiffness'),
    damping:t('阻尼','Damping'),scale:t('起始缩放','Start scale'),travel:t('位移幅度','Travel'),
  }
  const play=(on:boolean)=>seek(v=>({sequence:v.sequence+1,on}))
  const patch=(delta:Partial<MotionRecipe>)=>{report('');configure(v=>({...v,...delta}))}
  const choose=(target:Demo)=>{patch({target});seek(idle)}
  const reset=()=>{patch({...recipeDefaults,target:r.target,mode:design.motion});seek(idle)}
  const speed=t('播放速度','Speed'),mode=t('动效','Motion')
  const locked=reduce||design.motion==='off'
  const off=locked||r.mode==='off'
  const slider=(key:Parameter)=>{
    const [min,max,step]=limits[key],label=fields[key]
    return <Row key={key} label={label}>
      <Range label={label} min={min} max={max} step={step} value={r[key]}
        onChange={v=>patch({[key]:v})} unit={key==='duration'?'ms':['scale','travel'].includes(key)?'%':''}/>
    </Row>
  }
  return <div className="content-block lab-space">
    <div className="studio-bar">
      <div className="demo-toggles"><Segments<Demo> label={t('预览对象','Preview target')} value={r.target}
        values={targets} onChange={choose}/></div>
      <div className="actions"><Exchange kind="motion" source={()=>encodeMotion(r)} parse={decodeMotion} report={report} notify={notify}
        receive={value=>{configure(value);seek(idle);notify(t('已载入动效参数','Motion settings imported'))}}/></div>
    </div>
    {error&&<div className="editor-error" role="alert"><span>{error}</span>
      <IconButton variant="ghost" label={t('关闭提示','Dismiss error')} icon={<X/>} onClick={()=>report('')}/></div>}
    <Player recipe={r} cue={cue} play={play}/>
    <div className="studio-bar player-bar">
      {!off?<div className="play-speeds"><Segments label={speed} value={String(r.speed)+'×'}
          values={{'0.25×':'0.25×','0.5×':'0.5×','1×':'1×','2×':'2×'}} onChange={v=>patch({speed:Number.parseFloat(v) as MotionRecipe['speed']})}/></div>:
        <span className="subtle">{reduce?t('系统要求减少动态效果，直接显示终点。','System reduced motion is on.'):
          locked?t('工作台动效已关闭，直接显示终点。','Workbench motion is off.'):t('直接显示终点。','Transitions are instant.')}</span>}
      <div className="actions">
        <Button icon={<RotateCcw/>} variant="ghost" label={t('重置预览','Reset preview')} onClick={reset}/>
        <Button icon={cue.sequence?<RefreshCcw/>:<CirclePlay/>} variant="primary"
          label={cue.sequence?t('重播','Replay'):t('播放','Play')} onClick={()=>play(r.target==='switch'?!cue.on:true)}/>
      </div>
    </div>
    <div className="motion-knobs">
      <div className="surface setting-list">
        <Row label={mode}><div className="choice"><Segments label={mode} value={r.mode} values={motions} onChange={mode=>patch({mode})}/></div></Row>
        {r.mode!=='off'&&slider('duration')}
        {r.mode==='lively'&&slider('stiffness')}
      </div>
      {r.mode!=='off'&&<div className="surface setting-list">
        {r.mode==='lively'&&slider('damping')}{slider('scale')}{slider('travel')}
      </div>}
    </div>
  </div>
}
