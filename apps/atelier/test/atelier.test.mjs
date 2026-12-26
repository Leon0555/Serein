import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { _electron } from 'playwright'
import executablePath from 'electron'

const directory = resolve(fileURLToPath(new URL('../',import.meta.url)))
const waitForUI = page => page.getByRole('heading',{name:'工作台',exact:true}).waitFor()
const state = page => page.evaluate(()=>JSON.parse(localStorage.getItem('serein.atelier.workspace.v1')))
const storageKey = 'serein.atelier.workspace.v1'
const errors = []

async function launch(profile){
  const app=await _electron.launch({executablePath,args:['--user-data-dir='+profile,directory],timeout:40000})
  const watch=p=>{
    p.setDefaultTimeout(4800)
    p.on('pageerror',e=>errors.push(e.message))
    p.on('request',r=>{if(!/^(file|data|blob):/.test(r.url()))errors.push('External request')})
  }
  app.on('window',watch)
  try {
    const page=await app.firstWindow({timeout:12000})
    if(!page.listenerCount('pageerror'))watch(page)
    await waitForUI(page)
    await page.waitForFunction(key=>!!localStorage.getItem(key),storageKey)
    assert.equal(await app.evaluate(({app})=>app.getPath('userData')),profile)
    return {app,page}
  } catch(error) {
    await app.close().catch(()=>{})
    throw error
  }
}
async function homeFits(page){
  await page.waitForTimeout(390)
  const result=await page.evaluate(()=>{
    const selector='.tuning,.stage,.page-head,.themes'
    const offscreen=[...document.querySelectorAll(selector)].filter(el=>{
      const r=el.getBoundingClientRect()
      return r.x<0 || r.right>innerWidth+.5 || r.bottom>innerHeight+.5
    }).map(el=>el.className)
    const overflow=[...document.querySelectorAll('.page *, aside .nav-text')].filter(el=>{
      const cs=getComputedStyle(el)
      return el.clientWidth>5 && el.scrollWidth>el.clientWidth+2 && cs.overflowX==='hidden' && cs.opacity!=='0'
    }).map(el=>el.classList[0])
    return {offscreen,overflow}
  })
  assert.deepEqual(result,{offscreen:[],overflow:[]})
}

