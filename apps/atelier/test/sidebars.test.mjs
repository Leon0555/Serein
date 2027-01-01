import {scenario,eq} from './support.mjs'

await scenario('Appearance · theme sets rail and controls, layout and mode survive restart',async({nav,page},restart)=>{
  const shell=page.locator('.shell').first()
  const pick=async name=>page.getByRole('radio',{name,exact:true}).click()
  eq(await page.locator('.theme-group h2').evaluate(el=>el.scrollWidth<=el.clientWidth),true)
  await pick('浅色')
  eq(await page.locator('.palette').count(),6)
  await pick('雾影')
  eq(await shell.getAttribute('data-tone'),'theme')
  await pick('深色')
  await page.waitForSelector('.shell[data-tone=midnight]')
  await nav('窗口外观')
  eq(await page.locator('.sr-tones').count(),0)
  for(const [name,layout] of Object.entries({悬浮侧栏:'floating',沉浸侧栏:'flush',流动凹槽:'groove',嵌入式内容区:'inset'})){
    await page.getByRole('button',{name,exact:true}).click()
    eq(await shell.getAttribute('data-sidebar'),layout)
    eq(await shell.getAttribute('data-tone'),'midnight')
  }
  const frame=await shell.evaluate(e=>{
    const body=e.querySelector('.shell-main'),r=e.getBoundingClientRect(),b=body.getBoundingClientRect()
    return [r.right-b.right,r.bottom-b.bottom,getComputedStyle(body).borderRadius]
  })
  eq(frame.join('|'),'0|0|16px 16px 0px')
  await nav('工作台')
  await pick('深邃')
  eq(await shell.getAttribute('data-tone'),'midnight')
  eq(await page.locator('.palette').count(),4)
  for(const [name,palette,tone] of [['宝石','jade','jade'],['橙光','vermilion','orange'],['紫霭','lavender','iris'],['星海','stellar','ocean']]){
    await pick(name)
    await page.waitForFunction(id=>document.documentElement.dataset.palette===id,palette)
    eq(await shell.getAttribute('data-tone'),tone)
    eq(await shell.getAttribute('data-sidebar'),'inset')
    eq(await shell.evaluate(e=>getComputedStyle(e).backgroundImage.startsWith('radial-gradient')),true)
  }
  const next=await restart()
  eq(await next.page.locator('.shell').first().getAttribute('data-sidebar'),'inset')
  eq(await next.page.locator('.shell').first().getAttribute('data-tone'),'ocean')
  eq(await next.page.locator('html').getAttribute('data-palette'),'stellar')
  eq(await next.page.locator('html').getAttribute('data-scheme'),'dark')
})
