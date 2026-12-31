import assert from 'node:assert/strict'
import { scenario, eq, until } from './support.mjs'

async function size({proc,page},width,height){
  await proc.evaluate(({BrowserWindow},[w,h])=>BrowserWindow.getAllWindows().find(w=>w.isVisible()).setSize(w,h),[width,height])
  // The native window resizes before the sidebar finishes collapsing.
  await page.waitForFunction(w=>{
    const shell=document.querySelector('.shell')
    return Math.abs(innerWidth-w)<=1&&shell.classList.contains('collapsed')===matchMedia('(max-width:960px)').matches&&
      !shell.getAnimations().some(a=>a.transitionProperty==='grid-template-columns')
  },width)
}

await scenario('Visual rhythm · density changes row pitch without shrinking type',async ctx=>{
  const {page,nav,pick}=ctx
  await size(ctx,1200,818)
  const pitch=async selector=>{
    const rows=page.locator(selector)
    await rows.first().waitFor()
    return rows.evaluateAll(els=>els[1].getBoundingClientRect().top-els[0].getBoundingClientRect().top)
  }
  const tuning=[],records=[]
  for(const [label,value] of [['紧凑','compact'],['标准','standard'],['舒适','relaxed']]){
    await pick(label)
    await page.waitForFunction(v=>document.documentElement.dataset.density===v,value)
    tuning.push(await pitch('.tuning-rows .row'))
    await nav('布局示例')
    await pick('记录检查')
    records.push(await pitch('.sr-review-row'))
    await nav('工作台')
  }
  for(const rows of [tuning,records])
    assert.ok(rows[1]-rows[0]>=3.9&&rows[2]-rows[1]>=3.9,JSON.stringify({tuning,records}))
})

// Compare the actual hit areas, not the text spans or the animated highlight.
async function measureChoices(page,selector){
  const groups=page.locator(selector)
  await groups.first().waitFor()
  const sizes=await groups.evaluateAll(nodes=>nodes.map(group=>{
    const rect=group.getBoundingClientRect()
    const buttons=[...group.querySelectorAll('[role=radio]')]
    const cells=buttons.map(b=>b.getBoundingClientRect())
    const clipped=buttons.filter(b=>[b,...b.querySelectorAll('span')].some(n=>n.clientWidth>0&&n.scrollWidth>n.clientWidth+1))
    return {label:group.getAttribute('aria-label'),widths:cells.map(r=>r.width),heights:cells.map(r=>r.height),
      inBounds:cells.every(r=>r.left>=rect.left-1&&r.right<=rect.right+1&&Math.abs(r.top-cells[0].top)<1),
      clipped:clipped.map(b=>b.innerText)}
  }))
  for(const group of sizes){
    const equal=xs=>Math.max(...xs)-Math.min(...xs)<1
    assert.ok(group.widths.length>=2&&equal(group.widths)&&equal(group.heights)&&group.inBounds&&!group.clipped.length,JSON.stringify(group))
  }
  return sizes.map(g=>g.widths.map(Math.round))
}

await scenario('Visual rhythm · settings labels and English choices',async ctx=>{
  const {nav,pick,page}=ctx
  const choices='.mode-picker [role=radiogroup],.tuning-rows [role=radiogroup]'
  const initial=await measureChoices(page,choices)
  await pick('浅色')
  await pick('舒适')
  assert.deepEqual(await measureChoices(page,choices),initial)
  await pick('标准')
  await nav('设置')
  await measureChoices(page,'.choice.wide [role=radiogroup]')
  const starts=await Promise.all(['明暗模式','展开侧栏','侧栏宽度','工作台外观'].map(label=>
    page.locator('.row-label').filter({hasText:label}).first().evaluate(el=>{
      const r=document.createRange()
      r.selectNodeContents(el.lastChild)
      return r.getBoundingClientRect().x
    })))
  assert.ok(Math.max(...starts)-Math.min(...starts)<1,JSON.stringify(starts))
  await pick('English')
  await nav('Workbench')
  for(const [w,h] of [[1200,818],[900,630],[1400,900]]){
    await size(ctx,w,h)
    const label=page.getByText('Comfortable',{exact:true})
    await until(()=>label.evaluate(e=>e.scrollWidth<=e.clientWidth+1),'Comfortable at '+w)
    const expected=await measureChoices(page,choices)
    if(w===900)assert.ok(await label.evaluate(el=>{
      const row=el.closest('.row')
      return row.querySelector('.choice').getBoundingClientRect().top>=row.querySelector('.row-label').getBoundingClientRect().bottom-1
    }),'Keep the whole control below its label when narrow')
    const first=await label.boundingBox()
    await label.click()
    assert.deepEqual(await measureChoices(page,choices),expected)
    await page.getByText('Standard',{exact:true}).first().click()
    eq(Math.round((await label.boundingBox()).height),Math.round(first.height))
  }
  await page.getByRole('separator',{name:'Sidebar width'}).press('End')
  await size(ctx,1000,700)
  await measureChoices(page,choices)
  await nav('Theme editor')
  await pick('Sizing')
  await measureChoices(page,'.theme-studio .astryx-segmented-control')
})

