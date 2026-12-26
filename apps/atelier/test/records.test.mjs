import assert from 'node:assert/strict'
import { scenario, until, eq } from './support.mjs'

async function records({page, nav}) {
  await nav('组件库')
  await page.getByRole('tab', {name:'管理记录', exact:true}).click()
  const table = page.getByRole('table', {name:'项目记录'})
  await table.waitFor()
  return table
}

await scenario('Records · the last of 180 records can be reached and archived without mounting all rows', async ctx => {
  const {page} = ctx
  const table = await records(ctx)
  const rows = table.getByRole('row')
  const viewport = page.getByRole('group', {name:'项目记录'})
  await table.getByText('记录 001', {exact:true}).waitFor()
  await until(async () => await rows.count() < 60, 'a bounded row window')
  await viewport.evaluate(el => {el.scrollTop = el.scrollHeight})
  const last = table.getByRole('row', {name:/记录 180/})
  await last.waitFor()
  assert.ok(await rows.count() < 60)
  await last.getByRole('button', {name:/更多操作/}).click()
  await page.getByRole('menuitem', {name:'归档', exact:true}).click()
  await last.getByText('已归档', {exact:true}).waitFor()
  eq(await table.getByText('已归档', {exact:true}).count(), 1)
})

await scenario('Records · right-click, Shift+F10 and More share the sorted record and restore focus on Escape', async ctx => {
  const {page} = ctx
  const table = await records(ctx)
  const sort = table.getByRole('button', {name:'名称', exact:true})
  await sort.click()
  await sort.click()
  const row = table.getByRole('row', {name:/记录 179/})
  const more = row.getByRole('button', {name:/更多操作/})
  await row.getByText('记录 179', {exact:true}).click({button:'right'})
  const menu = page.getByRole('menu', {name:/记录 179/})
  await menu.waitFor()
  await page.keyboard.press('Escape')
  await menu.waitFor({state:'hidden'})
  await until(() => more.evaluate(el => el === document.activeElement), 'focus on this row')
  await page.keyboard.press('Shift+F10')
  await menu.getByRole('menuitem', {name:'归档', exact:true}).waitFor()
  await until(() => menu.evaluate(el => el.contains(document.activeElement)), 'keyboard focus in menu')
  await menu.getByRole('menuitem', {name:'归档', exact:true}).press('Enter')
  await row.getByText('已归档', {exact:true}).waitFor()
  await more.click()
  await menu.getByRole('menuitem', {name:'取消归档'}).click()
  await row.getByText('在用', {exact:true}).waitFor()
})

await scenario('Records · selecting all after filtering archives only matches and can be reversed', async ctx => {
  const {page,b} = ctx
  const table = await records(ctx)
  const search = page.getByRole('searchbox', {name:'搜索记录'})
  const selectAll = table.getByRole('row').first().getByRole('checkbox')
  const first = table.getByRole('row', {name:/记录 001/})
  await first.getByRole('checkbox').check()
  await page.getByText('已选 1 / 180 条', {exact:true}).waitFor()
  await search.fill('城市影像')
  await page.getByText('已选 0 / 60 条', {exact:true}).waitFor()
  eq(await b('归档所选').isDisabled(), true)
  await selectAll.check()
  await page.getByText('已选 60 / 60 条', {exact:true}).waitFor()
  await b('归档所选').click()
  const archived = table.getByText('已归档', {exact:true})
  await until(async () => await archived.count() === 60, 'all 60 matches archived')
  await search.fill('')
  await first.getByText('在用', {exact:true}).waitFor()
  await table.getByRole('row', {name:/记录 002/}).getByText('已归档', {exact:true}).waitFor()
  await search.fill('城市影像')
  await selectAll.check()
  await b('取消归档所选').click()
  await until(async () => await archived.count() === 0, 'the archived records restored')
})

