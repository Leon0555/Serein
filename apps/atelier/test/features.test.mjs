import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { scenario, until, eq, wait } from './support.mjs'
const gridKey='serein.grid.v1.atelier.monitor'

// No backend fixtures. Everything under test is a local in-memory example.
await scenario('Routes · validate, protect edits, retry, apply, search and undo',async({page,nav,pick,b,text,box,toggle,modal})=>{
  await nav('布局示例')
  await text('添加第一条线路').waitFor()
  const top=()=>page.locator('.layout-options').evaluate(n=>n.getBoundingClientRect().top)
  await wait(380)
  const y=await top()
  await b('新增线路').click()
  await b('添加').click()
  await text('名称需为 1 至 48 个字符').waitFor()
  eq(await top(),y)
  const name=box('线路名称'),host=box('目标地址')
  await name.fill('测试工作室')
  await page.keyboard.press('Escape')
  await b('继续编辑').click()
  eq(await name.inputValue(),'测试工作室')
  await host.fill('studio.example.test')
  await b('添加').click()
  await modal.waitFor({state:'hidden'})
  eq(await name.inputValue(),'测试工作室')
  await page.getByRole('searchbox').fill('Missing')
  await b('清除搜索').click()
  await b('模拟运行').click()
  await text('正在模拟运行').waitFor()
  await toggle('模拟下次保存失败').click()
  const newest='日落工作室 〇一'
  await name.fill(newest)
  await b('重试').waitFor()
  eq(await name.inputValue(),newest)
  eq(await page.locator('.route-line strong').textContent(),'测试工作室')
  await b('设置').click()
  await text('保存失败，请重试或放弃修改').waitFor()
  eq(await name.inputValue(),newest)
  await b('重试').press('Enter')
  await text('已自动保存').waitFor()
  eq(await text('保存失败，请重试或放弃修改').count(),0)
  eq(await b('应用修改').evaluate(el=>document.activeElement===el),true)
  eq(await page.locator('.route-line strong').textContent(),newest)
  await page.keyboard.press('Enter')
  await b('应用修改').waitFor({state:'hidden'})
  const current=page.getByRole('button',{pressed:true,name:/日落工作室/})
  eq(await current.evaluate(el=>document.activeElement===el),true)
  await name.fill('')
  await b('停止模拟').click()
  await b('模拟运行').waitFor()
  eq(await name.inputValue(),'')
  await b('设置').click()
  await text('请修正标记的内容，或放弃修改').waitFor()
  await b('放弃修改').press('Enter')
  eq(await text('请修正标记的内容，或放弃修改').count(),0)
  eq(await current.evaluate(el=>document.activeElement===el),true)
  await b('模拟运行').click()
  eq(await name.inputValue(),newest)
  await toggle('启用线路').click()
  await text('已自动保存').waitFor()
  await b('删除线路').click()
  await text('暂无线路').waitFor()
  await b('撤销').click()
  eq(await name.inputValue(),newest)
  eq(await toggle('启用线路').isChecked(),false)
  await b('停止模拟').click()
  await b('操作记录').click()
  const events=await page.locator('.activity-list li').evaluateAll(items=>items.map(el=>el.dataset.event))
  assert.deepEqual(events.slice(0,3),['stop','undo','remove'])
  for(const kind of ['start','apply','add','save','failed','discard'])assert.ok(events.includes(kind),kind)
  assert.ok(!(await modal.innerText()).includes('studio.example.test'))
  await page.keyboard.press('Escape')
  await page.getByRole('searchbox').fill('日落')
  eq(await page.locator('.route-line').count(),1)
  await pick('侧边导航');await b('已收藏').click()
  eq(await page.locator('.file-sample .row').count(),2)
  await pick('对话');await box('写一条本地留言').fill('消息只用于当前演示');await b('发送').click()
  await text('消息只用于当前演示').waitFor()
  await pick('极简工具');await box('名称前缀').fill('Summer');await b('预览名称').click()
  await text('Summer-01-Dawn.jpg').waitFor()
  await pick('多栏工作区')
  eq(await name.inputValue(),newest)
  const saved=await page.evaluate(()=>JSON.stringify(localStorage))
  assert.ok(!saved.includes('studio.example.test')&&!saved.includes(newest))
})

