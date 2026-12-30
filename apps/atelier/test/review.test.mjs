import {scenario,eq,until,wait} from './support.mjs'
await scenario('Review · resize, switch, preserve draft, undo and read a paused stream',async({page,nav,pick,b,box})=>{
  await nav('布局示例')
  await pick('记录检查')
  const divider=page.getByRole('separator',{name:'调整列表宽度'})
  const shot=async name=>{if(process.env.SEREIN_SHOTS)await page.screenshot({path:process.env.SEREIN_SHOTS+'/'+name+'.png'})}
  await shot('initial')
  await divider.press('ArrowRight')
  await until(async()=>await divider.getAttribute('aria-valuenow')==='296')
  await b('收起列表').click()
  await b('展开列表').click()
  await until(async()=>await divider.getAttribute('aria-valuenow')==='296')
  const rect=await divider.boundingBox()
  await page.mouse.move(rect.x+10,rect.y+50)
  await page.mouse.down()
  await page.mouse.move(rect.x-28,rect.y+50,{steps:6})
  await page.mouse.up()
  await until(async()=>Number(await divider.getAttribute('aria-valuenow'))<280)
  await divider.dblclick()
  await until(async()=>await divider.getAttribute('aria-valuenow')==='284')
  await b('编辑备注').click()
  await box('备注').fill('核对湖畔手册')
  await pick('附件')
  await b('展览海报').click()
  await pick('详情')
  eq(await box('备注').count(),0)
  await b('移除').click()
  await b('撤销移除').click()
  await b('湖畔手册 · 草稿').click()
  eq(await box('备注').inputValue(),'核对湖畔手册')
  await b('保存').click()
  await b('展览海报摘要').click()
  eq(await b('湖畔手册').getAttribute('aria-pressed'),'true')
  await b('编辑备注').click()
  await box('备注').fill('放弃')
  await box('备注').press('Escape')
  await page.getByText('核对湖畔手册',{exact:true}).waitFor()
  await pick('操作日志')
  const area=page.getByRole('region',{name:'日志内容'})
  await area.hover()
  await page.mouse.wheel(0,-450)
  await b('回到最新').waitFor()
  const before=await area.innerText()
  await wait(2200)
  eq(await area.innerText(),before)
  await shot('paused')
  await b('回到最新').click()
  await until(async()=>await area.innerText()!==before)
  await shot('live')
})

await scenario('Review · drafts survive leaving layouts without writing to disk',async({nav,pick,b,box})=>{
  await nav('布局示例')
  await pick('记录检查')
  await b('展览海报').click()
  await b('编辑备注').click()
  await box('备注').fill('保留第二份草稿')
  await nav('工作台')
  await nav('布局示例')
  eq(await b('展览海报 · 草稿').getAttribute('aria-pressed'),'true')
  eq(await box('备注').inputValue(),'保留第二份草稿')
  await b('取消').click()
  await b('编辑备注').click()
  eq(await box('备注').inputValue(),'')
})

await scenario('Review · each log keeps its own snapshot and reading position',async({page,nav,pick,b})=>{
  await nav('布局示例')
  await pick('记录检查')
  await pick('操作日志')
  const area=page.getByRole('region',{name:'日志内容'})
  const offset=()=>area.evaluate(el=>el.scrollTop)
  await area.evaluate(el=>{el.scrollTop=85})
  await b('回到最新').waitFor()
  const before=await area.innerText(), top=await offset()
  eq(top>0,true)
  await b('展览海报').click()
  eq(await b('暂停跟随').count(),1)
  await b('暂停跟随').click()
  await b('湖畔手册').click()
  eq(await b('回到最新').count(),1)
  eq(await area.innerText(),before)
  eq(await offset(),top)
  await b('回到最新').click()
  await until(async()=>await offset()>top)
  await b('展览海报').click()
  eq(await b('回到最新').count(),1)
  eq((await area.innerText()).includes('展览海报'),true)
})

await scenario('Activity log · button labels retain contrast across palettes',async({page,nav,pick,b})=>{
  await page.emulateMedia({reducedMotion:'reduce'})
  for(const mode of ['浅色','深色']){
    await pick(mode)
    for(const tone of ['落日','海洋','松石','鸢尾','夜幕']){
      await page.getByRole('radio',{name:tone,exact:true}).click()
      await nav('布局示例')
      await pick('记录检查')
      await pick('操作日志')
      await b('暂停跟随').click()
      await b('回到最新').waitFor()
      await page.mouse.move(5,5)
      await wait(240)
      for(const label of ['回到最新','复制全部','暂停跟随']){
        if(label==='暂停跟随'){
          await b('回到最新').click()
          await page.mouse.move(5,5)
          await wait(240)
        }
        const ratio=await b(label).evaluate(button=>{
          const parse=color=>color.match(/[\d.]+/g).map(Number)
          const luminance=rgb=>rgb.slice(0,3).reduce((sum,v,i)=>{
            const c=Number(v)/255
            return sum+[.2126,.7152,.0722][i]*(c<=.04045?c/12.92:((c+.055)/1.055)**2.4)
          },.05)
          const text=[...button.querySelectorAll('span')].find(n=>n.childElementCount===0&&n.textContent.trim())??button
          const fg=luminance(parse(getComputedStyle(text).color))
          // Astryx secondary fills are translucent. Composite them onto the actual panel.
          let bgColor=[0,0,0],remaining=1
          for(let el=button;el&&remaining>0;el=el.parentElement){
            const rgba=parse(getComputedStyle(el).backgroundColor)
            const alpha=rgba[3]??1
            bgColor=bgColor.map((v,i)=>v+remaining*alpha*rgba[i])
            remaining*=1-alpha
          }
          const bg=luminance(bgColor)
          return Math.max(fg,bg)/Math.min(fg,bg)
        })
        eq(ratio>=4.5,true,tone+mode+' '+label+' contrast '+ratio.toFixed(2))
      }
      await nav('工作台')
    }
  }
})
