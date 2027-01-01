import {scenario,eq} from './support.mjs'

await scenario('Appearance · moving selection follows the current scheme in both directions',async({page,pick})=>{
  const radio=name=>page.getByRole('radio',{name,exact:true})
  const settled=scheme=>page.waitForFunction(mode=>{
    const track=document.querySelector('.mode-picker [role=radiogroup]')
    return document.documentElement.dataset.scheme===mode && track &&
      getComputedStyle(track,'::before').visibility==='hidden' &&
      document.getAnimations().every(a=>!a.effect?.pseudoElement?.startsWith('::view-transition'))
  },scheme,{polling:25})
  await page.emulateMedia({reducedMotion:'no-preference',forcedColors:'none'})
  await pick('浅色')
  await settled('light')
  const samples=await radio('深色').evaluateHandle(button=>{
    const track=button.closest('[role=radiogroup]')
    const paints=[]
    // Observe the handoff itself. A screenshot after the slide misses stale paint.
    const observer=new MutationObserver(()=>{
      for(const part of ['::before','::after']){
        const style=getComputedStyle(track,part)
        if(style.visibility==='visible' && Number(style.opacity)>0)
          paints.push([document.documentElement.dataset.scheme,style.backgroundColor])
      }
    })
    observer.observe(document.documentElement,{attributes:true,attributeFilter:['data-scheme']})
    observer.observe(track,{attributes:true,attributeFilter:['style']})
    return {paints,observer}
  })
  const selectedPaint=button=>button.evaluate(el=>getComputedStyle(el).backgroundColor)
  const light=await selectedPaint(radio('浅色'))
  await radio('深色').click()
  await settled('dark')
  const dark=await selectedPaint(radio('深色'))
  await radio('浅色').click()
  await settled('light')
  const paints=await samples.evaluate(({paints,observer})=>{observer.disconnect();return paints})
  for(const scheme of ['dark','light'])eq(paints.some(([m])=>m===scheme),true,scheme+' slide sampled')
  for(const [mode,color] of paints)eq(color,mode==='dark'?dark:light,mode+' selection surface')
})