await scenario('Dashboard · virtual rows, selection, sort, width, visibility and persistence',async({page,nav,pick,b,text,modal},restart)=>{
  const prefs=p=>p.evaluate(key=>JSON.parse(localStorage.getItem(key)),gridKey)
  await nav('布局示例')
  await pick('仪表盘')
  await text('#0001').waitFor()
  const count=()=>page.locator('tbody tr:not([aria-hidden=true])').count()
  const scroll=bottom=>page.locator('.sr-table-frame').evaluate((parent,end)=>{
    const node=[parent,...parent.querySelectorAll('*')].find(el=>el.clientHeight&&el.scrollHeight>el.clientHeight+10&&/auto|scroll/.test(getComputedStyle(el).overflowY))
    if(!node)throw Error('Table not scrollable')
    node.scrollTop=end?node.scrollHeight:0
  },bottom)
  await wait(340)
  assert.ok(await count()>2&&await count()<70)
  await scroll(true)
  await text('#1200').waitFor()
  assert.ok(await count()<70)
  await scroll(false)
  await text('#0001').waitFor()
  const q=page.locator('.log-search input').first()
  await q.fill('超时')
  await until(async()=>await count()===29,'29 timeouts')
  await page.locator('tbody').getByRole('checkbox').first().check()
  await b('只看选中 (1)').click()
  await until(async()=>await count()===1,'only selected rows')
  await b('查看全部').click()
  await q.fill('___nothing___')
  await text('暂无匹配的事件').waitFor()
  await b('清除搜索').click()
  await text('#0001').waitFor()
  await pick('耗时')
  await until(async()=>(await prefs(page))?.sort?.[0]?.sortKey==='elapsed','saved sort')
  await until(async()=>await page.locator('.event-id').first().innerText()==='#0896','sort begins at the lowest duration')
  const vals=await page.locator('tbody tr:not([aria-hidden=true]) td:nth-child(5)').allTextContents()
  assert.ok(vals.length>=3)
  const nums=vals.map(x=>parseInt(x,10))
  assert.ok(nums.every((n,i)=>!i||n>=nums[i-1]))
  const handle=page.getByRole('separator',{name:/调整列.*服务/})
  const old=Number(await handle.getAttribute('aria-valuenow'))
  await handle.press('ArrowRight')
  await until(async()=>(await prefs(page))?.widths?.service>old,'column width')
  const width=(await prefs(page)).widths.service
  await b('列设置').click()
  await modal.getByRole('checkbox',{name:'时间',exact:true}).uncheck()
  await modal.getByRole('button',{name:'完成',exact:true}).click()
  await modal.waitFor({state:'hidden'})
  eq(await page.locator('thead').getByText('时间',{exact:true}).count(),0)
  const next=await restart()
  await next.nav('布局示例');await next.pick('仪表盘')
  const service=next.page.getByRole('separator',{name:/调整列.*服务/})
  await service.waitFor()
  eq(Number(await service.getAttribute('aria-valuenow')),width)
  const settings=await prefs(next.page)
  assert.deepEqual(settings.hidden,['time'])
  assert.deepEqual(settings.sort,[{sortKey:'elapsed',direction:'ascending'}])
  eq(await next.page.locator('thead').getByText('时间',{exact:true}).count(),0)
  await next.b('列设置').click()
  await next.b('重置列').click()
  await next.modal.getByRole('button',{name:'完成',exact:true}).click()
  await next.modal.waitFor({state:'hidden'})
  await next.text('#0001').waitFor()
  assert.deepEqual(await prefs(next.page),{hidden:[],sort:[],widths:{}})
})