test('Atelier · Windows Electron round trip',{skip:process.platform!=='win32',timeout:150000},async t=>{
  const dir=await mkdtemp(join(tmpdir(),'Serein-qa-'))
  const profile=join(dir,'profile')
  let {app,page}=await launch(profile)
  const button=name=>page.getByRole('button',{name,exact:true})
  const text=name=>page.getByText(name,{exact:true}).first()
  const radio=name=>page.getByRole('radio',{name,exact:true})
  const nav=async name=>{await button(name).click();await page.getByRole('heading',{name,exact:true}).waitFor()}
  const setSize=async (width,height)=>app.evaluate(({BrowserWindow},size)=>BrowserWindow.getAllWindows()[0].setSize(...size),[width,height])
  const shadowState=()=>app.evaluate(({BrowserWindow,BaseWindow,webContents})=>{
    const w=BrowserWindow.getAllWindows()[0]
    const children=w.getChildWindows()
    const layer=children[0]
    const origin=w.getContentBounds(), outer=layer?.getContentBounds()
    return {
      contents:webContents.getAllWebContents().length, windows:BaseWindow.getAllWindows().length,
      count:children.length, tiles:layer?.contentView.children.length, visible:layer?.isVisible(),
      focusable:layer?.isFocusable(), id:layer?.id,
      overhang:outer&&[origin.x-outer.x,origin.y-outer.y,
        outer.x+outer.width-origin.x-origin.width,outer.y+outer.height-origin.y-origin.height],
    }
  })
  const checkShadow=async()=>{
    const frame=await shadowState()
    assert.equal(frame.contents,1,'the shadow must not create a WebContents')
    assert.equal(frame.windows,2)
    assert.equal(frame.count,1)
    assert.equal(frame.tiles,8)
    assert.equal(frame.visible,true)
    assert.equal(frame.focusable,false)
    assert.ok(frame.overhang.every(edge=>Math.abs(edge-60)<=2),JSON.stringify(frame))
    return frame.id
  }
  try{
    await t.test('Default appearance, isolated renderer and OS title buttons',async()=>{
      const s=await state(page)
      assert.equal(s.design.theme,'sunset')
      assert.equal(s.design.mode,'system')
      assert.equal(s.edge,'18')
      assert.equal(await page.evaluate(()=>typeof window.require),'undefined')
      assert.equal(await page.evaluate(()=>navigator.windowControlsOverlay.visible),true)
      assert.equal(await page.locator('.palette').count(),5)
      assert.equal(await page.evaluate(()=>getComputedStyle(document.querySelector('.shell')).borderRadius),'18px')
      await homeFits(page)
    })
    await t.test('Density, corner sliders and shadows reach the live Astryx example',async()=>{
      const sample=()=>page.evaluate(()=>{
        const card=document.querySelector('.sheet')
        const control=card.querySelector('.astryx-button')
        return [getComputedStyle(card).borderRadius,getComputedStyle(control).borderRadius,
          card.offsetHeight,getComputedStyle(card).boxShadow]
      })
      const original=await sample()
      const initialSize=await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].getSize())
      async function measure(label, density) {
        await text(label).click()
        await page.waitForFunction(value=>document.documentElement.dataset.density===value,density)
        return (await sample())[2]
      }
      // Smaller screens use two separate height breakpoints. Exercise both even on large monitors.
      for (const [width,height] of [[1200,800],[1024,728],[900,600]]) {
        await setSize(width,height)
        await page.waitForFunction(([w,h])=>Math.abs(innerWidth-w)<=1 && Math.abs(innerHeight-h)<=1,[width,height])
        await page.evaluate(()=>document.fonts.ready.then(()=>true))
        const standard=(await sample())[2]
        const compact=await measure('紧凑','compact')
        const roomy=await measure('舒适','relaxed')
        assert.ok(standard-compact>=6 && roomy-standard>=6,JSON.stringify({width,height,compact,standard,roomy}))
        await homeFits(page)
        assert.equal(await measure('标准','standard'),standard)
      }
      await setSize(...initialSize)
      await page.waitForFunction(([w,h])=>Math.abs(innerWidth-w)<=1 && Math.abs(innerHeight-h)<=1,initialSize)
      await page.getByRole('slider',{name:'卡片圆角'}).press('End')
      await page.getByRole('slider',{name:'控件圆角'}).press('End')
      assert.deepEqual((await sample()).slice(0,2),['24px','16px'])
      await page.getByRole('switch',{name:'卡片阴影'}).click()
      await page.waitForFunction(()=>getComputedStyle(document.querySelector('.sheet')).boxShadow==='none')
      await button('恢复默认').click()
      await page.waitForTimeout(390)
      assert.deepEqual((await sample()).slice(0,3),original.slice(0,3))
    })
    await t.test('Rapid navigation and mode changes settle on the last requested view',async()=>{
      for (const name of ['组件库','动效实验室','我的预设','工作台','设置','工作台'])await button(name).click()
      await waitForUI(page)
      for (const mode of ['深色','浅色','深色','浅色'])await text(mode).click()
      await page.waitForTimeout(600)
      assert.equal(await page.locator('html').getAttribute('data-scheme'),'light')
      assert.equal(await page.locator('nav [aria-current=page]').count(),1)
      assert.equal(await page.locator('.page').count(),1)
      await text('跟随系统').click()
    })
    await t.test('Five palettes, two modes, automatic appearance and reduced motion',async()=>{
      const icon=await page.locator('.brand img').getAttribute('src')
      const colors=new Set()
      for(const mode of ['深色','浅色']){
        await text(mode).click()
        await page.waitForFunction(v=>document.documentElement.dataset.scheme===v,mode==='深色'?'dark':'light')
        await page.waitForTimeout(530)
        for(const [name,id] of [['落日','sunset'],['海洋','ocean'],['松石','turquoise'],['鸢尾','iris'],['夜幕','nocturne']]){
          await radio(name).click()
          await page.waitForFunction(v=>document.documentElement.dataset.palette===v,id)
          assert.equal(await page.locator('.brand img').getAttribute('src'),icon)
          colors.add(await page.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue('--accent')))
        }
      }
      assert.equal(colors.size,10)
      await text('跟随系统').click()
      await page.emulateMedia({colorScheme:'dark',reducedMotion:'reduce'})
      await page.waitForFunction(()=>document.documentElement.dataset.scheme==='dark' && document.documentElement.dataset.motion==='off')
      await page.emulateMedia({colorScheme:'light',reducedMotion:'no-preference'})
      await page.waitForFunction(()=>document.documentElement.dataset.scheme==='light' && document.documentElement.dataset.motion==='lively')
      await radio('落日').focus();await page.keyboard.press('ArrowRight')
      assert.equal(await radio('海洋').getAttribute('aria-checked'),'true')
    })
    await t.test('Sidebar preference, keyboard width and compact window',async()=>{
      await page.getByRole('separator',{name:'侧栏宽度'}).press('ArrowRight')
      await page.waitForFunction(key=>JSON.parse(localStorage.getItem(key)).rail===208,storageKey)
      await button('收起侧栏').click()
      await page.waitForTimeout(350);await button('展开侧栏').click()
      await setSize(900,600);await homeFits(page)
      assert.equal(await page.locator('.collapsed').count(),1)
      assert.equal((await state(page)).collapsed,false)
      await setSize(1200,800);await homeFits(page)
      assert.equal(await page.locator('.collapsed').count(),0)
    })
    await t.test('Preset modal, focus, recovery, duplicate protection and reversible removal',async()=>{
      const main=page.locator('.stage')
      const before=await main.boundingBox()
      await button('保存预设').click()
      await page.getByRole('dialog').waitFor()
      await page.waitForTimeout(330)
      assert.deepEqual(await main.boundingBox(),before)
      for(let i=0;i<6;i++){
        await page.keyboard.press('Tab')
        assert.ok(await page.evaluate(()=>!!document.activeElement?.closest('dialog')))
      }
      await page.keyboard.press('Escape')
      await page.getByRole('dialog').waitFor({state:'hidden'})
      await page.waitForTimeout(120)
      assert.ok(await button('保存预设').evaluate(el=>el===document.activeElement))
      await button('保存预设').click()
      await button('关闭弹窗').click()
      await button('保存预设').click()
      await page.getByRole('dialog').locator('input').fill('夏日海风')
      await button('保存').click()
      await page.getByRole('dialog').waitFor({state:'hidden'})
      await button('保存预设').click()
      await page.getByRole('dialog').locator('input').fill('夏日海风')
      assert.ok(await button('保存').isDisabled())
      await button('取消').click()
      await button('放弃修改').click()
      await radio('落日').click();await nav('我的预设')
      await button('删除预设 夏日海风').click()
      await button('撤销').click()
      await button('应用预设 夏日海风').click()
      await waitForUI(page)
      assert.equal(await radio('海洋').getAttribute('aria-checked'),'true')
    })
    await t.test('Preview, copy and export, only using temporary destinations',async()=>{
      const permissions=await page.evaluate(()=>Promise.all(['clipboard-write','clipboard-read'].map(async name=>
        (await navigator.permissions.query({name})).state)))
      assert.deepEqual(permissions,['granted','denied'])
      await page.evaluate(()=>{Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async v=>{window.qaCopy=v}}})})
      await button('复制').click()
      assert.ok((await page.evaluate(()=>window.qaCopy)).includes('--serein-accent: #1A60BD'))
      await button('预览代码').click()
      assert.match(await page.locator('pre').innerText(),/serein-card-radius/)
      await page.keyboard.press('Escape')
      await page.locator('.export-form input').fill('testing')
      const installDialog=(file)=>app.evaluate(({dialog},filePath)=>{
        dialog.showSaveDialog=async()=>filePath?{canceled:false,filePath}:{canceled:true}
      },file)
      const css=join(dir,'testing.css')
      await installDialog(css)
      await button('导出').click()
      await text('已导出 CSS 文件').waitFor()
      assert.match(await readFile(css,'utf8'),/serein-.*radius/)
      await text('CSS 变量').click();await text('主题预设 JSON').click()
      const json=join(dir,'testing.json')
      await installDialog(json);await button('导出').click()
      await text('已导出 JSON 文件').waitFor()
      assert.equal(JSON.parse(await readFile(json,'utf8')).theme,'ocean')
      await installDialog(null);await button('导出').click()
      await page.waitForFunction(()=>!document.querySelector('[aria-busy=true]'))
    })
    await t.test('Real component controls and motion replay',async()=>{
      await nav('组件库')
      await text('次要').click();await button('继续').click()
      await text('已点击「继续」').waitFor()
      await text('表单').click();await page.getByPlaceholder('输入文件夹名称').fill('调色板')
      await text('弹窗').click();await button('打开弹窗').click()
      await button('确定').click()
      await nav('动效实验室')
      await text('0.5×').click()
      await button('播放').click()
      await page.waitForFunction(()=>{
        const track=document.querySelector('.track')
        return track.querySelector('img').getBoundingClientRect().left>track.getBoundingClientRect().left+track.offsetWidth*.65
      })
      await button('重置预览').click()
    })
    await t.test('Optional tray icon remains available during navigation and is released',async()=>{
      await app.evaluate(({Tray})=>{
        const original=Tray.prototype.setToolTip
        Tray.prototype.setToolTip=function(value){
          globalThis.qaTray=this
          Tray.prototype.setToolTip=original
          return original.call(this,value)
        }
      })
      await nav('设置')
      const toggle=page.getByRole('switch',{name:'显示托盘图标'})
      assert.equal(await toggle.isChecked(),false)
      await toggle.click()
      await page.waitForFunction(()=>document.querySelectorAll('[role=switch]:checked').length===2)
      await nav('工作台');await nav('设置')
      assert.equal(await toggle.isChecked(),true)
      assert.equal(await app.evaluate(()=>globalThis.qaTray.isDestroyed()),false)
      await toggle.click()
      await page.waitForFunction(()=>document.querySelectorAll('[role=switch]:checked').length===1)
      assert.equal(await app.evaluate(()=>globalThis.qaTray.isDestroyed()),true)
    })
    await t.test('Shadow follows quick moves and resizes without taking focus or adding a renderer',async()=>{
      const id=await checkShadow()
      const reports=await app.evaluate(async({BrowserWindow})=>{
        const w=BrowserWindow.getAllWindows()[0], base=w.getBounds()
        let aligned=0
        const steps=36
        for(let i=0;i<steps;i++){
          w.setBounds({x:base.x+Math.round(23*Math.sin(i/3)),y:base.y+Math.round(12*Math.cos(i/3)),
            width:base.width-((i*7)%84),height:base.height-((i*3)%42)})
          await new Promise(r=>setTimeout(r,12))
          const a=w.getContentBounds(), b=w.getChildWindows()[0].getContentBounds()
          if(Math.abs(a.x-b.x-60)<=2 && Math.abs(a.y-b.y-60)<=2 &&
            Math.abs(b.width-a.width-120)<=3 && Math.abs(b.height-a.height-120)<=3)aligned++
        }
        w.setBounds(base)
        return {aligned,steps}
      })
      assert.equal(reports.aligned,reports.steps)
      assert.equal(await checkShadow(),id)
      await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].minimize())
      await page.waitForTimeout(350)
      assert.equal((await shadowState()).visible,false)
      await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].restore())
      await page.waitForTimeout(350)
      assert.equal(await checkShadow(),id)
    })
    await t.test('Frame presets, maximize and restore',async()=>{
      await nav('窗口外观')
      for (const name of ['16 px','20 px','系统原生','18 px']){
        const swap=name==='系统原生'||name==='18 px'
        const next=swap?app.waitForEvent('window',{timeout:8000}):null
        await button(name).click()
        if(next){page=await next;await page.getByRole('heading',{name:'窗口外观'}).waitFor()}
        const size=name==='系统原生'?'0px':name.replace(' ','')
        await page.waitForFunction(v=>getComputedStyle(document.querySelector('.shell')).borderTopLeftRadius===v,size)
        assert.equal(await button(name).getAttribute('aria-pressed'),'true')
        await page.waitForTimeout(220)
        assert.equal(await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows().length),1)
        if(name==='系统原生'){
          const frame=await shadowState()
          assert.equal(frame.count,0)
          assert.equal(frame.windows,1,'old shadow should be released')
        }else await checkShadow()
      }
      await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].maximize())
      await page.waitForFunction(()=>getComputedStyle(document.querySelector('.shell')).borderTopLeftRadius==='0px')
      assert.equal((await shadowState()).visible,false)
      await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].unmaximize())
      await page.waitForFunction(()=>getComputedStyle(document.querySelector('.shell')).borderTopLeftRadius==='18px')
      await checkShadow()
    })
    await t.test('Preferences survive full exit and relaunch',async()=>{
      await app.close()
      ;({app,page}=await launch(profile))
      await checkShadow()
      const s=await state(page)
      assert.deepEqual([s.rail,s.design.theme,s.presets[0].name],[208,'ocean','夏日海风'])
      await button('恢复默认').click()
      await page.waitForFunction(()=>document.documentElement.dataset.palette==='sunset')
      await button('撤销').click()
      await page.waitForFunction(()=>document.documentElement.dataset.palette==='ocean')
    })
    assert.deepEqual(errors,[])
  } finally {await app.close().catch(()=>{})}
})
