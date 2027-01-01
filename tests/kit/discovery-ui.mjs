// Only called on an isolated test scaffold. Query the actual portable Skill, then
// render the returned files unchanged in the same provider as a consumer app.
import { execFileSync } from 'node:child_process'
import { copyFileSync, readFileSync, writeFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import assert from 'node:assert/strict'

export async function exerciseDiscovery({browser,dir,tool,run,preview,output}) {
  function resolveTask(question, file) {
    const found=JSON.parse(execFileSync(process.execPath,
      [tool,'components',question,'--project',dir,'--brief','--json'],
      {encoding:'utf8',windowsHide:true}))
    assert.equal(found.target,'react')
    const item=found.items.find(entry=>entry.example===found.starter)
    assert.equal(item?.componentStatus,'available',question)
    assert.equal(item.exampleStatus,'available',question)
    copyFileSync(join(dirname(tool),'..',item.example),join(dir,'src',file))
  }
  resolveTask('加一页带开关的设置，改动自动保存，失败后能重试','settings.tsx')
  resolveTask('记录管理，分栏、空状态与编辑弹窗','inspector.tsx')
  writeFileSync(join(dir,'src/discovery.tsx'),`import {createRoot} from 'react-dom/client'
import {SereinProvider} from '@serein/ui'
import {defaults} from '@serein/tokens'
import '@serein/ui/styles.css'
import '@serein/layouts/styles.css'
import Settings from './settings'
import Inspector from './inspector'

createRoot(document.getElementById('root')!).render(
  <SereinProvider design={defaults} locale="zh-CN">
    <main style={{maxWidth:850,margin:'0 auto',padding:'clamp(18px,4vw,48px)',containerType:'inline-size'}}>
      <div style={{color:'var(--accent)',fontWeight:600,letterSpacing:1}}>Serein　/　${JSON.parse(readFileSync(join(dir,'package.json'),'utf8')).serein.version}</div>
      <h1 style={{margin:'8px 0 18px',fontSize:26}}>提醒设置</h1>
      <Settings/>
      <h2 style={{margin:'32px 0 14px',fontSize:20}}>文稿</h2>
      <Inspector/>
    </main>
  </SereinProvider>
)
`)
  const html=join(dir,'index.html')
  writeFileSync(html,readFileSync(html,'utf8').replace('./src/main.tsx','./src/discovery.tsx'))
  run('build')
  const server=await preview({root:dir,preview:{host:'127.0.0.1',port:0,open:false}})
  const page=await browser.newPage({viewport:{width:1060,height:815},colorScheme:'light'})
  const errors=[]
  page.on('pageerror',error=>errors.push(error.message))
  page.setDefaultTimeout(4500)
  const screen=async name=>{
    if(output)await page.screenshot({path:join(output,'react-'+name+'.png'),fullPage:true})
  }
  const button=name=>page.getByRole('button',{name,exact:true})
  const visible=text=>page.getByText(text,{exact:true}).waitFor({state:'visible'})
  const focused=locator=>locator.evaluate(el=>el===document.activeElement)
  try {
    await page.goto(server.resolvedUrls.local[0])
    await visible('更改后自动保存')
    const alerts=page.getByRole('switch',{name:'任务提醒'})
    const sound=page.getByRole('checkbox',{name:'播放提示音'})
    assert(await sound.isDisabled())
    await alerts.click()
    await visible('保存失败，已保留修改')
    assert(await alerts.isChecked())
    await visible('已写入的设置 · 关闭')
    await screen('failed')
    await sound.check()
    await visible('保存失败，已保留修改')
    await visible('已写入的设置 · 关闭')
    await button('重试').press('Enter')
    await visible('已保存')
    await visible('已写入的设置 · 提醒和提示音')
    assert(await focused(page.getByRole('region',{name:'任务提醒'})))
    await sound.uncheck()
    await visible('已写入的设置 · 仅提醒')
    await screen('saved')
    const open=button('编辑备注')
    await open.press('Enter')
    const note=page.getByRole('textbox',{name:'备注'})
    await note.waitFor()
    await button('取消').click()
    await page.getByRole('dialog').waitFor({state:'hidden'})
    assert(await focused(open))
    await open.click()
    await note.fill('暂存文字')
    await button('取消').click()
    await visible('放弃未保存的修改？')
    await button('继续编辑').press('Enter')
    assert.equal(await note.inputValue(),'暂存文字')
    await note.press('Escape')
    await button('放弃修改').press('Enter')
    await page.getByRole('dialog').waitFor({state:'hidden'})
    await visible('暂无备注')
    assert(await focused(open))
    await open.press('Enter')
    assert.equal(await note.inputValue(),'')
    await note.fill('会议纪要')
    await screen('editor')
    await button('保存').click()
    await visible('会议纪要')
    await button('展览清单').click()
    await visible('暂无备注')
    await page.getByRole('tab',{name:'附件'}).click()
    await visible('暂无附件')
    await page.emulateMedia({colorScheme:'dark',reducedMotion:'reduce'})
    await page.setViewportSize({width:390,height:820})
    await page.waitForFunction(()=>document.documentElement.style.colorScheme==='dark')
    await screen('narrow')
    const list=await page.getByRole('region',{name:'文稿',exact:true}).boundingBox()
    const detail=await page.getByRole('region',{name:'文稿详情',exact:true}).boundingBox()
    assert(detail.y >= list.y+list.height-1, 'Stack the detail panel below the list on a narrow viewport')
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    assert.deepEqual(errors,[])
    console.log('Discovered React samples · retained draft, keyboard retry, cancellation, focus and independent data verified')
  } finally {
    if(output)await screen('last')
    await page.close()
    await server.close()
  }
}