await scenario('Commands and preview · search, unique child, restricted actions and appearance sync',async({proc,page,nav,pick,b,modal})=>{
  await page.keyboard.press('Control+k')
  await modal.waitFor()
  await page.keyboard.type('window')
  await page.keyboard.press('Enter')
  await b('独立预览').waitFor()
  const opened=proc.waitForEvent('window',{timeout:8000})
  await b('独立预览').click()
  const child=await opened
  await child.getByText('整理文件',{exact:true}).waitFor()
  assert.deepEqual(await child.evaluate(()=>[window.serein.role,...['preview','setTray','saveText','setCloseAction','recovery'].map(k=>k in window.serein)]),
    ['preview',false,false,false,false,false])
  await page.evaluate(()=>window.serein.preview())
  const count=()=>proc.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows().length)
  eq(await count(),2)
  eq(await proc.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows().filter(w=>w.getParentWindow()).length),1)
  await page.bringToFront()
  await nav('工作台')
  await page.getByRole('radio',{name:'海洋'}).click()
  await child.waitForFunction(()=>document.documentElement.dataset.palette==='ocean')
  await page.keyboard.press('Control+,')
  await pick('English')
  await child.getByText('Organize files',{exact:true}).waitFor()
  await pick('Dark')
  await child.waitForFunction(()=>document.documentElement.dataset.scheme==='dark')
  const closed=child.waitForEvent('close')
  await proc.evaluate(({BrowserWindow})=>{BrowserWindow.getAllWindows().find(w=>w.getParentWindow())?.close()})
  await closed
  await until(async()=>await count()===1,'preview disposed')
  await nav('Layouts')
  await pick('Dashboard')
  await b('Columns').waitFor()
  await proc.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].setSize(900,600))
  await wait(450)
  const widths=await page.evaluate(()=>[document.documentElement,...document.querySelectorAll('.page,main')].map(n=>n.scrollWidth-n.clientWidth))
  assert.ok(widths.every(w=>w<=2),'English page overflow: '+widths.join(', '))
})

await scenario('Settings · dark language changes keep the page visible on every frame',async({page,nav,pick})=>{
  await page.emulateMedia({reducedMotion:'no-preference'})
  await pick('深色')
  await nav('设置')
  await page.locator('.page').evaluate(el=>Promise.all(el.getAnimations().map(a=>a.finished)))
  // Sample the painted shell, not just the stored preference or the final frame.
  for(const [language,title] of [['English','Settings'],['简体中文','设置']]){
    await page.evaluate(()=>{
      const colors=new Set()
      let lowest=1,frame
      function sample(){
        const shell=document.querySelector('.shell')
        const body=shell?.querySelector('.page')
        colors.add(shell?getComputedStyle(shell).backgroundColor:'missing')
        lowest=Math.min(lowest,body?Number(getComputedStyle(body).opacity):0)
        frame=requestAnimationFrame(sample)
      }
      sample()
      window.endAppearanceSample=()=>{
        cancelAnimationFrame(frame)
        delete window.endAppearanceSample
        return {colors:[...colors],lowest}
      }
    })
    await pick(language)
    await page.getByRole('heading',{level:1,name:title,exact:true}).waitFor()
    const frames=await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(window.endAppearanceSample())))))
    assert.deepEqual(frames,{colors:['rgb(25, 25, 27)'],lowest:1})
  }
})

await scenario('Minimal configuration · omitted features leave no actions or shortcuts',async({page,nav,b,modal})=>{
  assert.deepEqual(await page.evaluate(()=>[window.serein.settings,window.serein.commands,!!window.serein.preview,!!window.serein.setTray,!!window.serein.recovery]),
    [false,false,false,false,false])
  eq(await b('设置').count(),0)
  await nav('窗口外观');eq(await b('独立预览').count(),0)
  await nav('布局示例');eq(await b('命令面板').count(),0)
  await page.keyboard.press('Control+,');await page.keyboard.press('Control+k')
  await wait(330)
  eq(await modal.count(),0)
  await page.getByRole('heading',{level:1,name:'布局示例',exact:true}).waitFor()
},{flags:['--atelier-minimal']})

