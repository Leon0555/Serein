import assert from 'node:assert/strict'
import { scenario, eq } from './support.mjs'

await scenario('Library · pagination moves by keyboard, stops at the last page and resets', async ({page,nav,b}) => {
  await nav('组件库')
  await page.getByRole('tab', {name:'分页',exact:true}).click()
  const card = page.getByRole('region', {name:'最近文件'})
  const rows = card.getByRole('listitem')
  const prev = card.getByRole('button', {name:'转到上一页'})
  const next = card.getByRole('button', {name:'转到下一页'})
  await rows.first().waitFor()
  eq(await prev.isDisabled(),true)
  assert.match(await rows.first().innerText(), /夏日色卡/)
  await next.press('Enter')
  await card.getByText('展览海报.pdf').waitFor()
  await next.click()
  await card.getByText('海岸线.png').waitFor()
  eq(await rows.count(),2)
  eq(await next.isDisabled(),true)
  await b('重置参数').click()
  await card.getByText('夏日色卡.png').waitFor()
  eq(await rows.count(),3)
  eq(await prev.isDisabled(),true)
})

await scenario('Library · file picker checks type, size and count, then clears and accepts a new selection', async ({page,nav,b}) => {
  await nav('组件库')
  await page.getByRole('tab', {name:'文件选择',exact:true}).click()
  const card = page.getByRole('region', {name:'图片附件'})
  const limits = card.getByText('最多 3 张，单张不超过 5 MB',{exact:true})
  assert.ok((await limits.boundingBox()).height >= 12)
  const trigger = b('选择图片')
  const choose = async files => {
    const event = page.waitForEvent('filechooser', {timeout:4000})
    await trigger.press('Enter')
    const dialog = await event
    eq(dialog.isMultiple(), true)
    await dialog.setFiles(files)
  }
  await choose([{name:'草稿.txt',mimeType:'text/plain',buffer:Buffer.from('sample')}])
  await card.getByText(/草稿.txt.*支持的文件类型/).first().waitFor()
  const images = ['海风.png','晨光.jpg'].map((name,i) => ({
    name, mimeType:i ? 'image/jpeg' : 'image/png', buffer:Buffer.alloc(1024),
  }))
  await choose([{...images[0],buffer:Buffer.alloc(5 * 1024 * 1024 + 1)}])
  await card.getByText(/海风\.png.*超出.*限制/).first().waitFor()
  await choose([0,1,2,3].map(i => ({...images[0],name:i+'.png'})))
  await card.getByText('最多允许 3 个文件').first().waitFor()
  await card.getByText('3 张图片 · 3 KB',{exact:true}).waitFor()
  await b('清除 选择图片').click()
  await choose(images)
  await card.getByText(/海风\.png.*晨光\.jpg/).first().waitFor()
  eq(await card.getByRole('button',{name:/选择图片.*海风\.png.*晨光\.jpg/}).count(),1)
  await card.getByText('2 张图片 · 2 KB',{exact:true}).waitFor()
  eq(await card.getByText(/草稿.txt/).count(),0)
  await b('清除 选择图片').click()
  await trigger.waitFor({state:'attached'})
  eq(await card.getByText(/2 张图片/).count(),0)
})

await scenario('Library · tree navigation expands by keyboard, selects a file and keeps it when collapsed', async ({page,nav,b}) => {
  await nav('组件库')
  await page.getByRole('tab',{name:'树形列表',exact:true}).click()
  const card = page.getByRole('region',{name:'项目目录'})
  const tree = card.getByRole('tree',{name:'项目文件'})
  const folder = tree.getByRole('treeitem',{name:'参考资料',exact:true})
  const pdf = tree.getByRole('treeitem',{name:'排版手册.pdf',exact:true})
  eq(await folder.getAttribute('aria-expanded'),'false')
  await folder.press('ArrowRight')
  await pdf.waitFor()
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('Enter')
  await card.getByText('参考资料 / 排版手册.pdf',{exact:true}).waitFor()
  eq(await pdf.getAttribute('aria-selected'),'true')
  await page.keyboard.press('ArrowLeft')
  await page.keyboard.press('ArrowLeft')
  await pdf.waitFor({state:'hidden'})
  eq(await folder.getAttribute('aria-expanded'),'false')
  await card.getByText('参考资料 / 排版手册.pdf',{exact:true}).waitFor()
  await b('重置参数').click()
  await card.getByText('文稿 / 设计笔记.md',{exact:true}).waitFor()
})