await scenario('Records · scrolling away dismisses the old menu without jumping back, and the last menu fits the window', async ctx => {
  const {page} = ctx
  const table = await records(ctx)
  const viewport = page.getByRole('group', {name:'项目记录'})
  await table.getByText('记录 001', {exact:true}).click({button:'right'})
  const menu = page.getByRole('menu')
  await menu.waitFor()
  await until(() => menu.evaluate(el => el.contains(document.activeElement)), 'menu focused before scrolling')
  await viewport.evaluate(el => {el.scrollTop = el.scrollHeight})
  const last = table.getByRole('row', {name:/记录 180/})
  await last.waitFor()
  await menu.waitFor({state:'hidden'})
  await until(() => viewport.evaluate(el => el === document.activeElement), 'focus stays in the scrolled table')
  const more = last.getByRole('button', {name:/更多操作/})
  await more.click({button:'right'})
  await menu.waitFor()
  await until(() => menu.evaluate(el => {
    const box = el.getBoundingClientRect()
    return box.left >= 0 && box.top >= 0 && box.right <= innerWidth && box.bottom <= innerHeight
  }), 'menu entirely on screen')
  await page.keyboard.press('Escape')
  await until(() => more.evaluate(el => el === document.activeElement), 'focus on the final record')
})

await scenario('Records · text selection keeps the system menu and a filtered row returns focus to its checkbox', async ctx => {
  const {page} = ctx
  const table = await records(ctx)
  const search = page.getByRole('searchbox', {name:'搜索记录'})
  await search.fill('017')
  const row = table.getByRole('row', {name:/记录 017/})
  const title = row.getByText('记录 017', {exact:true})
  const nativeMenu = el => el.dispatchEvent(new MouseEvent('contextmenu', {bubbles:true, cancelable:true}))
  eq(await search.evaluate(nativeMenu), true)
  const selected = await title.evaluate(el => {
    const selection = window.getSelection()
    selection.selectAllChildren(el)
    return selection.toString()
  })
  eq(selected, '记录 017')
  eq(await title.evaluate(nativeMenu), true)
  eq(await page.getByRole('menu').count(), 0)
  await page.evaluate(() => window.getSelection().removeAllRanges())
  const checkbox = row.getByRole('checkbox')
  await checkbox.press('Shift+F10')
  await page.getByRole('menu', {name:/记录 017/}).waitFor()
  await page.keyboard.press('Escape')
  await until(() => checkbox.evaluate(el => el === document.activeElement), 'focus on the original checkbox')
})

await scenario('Records · clearing a search with no matches returns to the first result and keeps search focus', async ctx => {
  const {page,b} = ctx
  const table = await records(ctx)
  const search = page.getByRole('searchbox', {name:'搜索记录'})
  await search.fill('找不到的项目')
  await table.getByText('没有匹配的记录', {exact:true}).waitFor()
  eq(await b('归档所选').isDisabled(), true)
  await b('清除搜索').click()
  await table.getByText('记录 001', {exact:true}).waitFor()
  eq(await search.inputValue(), '')
  eq(await search.evaluate(el => el === document.activeElement), true)
})

await scenario('Records · a shorter list keeps focus when scrolled and a different filter starts at the first match', async ctx => {
  const {page} = ctx
  const table = await records(ctx)
  const search = page.getByRole('searchbox', {name:'搜索记录'})
  await search.fill('城市影像')
  await table.getByText('记录 002', {exact:true}).click({button:'right'})
  const menu = page.getByRole('menu')
  await menu.waitFor()
  await until(() => menu.evaluate(el => el.contains(document.activeElement)), 'menu focused before scrolling')
  await table.getByText('记录 179', {exact:true}).evaluate(el => el.scrollIntoView({block:'nearest'}))
  await menu.waitFor({state:'hidden'})
  await until(() => table.evaluate(el => document.activeElement !== document.body &&
    document.activeElement.contains(el)), 'focus in the shorter list')
  await search.fill('展览手册')
  const first = table.getByText('记录 003', {exact:true})
  await until(() => first.evaluate(el => {
    const rect = el.getBoundingClientRect()
    return el.contains(document.elementFromPoint(rect.x + 5, rect.y + 5))
  }), 'first match visible')
})