await scenario('Tray · park with zero windows, restore once, keep the icon and release it',async({proc,page,nav,toggle,pick,b,modal},restart,profile)=>{
  // Get a handle to the real Electron Tray. Only the notification-area click
  // is simulated, via its normal callback, so this never takes over the mouse.
  await proc.evaluate(({Tray})=>{
    const original=Tray.prototype.setToolTip
    Tray.prototype.setToolTip=function(...args){
      globalThis.qaTray=this
      Tray.prototype.setToolTip=original
      return original.apply(this,args)
    }
  })
  await page.getByRole('radio',{name:'海洋'}).click()
  await nav('设置')
  await toggle('显示托盘图标').click()
  await pick('收至托盘')
  async function stored(){
    try{return JSON.parse(await readFile(join(profile,'bounds.json'),'utf8'))}
    catch{return {}}
  }
  await until(async()=>(await stored()).closeAction==='tray','tray preference saved')
  await nav('工作台')
  for(const name of ['听澜','时雨']){
    await b('保存预设').click()
    await modal.getByRole('textbox').fill(name)
    await b('保存').click()
    await modal.waitFor({state:'hidden'})
  }
  await nav('我的预设')
  for(const name of ['听澜','时雨'])await b('删除预设 '+name).press('Enter')
  await b('撤销').waitFor()
  const storedPreferences=await page.evaluate(()=>JSON.stringify(localStorage))
  assert.doesNotMatch(storedPreferences+JSON.stringify(await stored()),/听澜|时雨/)
  const state=()=>proc.evaluate(({BaseWindow,webContents})=>[BaseWindow.getAllWindows().length,
    webContents.getAllWebContents().length,!globalThis.qaTray.isDestroyed()])
  assert.deepEqual(await state(),[2,1,true])
  const closed=page.waitForEvent('close')
  await proc.evaluate(({BrowserWindow})=>{BrowserWindow.getAllWindows()[0].close()})
  await closed
  await until(async()=>(await state())[1]===0,'renderer released')
  assert.deepEqual(await state(),[0,0,true])
  const opened=proc.waitForEvent('window',{timeout:8300})
  await proc.evaluate(()=>{globalThis.qaTray.emit('click');globalThis.qaTray.emit('click')})
  const restored=await opened
  await restored.getByRole('heading',{level:1,name:'工作台',exact:true}).waitFor()
  await restored.waitForFunction(()=>document.documentElement.dataset.palette==='ocean')
  assert.deepEqual(await state(),[2,1,true])
  const button=name=>restored.getByRole('button',{name,exact:true})
  await button('我的预设').click()
  await button('撤销删除').waitFor({timeout:2500})
  for(const name of ['时雨','听澜']){
    await button('撤销删除').press('Enter')
    await button('应用预设 '+name).waitFor({timeout:2500})
  }
  eq(await button('撤销删除').count(),0)
  await button('设置').click()
  const icon=restored.getByRole('switch',{name:'显示托盘图标'})
  eq(await icon.isChecked(),true)
  await icon.click()
  await until(async()=>!(await state())[2]&&(await stored()).closeAction==='quit','tray destroyed')
  eq((await stored()).tray,false)
})