for (const [tab,label,initial,next] of [
  ['表单','保存位置','个人空间','共享空间'],
  ['选择','同步内容','文稿','照片'],
]) {
  await scenario('Library · holding Enter or Space preserves the selection in '+label, async ({page,nav}) => {
    await nav('组件库')
    await page.getByRole('tab',{name:tab,exact:true}).click()
    const trigger = page.getByRole('combobox',{name:label})
    const list = page.getByRole('listbox')
    await trigger.focus()
    for (const key of ['Enter','Space']) {
      try {
        await page.keyboard.down(key)
        await list.getByRole('option',{name:initial,selected:true}).waitFor()
        // A second keydown before keyup reproduces keyboard auto-repeat.
        await page.keyboard.down(key)
        eq(await list.isVisible(),true)
        assert.deepEqual(await list.getByRole('option',{selected:true}).allTextContents(),[initial])
      } finally {
        await page.keyboard.up(key)
      }
      await page.keyboard.press('Escape')
      await list.waitFor({state:'hidden'})
      eq(await trigger.evaluate(el => el === document.activeElement),true)
    }
    await page.keyboard.press('Enter')
    await list.waitFor()
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('Enter')
    assert.ok((await trigger.innerText()).includes(next))
  })
}

await scenario('Library · date and time accept leap day and withhold stale values on invalid edits', async ({page,nav,b}) => {
  await nav('组件库')
  await page.getByRole('tab',{name:'日期时间',exact:true}).click()
  const card = page.getByRole('region',{name:'阅读提醒'})
  const date = card.getByRole('combobox',{name:'提醒日期'})
  const time = card.getByRole('textbox',{name:'提醒时间'})
  const preview = card.getByText('2028-02-29 · 09:30',{exact:true})
  const type = async (field,value) => {
    await field.fill(value)
    await field.press('Tab')
  }
  await type(date,'2028-02-29')
  await type(time,'09:30')
  await preview.waitFor()
  for (const invalid of ['2027-02-29','2026/04/31','meeting 3']) {
    await type(date,invalid)
    eq(await date.getAttribute('aria-invalid'),'true',invalid)
    eq(await date.inputValue(),invalid)
    await card.getByText('请检查输入',{exact:true}).waitFor()
    await type(date,'2028-02-29')
    await preview.waitFor()
  }
  await type(time,'25:70')
  eq(await time.getAttribute('aria-invalid'),'true')
  await preview.waitFor({state:'hidden'})
  await type(time,'19:45')
  await card.getByText('2028-02-29 · 19:45',{exact:true}).waitFor()
  await b('重置参数').click()
  eq(await date.inputValue(),'')
  eq(await time.inputValue(),'')
})

await scenario('Library · all example tabs fit the default and compact windows in both languages', async ({proc,page,nav,pick}) => {
  const tabs = page.getByRole('tablist')
  const fit = async (first,last) => {
    const start = tabs.getByRole('tab',{name:first,exact:true})
    const end = tabs.getByRole('tab',{name:last,exact:true})
    await start.waitFor()
    eq(await tabs.getByRole('tab').count(),17)
    eq(await tabs.evaluate(el => el.scrollWidth - el.clientWidth),0)
    await start.press('End')
    eq(await end.evaluate(el => el === document.activeElement),true)
    await page.keyboard.press('Enter')
    eq(await end.getAttribute('aria-selected'),'true')
    await end.press('Home')
    eq(await start.evaluate(el => el === document.activeElement),true)
    await page.keyboard.press('Enter')
    eq(await start.getAttribute('aria-selected'),'true')
  }
  const resize = async width => {
    await proc.evaluate(({BrowserWindow},w) => {
      BrowserWindow.getAllWindows().find(win=>win.getTitle()==='Serein Atelier').setSize(w,w === 900 ? 600 : 800)
    },width)
    await page.waitForFunction(w => innerWidth === w,width)
    await page.getByRole('separator').waitFor({state: width > 960 ? 'visible' : 'hidden'})
    await page.waitForFunction(() => !document.getAnimations().some(a =>
      a instanceof CSSTransition && a.transitionProperty === 'grid-template-columns'))
  }
  await nav('组件库')
  await fit('按钮','页面状态')
  await resize(900)
  await fit('按钮','页面状态')
  await nav('设置')
  await pick('English')
  await nav('Components')
  await fit('Button','Page states')
  // The sidebar expands above 960px, leaving less room than the smallest window.
  await resize(961)
  await fit('Button','Page states')
  await resize(1200)
  await fit('Button','Page states')
})