await scenario('Visual rhythm · form hints, dialog insets and monitor headings',async ctx=>{
  const {page,nav,pick,text,b,modal}=ctx
  const font=l=>l.evaluate(e=>getComputedStyle(e).fontSize)
  await nav('组件库')
  await pick('组合表单')
  eq(await font(text('自动添加 .csv 后缀')),'13px')
  await pick('弹窗')
  await b('打开弹窗').click()
  await modal.waitFor()
  // Sample both edges in the same frame, even while the dialog scales in.
  await until(()=>modal.evaluate(el=>{
    const x=selector=>el.querySelector(selector).getBoundingClientRect().x
    return Math.abs(x('h2')-x('.dialog-body p'))<1
  }),'dialog gutter')
  await page.keyboard.press('Escape')
  await size(ctx,900,630)
  await nav('布局示例')
  await pick('监控')
  const titles=page.locator('.sm-panels .sc-heading h3')
  await titles.nth(1).waitFor()
  eq(await font(titles.first()),await font(titles.nth(1)))
  const ys=await titles.evaluateAll(items=>items.map(t=>t.getBoundingClientRect().top))
  assert.ok(Math.abs(ys[0]-ys[1])<=1,JSON.stringify(ys))
})

await scenario('Visual rhythm · folder targets, current path and log actions',async ctx=>{
  const {nav,page,pick}=ctx
  await size(ctx,1200,818)
  await nav('布局示例')
  await pick('素材库')
  const chevron=page.locator('.astryx-tree-list-chevron').first()
  const tree=page.getByRole('tree',{name:'素材目录'})
  const name='展览与印刷物料设计交付文件'
  await tree.getByText(name).click()
  const current=page.locator('.sr-crumb-label').filter({hasText:name}).first()
  await until(()=>current.evaluate(e=>e.scrollWidth<=e.clientWidth+1),'current folder')
  // In a narrower panel the current path is still keyboard-readable.
  await size(ctx,900,630)
  await page.locator('.sr-library-files').evaluate(el=>el.style.maxWidth='264px')
  await until(()=>current.getAttribute('tabindex').then(t=>t==='0'),'focusable clipped path')
  await page.keyboard.press('Tab')
  await current.focus()
  await page.locator('.sr-crumb-full').waitFor()
  await page.keyboard.press('Escape')
  await page.locator('.sr-crumb-full').waitFor({state:'hidden'})
  await page.locator('.sr-library-files').evaluate(el=>el.style.removeProperty('max-width'))
  await size(ctx,1200,818)
  await until(()=>current.getAttribute('tabindex').then(t=>t===null),'full path')
  const r=await chevron.boundingBox()
  await page.mouse.click(r.x+r.width/2-10,r.y+r.height/2+10)
  await tree.getByText(name).waitFor({state:'hidden'})
  eq(await current.isVisible(),true)
  await pick('记录检查')
  await pick('操作日志')
  const copy=page.locator('.sr-events [role=region] button').first()
  eq(await copy.evaluate(e=>getComputedStyle(e).fontSize),'13px')
})