await scenario('Components · eight view states, recovery and isolated data loading',async({page,nav,pick,text,b})=>{
  // File resources are absent from Resource Timing on some Windows builds.
  // Observe actual module requests from the start of a fresh page load.
  const modules=[]
  page.on('request',r=>{if(/\/monitor-[\w-]+\.js$/.test(r.url()))modules.push(r.url())})
  await page.reload()
  await page.getByRole('heading',{level:1,name:'工作台',exact:true}).waitFor()
  const dashboardLoaded=()=>modules.length>0
  eq(dashboardLoaded(),false)
  await nav('组件库')
  const tabs=page.getByRole('tablist',{name:'组件类型'})
  await tabs.getByRole('tab',{name:'按钮',exact:true}).focus()
  await page.keyboard.press('End')
  await page.keyboard.press('Enter')
  await page.getByRole('tabpanel',{name:'页面状态',exact:true}).waitFor()
  const select=page.getByRole('combobox',{name:'页面状态'})
  const choose=async name=>{
    await select.click()
    await page.getByRole('option',{name,exact:true}).click()
  }
  const stage=page.locator('.state-card')
  await b('新建文件夹').click()
  await text('我的文稿').waitFor()
  for(const [view,type,action] of [['加载中','loading'],['空数据','empty','新建文件夹'],['无结果','no-results','清除搜索'],
    ['错误','error','重试'],['离线','offline','重新连接'],['已禁用','disabled','开启同步']]){
    await choose(view)
    const message=stage.locator('[data-status="'+type+'"]')
    await message.waitFor()
    if(view==='错误')eq(await message.getAttribute('role'),'alert')
    if(!action){eq(await message.getAttribute('aria-busy'),'true');continue}
    await b(action).click()
    await text('我的文稿').waitFor()
  }
  eq(dashboardLoaded(),false)
  for(const [label,pitch] of [['紧凑',42],['标准',50],['舒适',58]]){
    await nav('工作台')
    await pick(label)
    await nav('布局示例')
    await pick('仪表盘')
    await text('#0001').waitFor()
    await wait(200)
    const rows=page.locator('tbody tr:not([aria-hidden=true])')
    assert.ok(await rows.count()<70)
    eq(await rows.first().evaluate(n=>n.getBoundingClientRect().height),pitch)
    eq(modules.length,1)
  }
})

// Windows can replay the previous composition of an owned window even when
// isVisible() is already false. A hidden pane alone is not a sufficient guard.
await scenario('Restore · suppress the cached outline and preserve the window across repeated restores',async({proc,page,box})=>{
  const input=box('文件名')
  await input.fill('in-progress')
  const cycle=async rapid=>proc.evaluate(async({BrowserWindow},fast)=>{
    const owner=BrowserWindow.getAllWindows()[0], shadow=owner.getChildWindows()[0]
    const event=type=>new Promise(resolve=>owner.once(type,()=>resolve()))
    const pause=ms=>new Promise(r=>setTimeout(r,ms))
    const action=async(type,fn)=>{const done=event(type);fn();await done}
    const eventOrder=[]
    for(let n=0;n<(fast?2:1);n++){
      await action('minimize',()=>owner.minimize())
      if(n===1)await pause(300) // old restore callback must not revive a minimized pane
      eventOrder.push(shadow.getOpacity())
      await action('restore',()=>owner.restore())
      eventOrder.push(shadow.getOpacity())
      if(fast&&n===0)await pause(38)
    }
    await pause(400)
    return {eventOrder,stable:owner.getChildWindows()[0]===shadow&&shadow.isVisible()&&shadow.getOpacity()===1}
  },rapid)
  for(const fast of [false,true]){
    const {eventOrder,stable}=await cycle(fast)
    assert.deepEqual(eventOrder,fast?[0,0,0,0]:[0,0])
    assert.ok(stable)
    eq(await input.inputValue(),'in-progress')
    eq(await page.locator('h1').innerText(),'工作台')
  }
})

await scenario('Routes · retiring a failed save preserves another route’s undo',async({page,b,box,toggle,text,nav})=>{
  await nav('布局示例')
  await b('载入示例').click()
  const field=box('线路名称')
  const original=await field.inputValue()
  await b('删除线路').click()
  await b('撤销').waitFor()
  eq(await field.inputValue(),'资料归档')
  await toggle('模拟下次保存失败').click()
  await field.fill('存档副本')
  await b('重试').waitFor()
  await b('设置').click()
  const error=text('保存失败，请重试或放弃修改')
  await error.waitFor()
  await b('重试').press('Enter')
  // A user already editing a different field must keep their place.
  const address=box('目标地址')
  await address.focus()
  await text('已自动保存').waitFor()
  eq(await address.evaluate(el=>document.activeElement===el),true)
  eq(await error.count(),0)
  await b('撤销').press('Enter')
  eq(await field.inputValue(),original)
  assert.ok((await page.locator('.route-line strong').allTextContents()).includes('存档副本'))
})
