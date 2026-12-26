import assert from 'node:assert/strict'
import { join } from 'node:path'
import { readFile } from 'node:fs/promises'
import { scenario, eq } from './support.mjs'

await scenario('Workbench · export a single theme as CSS, preset, design data, TypeScript and Rust', async({page,proc,b,text,box},_,profile)=>{
  await page.getByRole('radio',{name:'海洋'}).click()
  await box('文件名').fill('harbor.rs')
  await proc.evaluate(({dialog},dir)=>{
    dialog.showSaveDialog=async(_,options)=>({filePath:dir+'/'+options.defaultPath,canceled:false})
  },profile)
  const formats=[
    ['Rust','rs',/accent: 0x1A60BDFF/],
    ['设计值 JSON','json',/"kind": "serein.design"/],
    ['TypeScript','ts',/export function resolveDesign/],
    ['主题预设 JSON','json',/"kind": "serein.theme"/],
    ['CSS 变量','css',/--serein-accent: #1A60BD/],
  ]
  for(const [label,ext,pattern] of formats){
    await page.getByRole('combobox',{name:'格式'}).click()
    await page.getByRole('option',{name:label,exact:true}).click()
    await b('预览代码').click()
    const contents=await page.locator('pre').textContent()
    assert.match(contents,pattern)
    await page.keyboard.press('Escape')
    await b('导出').click()
    await text('已导出 '+ext.toUpperCase()+' 文件').waitFor()
    const name=label==='设计值 JSON'?'harbor.tokens':'harbor'
    eq(await readFile(join(profile,name+'.'+ext),'utf8'),contents)
  }
})

await scenario('Library · settings card keyboard, validation, disabled controls and reduced motion',async({page,nav,pick,box,toggle,b,text})=>{
  await nav('组件库')
  await pick('设置卡片')
  const card=page.getByRole('region',{name:'自动备份'})
  const enabled=toggle('自动备份')
  const name=box('备份名称')
  await card.waitFor()
  await enabled.focus()
  await page.keyboard.press('Space')
  eq(await name.isDisabled(), true)
  eq(await b('试运行').isDisabled(),true)
  await page.keyboard.press('Space')
  await page.keyboard.press('Tab')
  eq(await name.evaluate(el=>el===document.activeElement),true)
  await name.fill('   ')
  await text('请输入备份名称').waitFor()
  eq(await b('试运行').isDisabled(),true)
  await name.fill('旅行照片')
  await b('试运行').hover()
  await b('试运行').click()
  await text('旅行照片 · 每 30 分钟备份一次').waitFor()
  await page.emulateMedia({reducedMotion:'reduce'})
  await page.waitForFunction(()=>document.documentElement.dataset.motion==='off')
  eq(await b('试运行').evaluate(el=>getComputedStyle(el).transitionDuration),'0s')
  await b('重置参数').click()
  eq(await name.inputValue(),'工作文稿')
})

await scenario('Library · selection supports multiple targets, a radio choice and notes',async({page,nav,pick,b,text,box})=>{
  await nav('组件库')
  await pick('选择')
  const select=page.getByRole('combobox',{name:'同步内容'})
  await select.click()
  await page.getByRole('option',{name:'照片'}).click()
  await page.keyboard.press('Escape')
  await page.getByRole('radio',{name:'仅手动'}).click()
  await box('备注').fill('仅在家中同步')
  await b('预览选择').click()
  await text('文稿、照片 · 仅手动').waitFor()
  eq(await box('备注').inputValue(),'仅在家中同步')
  await b('重置参数').click()
  eq(await box('备注').inputValue(),'')
})

await scenario('Library · transfer feedback previews loading, failure and recovery without file access',async({page,nav,pick,b,text})=>{
  await nav('组件库')
  await pick('进度反馈')
  const progress=page.getByRole('progressbar',{name:'导出进度'})
  eq(await progress.getAttribute('aria-valuenow'),'64')
  await pick('准备中')
  await text('正在整理文件').waitFor()
  await pick('失败')
  await text('目标文件夹不可用').waitFor()
  await b('重试').click()
  eq(await progress.getAttribute('aria-valuenow'),'64')
  await pick('完成')
  eq(await progress.getAttribute('aria-valuenow'),'100')
  await text('已导出 25 个文件').waitFor()
})

await scenario('Library · keyboard opens menu, Escape restores focus and actions update status',async({page,nav,pick,b,text})=>{
  await nav('组件库')
  await pick('操作菜单')
  const more=b('更多操作')
  await more.focus()
  await page.keyboard.press('Enter')
  await page.getByRole('menu').waitFor()
  await page.keyboard.press('Escape')
  await page.getByRole('menu').waitFor({state:'hidden'})
  await page.waitForFunction(()=>document.activeElement?.textContent?.includes('更多操作') && document.activeElement.tagName==='BUTTON')
  await more.click()
  await page.getByRole('menuitem',{name:'标为完成'}).click()
  await text('已完成').waitFor()
  await b('收藏').focus()
  await page.keyboard.press('Control+d')
  await b('取消收藏').waitFor()
  await b('取消收藏').click()
  await b('收藏').waitFor()
})

// Exercise the actual desktop controls and save operation. The only stand-in is
// the Windows destination picker, redirected to this test's private profile.
await scenario('Atelier · export the exact native preview fixture from the workbench', async({page,proc,b,box,text},_,profile)=>{
  await page.getByRole('radio',{name:'海洋'}).click()
  await text('舒适').click()
  await text('轻盈').click()
  const card=page.getByRole('slider',{name:'卡片圆角'})
  await card.press('End')
  await card.press('ArrowLeft')
  await card.press('ArrowLeft')
  const control=page.getByRole('slider',{name:'控件圆角'})
  await control.press('ArrowRight')
  await control.press('ArrowRight')
  await box('文件名').fill('海洋')
  await page.getByRole('combobox',{name:'格式'}).click()
  await page.getByRole('option',{name:'设计值 JSON',exact:true}).click()
  await proc.evaluate(({dialog},dir)=>{
    dialog.showSaveDialog=async(_,options)=>({filePath:dir+'/'+options.defaultPath,canceled:false})
  },profile)
  await b('导出').click()
  await text('已导出 JSON 文件').waitFor()
  const actual=await readFile(join(profile,'海洋.tokens.json'),'utf8')
  const expected=await readFile(new URL('../../../native/serein-native/tests/atelier.tokens.json',import.meta.url),'utf8')
  assert.equal(actual,expected.replaceAll('\r\n','\n'))
})
