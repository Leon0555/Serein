import {start,report,kind,key,timeout,pass,out} from './launch.mjs'
import { writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
async function verify() {
  const {page, pages, stop}=await start()
  const button=name=>page.getByRole('button',{name,exact:true})
  const pick=name=>page.getByText(name,{exact:true}).first().click()
  const dialog=page.getByRole('dialog')
  const heading=name=>page.getByRole('heading',{level:1,name,exact:true}).waitFor()
  const nav=async name=>{await button(name).click();await heading(name)}
  const snap=async label=>{
    await page.mouse.move(300,32)
    await page.evaluate(async()=>{await document.fonts.ready;await Promise.all([...document.images].map(i=>i.decode().catch(()=>null)))})
    await sleep(500)
    const metrics=await page.evaluate(()=>{
      const selectors=['.shell','.shell aside','.brand','h1','.themes','.palette','.tuning-rows','.stage','.sheet','dialog[open]']
      const rects = Object.fromEntries(selectors.map(s=>[s,document.querySelector(s)]) .filter(([,e])=>e).map(([s,e])=>{
        const {x,y,width,height}=e.getBoundingClientRect()
        return [s,[x,y,width,height].map(v=>Math.round(v*100)/100)]
      }))
      const root=document.documentElement
      const css=getComputedStyle(document.querySelector('.shell'))
      return {rects,viewport:[innerWidth,innerHeight,devicePixelRatio],accent:css.getPropertyValue('--accent'),frame:css.borderRadius,
        theme:root.dataset.palette,mode:root.dataset.scheme,overflow:root.scrollWidth-innerWidth}
    })
    assert.equal(metrics.overflow,0)
    report.images[label]=metrics
    await page.screenshot({path:join(out,label+'.png'),animations:'disabled',scale:'css'})
  }
  try {
    await heading('工作台')
    report.webview=await page.evaluate(()=>navigator.userAgent)
    report.initial=await page.evaluate(()=>[window.serein?.role,window.serein?.edge,document.documentElement.dataset.palette])
    assert.deepEqual(report.initial,['main','18','sunset'])
    pass('shared workbench and 18 px preference')
    for(const [mode,name] of [['light','浅色'],['dark','深色']]) {
      await pick(name)
      await page.waitForFunction(m=>document.documentElement.dataset.scheme===m,mode)
      for (const [id,title] of Object.entries({sunset:'落日',ocean:'海洋',turquoise:'松石',iris:'鸢尾',nocturne:'夜幕'})) {
        await page.getByRole('radio',{name:title,exact:true}).click()
        await page.waitForFunction(theme=>document.documentElement.dataset.palette===theme,id)
        if(id==='sunset'||id==='ocean')await snap(mode+'-'+id)
      }
    }
    pass('five themes × light and dark')
    await page.getByRole('radio',{name:'海洋',exact:true}).click()
    await button('保存预设').click()
    await dialog.waitFor()
    await snap('dialog')
    await page.keyboard.press('Tab')
    assert(await page.evaluate(()=>!!document.activeElement.closest('dialog')))
    await page.keyboard.press('Escape')
    await dialog.waitFor({state:'hidden'})
    await page.waitForFunction(()=>document.activeElement?.textContent.includes('保存预设'))
    pass('dialog containment, Esc, focus return')
    await button('保存预设').click()
    await dialog.locator('input').fill('Atelier Lab')
    await button('保存').click()
    await dialog.waitFor({state:'hidden'})
    await page.waitForFunction(k=>JSON.parse(localStorage.getItem(k)).presets[0]?.name==='Atelier Lab',key)
    await page.keyboard.press('Control+b')
    await page.waitForFunction(()=>!!document.querySelector('.shell.collapsed'))
    await page.keyboard.press('Control+b')
    await page.waitForFunction(()=>!document.querySelector('.shell.collapsed'))
    pass('preset save and Ctrl+B')
    for(const item of ['组件库','布局示例','动效实验室','主题编辑','工作台']) await nav(item)
    pass('component, layout, motion, theme editor and back')
    await page.keyboard.press('Control+k')
    await dialog.waitFor()
    await page.keyboard.type('window')
    await page.keyboard.press('Enter')
    await button('独立预览').waitFor()
    await snap('window')
    report.window=await page.evaluate(()=>document.querySelector('main')?.innerText.slice(-215))
    if (kind==='tauri' && report.images.window.frame==='18px') {
      for (const [name,radius] of [['16 px','16px'],['20 px','20px'],['系统原生','0px'],['18 px','18px']]) {
        await button(name).click()
        await page.waitForFunction(r=>getComputedStyle(document.querySelector('.shell')).borderRadius===r,radius)
        await sleep(240)
      }
      const zoom=page.locator('#lab-caption [data-action=maximize]')
      await zoom.click()
      await page.waitForFunction(()=>document.querySelector('#lab-caption [data-action=maximize]').title==='还原'&&getComputedStyle(document.querySelector('.shell')).borderRadius==='0px')
      await zoom.click()
      await page.waitForFunction(()=>document.querySelector('#lab-caption [data-action=maximize]').title==='最大化'&&getComputedStyle(document.querySelector('.shell')).borderRadius==='18px')
      pass('16/20/system/18 px switching, maximize and restore through caption')
    }
    await button('独立预览').click()
    const preview=await timeout(()=>pages().find(p=>p!==page&&!p.isClosed()))
    await preview.getByText('整理文件',{exact:true}).waitFor({timeout:8000})
    assert.deepEqual(await preview.evaluate(()=>[window.serein.role,!!window.serein.saveText,!!window.serein.preview]),['preview',false,false])
    await page.evaluate(()=>window.serein.preview())
    await sleep(350)
    assert.equal(pages().filter(p=>!p.isClosed()).length,2)
    await page.bringToFront()
    await nav('工作台')
    await page.getByRole('radio',{name:'鸢尾',exact:true}).click()
    await preview.waitForFunction(()=>document.documentElement.dataset.palette==='iris',null,{timeout:5000})
    await page.keyboard.press('Control+,')
    await pick('English')
    await preview.getByText('Organize files',{exact:true}).waitFor({timeout:5000})
    pass('Ctrl+K, single preview, live theme and language sync, Ctrl+,')
    const validation=await page.evaluate(async()=>[
      await window.serein.saveText('lab','exe','invalid'),
      await window.serein.saveText('lab','json',' '.repeat(8193))
    ]).catch(()=>null)
    assert.deepEqual(validation,['error','error'])
    pass('reject invalid and oversized exports without writing files')
  } finally {await stop()}
  const next=await start()
  try {
    const s=await next.page.evaluate(k=>JSON.parse(localStorage.getItem(k)),key)
    assert.deepEqual([s.language,s.design.theme,s.design.mode,s.presets[0]?.name],['en','iris','dark','Atelier Lab'])
    assert.equal(next.pages().length,1)
    pass('clean restart and persisted preferences')
    assert.deepEqual(report.errors,[])
  } finally {await next.stop()}
}
try { await verify(); report.finished=true }
catch(e) {report.failure=String(e).slice(0,400);throw e}
finally {writeFileSync(join(out,'report.json'),JSON.stringify(report,null,2)+'\n')}
