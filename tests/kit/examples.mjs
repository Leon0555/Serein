// Compile the exact TSX files shown in Atelier with only the packaged project installed.
// Exercise the shared workspace in Edge and the generated Electron app. The Tauri
// renderer receives a window bridge stub here. Its Rust build runs in the Windows job.
import { portableApp } from './portable-app.mjs'
import { exerciseDiscovery } from './discovery-ui.mjs'
import { execFileSync } from 'node:child_process'
import { cpSync, mkdtempSync, readFileSync, writeFileSync, readdirSync, realpathSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { createRequire } from 'node:module'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'

const root = resolve(import.meta.dirname, '../..')
const kit = JSON.parse(readFileSync(join(root,'.cache/serein-kit.json'),'utf8'))
const tool = join(root, kit.folder, 'scripts/serein.mjs')
// On Windows, TEMP may contain an 8.3 alias. Use one physical path for
// Vite's HTML entry and its inline CSS modules.
const sandbox = mkdtempSync(join(process.env.RUNNER_TEMP || tmpdir(), 'Serein-examples-'))
const dir = join(realpathSync.native(sandbox), 'days')
const pnpm = process.env.npm_execpath
if (!pnpm) throw new Error('Run pnpm test:examples after pnpm kit')
execFileSync(process.execPath, [tool,'create',dir,'--target','react','--layout','sidebar',
  '--locale','zh-CN','--name','Days','--id','serein-test-days'], {stdio:'inherit',windowsHide:true})
function run(...args) {
  execFileSync(process.execPath, [pnpm,...args], {cwd:dir, stdio:'inherit', windowsHide:true})
}
run('install','--frozen-lockfile','--ignore-scripts',...(process.argv.includes('--offline') ? ['--offline'] : []))
const recipes = join(root,'apps/atelier/src/recipes')
const dest = join(dir,'src/examples')
cpSync(recipes, dest, {recursive:true})
cpSync(join(root,'tests/browser/src/public-ui.ts'), join(dest,'public-ui.ts'))
const samples = readdirSync(dest).filter(file=>file.endsWith('.tsx'))
assert(samples.length >= 12)
const atelier = createRequire(new URL('../../apps/atelier/package.json',import.meta.url))
const {chromium, _electron} = atelier('playwright')
const {preview} = await import(pathToFileURL(join(dir,'node_modules/vite/dist/node/index.js')).href)
const browser = await chromium.launch({channel:'msedge',headless:true})
try {
  run('build')
  console.log('Type-checked',samples.length,'standalone TSX examples')
  await otherProject()
  await exercise('sidebar')
  const config = join(dir,'project.json')
  writeFileSync(config,JSON.stringify({...JSON.parse(readFileSync(config,'utf8')),layout:'dashboard'}))
  run('build')
  await exercise('dashboard')
  await libraryProjects()
  await monitorProject()
  await exerciseDiscovery({browser,dir,tool,run,preview})
} finally {
  await browser.close()
}

async function exercise(layout) {
  const server = await preview({root:dir,preview:{host:'127.0.0.1',port:0,open:false}})
  const page = await browser.newPage({viewport:{width:1050,height:770}})
  try {
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    page.setDefaultTimeout(7000)
    const b=(name,el=page)=>el.getByRole('button',{name,exact:true})
    if(layout==='sidebar')await sameOrigin(server.resolvedUrls.local[0])
    await page.goto(server.resolvedUrls.local[0])
    await b('添加').waitFor()
    const list=Array.from({length:180},(_,i)=>({id:''+i,title:'记录 '+String(i+1).padStart(3,'0'),done:false}))
    await page.evaluate(items=>localStorage.setItem('serein.serein-test-days.items.v1',JSON.stringify(items)),list)
    await page.reload()
    await b('添加').waitFor()
    if(layout==='dashboard'){
      const table=page.getByRole('table',{name:'事项表'})
      await table.getByText('记录 001',{exact:true}).waitFor()
      const count=await table.getByRole('row').count()
      assert.ok(count<40,'Mounted '+count)
      const more=b('更多操作 · 记录 001')
      await more.press('Shift+F10')
      await page.getByRole('menuitem',{name:'完成',exact:true}).click()
      await table.getByText('已完成',{exact:true}).waitFor()
      await more.click()
      await page.getByRole('menuitem',{name:'删除',exact:true}).click()
      await b('撤销').click()
      await table.getByText('已完成',{exact:true}).waitFor()
      console.log('Bounded rows:',count)
    } else {
      await b('删除 记录 001').press('Enter')
      await page.waitForFunction(()=>document.activeElement?.textContent?.trim()==='记录 002')
      await b('删除 记录 002').click()
      await b('撤销').click()
      await b('记录 002').waitFor()
      await b('撤销').click()
      await b('记录 001').waitFor()
      await b('添加').click()
      const dlg=page.getByRole('dialog')
      const box=dlg.getByRole('textbox')
      await box.fill('本地清单')
      await b('取消',dlg).click()
      await b('继续编辑',dlg).click()
      assert.equal(await box.inputValue(),'本地清单')
      await box.dispatchEvent('keydown',{key:'Enter',code:'Enter',isComposing:true})
      assert.equal(await box.isVisible(),true)
      await b('添加',dlg).click()
      await b('本地清单').waitFor()
      await b('删除 记录 001').click()
      await b('设置').click()
      await b('清单').click()
      await b('撤销').click()
      await b('记录 001').waitFor()
      await b('删除 记录 001').click()
      // Wait for the delete to commit before injecting an error into the undo write.
      await b('记录 001').waitFor({state:'hidden'})
      await b('撤销').waitFor()
      await page.evaluate(()=>{
         const write=Storage.prototype.setItem
         Storage.prototype.setItem=function(key,value){
           if(key==='serein.serein-test-days.items.v1'){Storage.prototype.setItem=write;throw new Error('Simulated unavailable storage')}
           return write.call(this,key,value)
         }
      })
      await b('撤销').click()
      await b('重试').click()
      await b('记录 001').waitFor()
      await page.reload()
      await b('记录 001').waitFor()
      const first=await page.evaluate(()=>JSON.parse(localStorage.getItem('serein.serein-test-days.items.v1')).map(row=>row.title))
      assert.deepEqual(first.slice(0,3),['本地清单','记录 001','记录 002'])
      await b('删除 记录 001').click()
      await b('记录 001').waitFor({state:'hidden'})
      await b('撤销').waitFor()
      // A second tab or damaged profile must never be overwritten by an old undo closure.
      const snapshot=await page.evaluate(()=>{
        const before=localStorage.getItem('serein.serein-test-days.items.v1')
        localStorage.setItem('serein.serein-test-days.items.v1','broken')
        return before
      })
      await b('撤销').click()
      // Confirm the rejected undo before repairing storage for the retry.
      await b('重试').waitFor()
      assert.equal(await page.evaluate(()=>localStorage.getItem('serein.serein-test-days.items.v1')),'broken')
      await page.evaluate(before=>localStorage.setItem('serein.serein-test-days.items.v1',before),snapshot)
      await b('重试').click()
      await b('记录 001').waitFor()
      console.log('Undo, preserve drafts, retry a failed write, navigate back and reopen OK')
    }
    assert.deepEqual(errors,[])
  } finally {
    await page.close()
    await server.close()
  }
}


// The second project uses the same display name, origin and dependencies, but a different --id.
async function otherProject() {
  const folder=join(realpathSync.native(sandbox),'other')
  execFileSync(process.execPath,[tool,'create',folder,'--target','react','--layout','sidebar',
    '--locale','zh-CN','--name','Days','--id','serein-test-hours'],{stdio:'inherit',windowsHide:true})
  const task=(...args)=>execFileSync(process.execPath,[pnpm,...args],{cwd:folder,windowsHide:true,stdio:'inherit'})
  task('install','--offline','--frozen-lockfile','--ignore-scripts')
  task('exec','vite','build','--logLevel','error')
  cpSync(join(folder,'dist'),join(dir,'dist/other'),{recursive:true})
}

async function sameOrigin(url) {
  const context=await browser.newContext()
  context.setDefaultTimeout(5500)
  const button=(container,name)=>container.getByRole('button',{name,exact:true})
  async function open(path=''){
    const page=await context.newPage()
    await page.goto(url+path)
    await button(page,'添加').waitFor()
    return page
  }
  async function draft(page,title){
    await button(page,'添加').click()
    const dialog=page.getByRole('dialog')
    await dialog.getByRole('textbox').fill(title)
    return button(dialog,'添加')
  }
  try {
    const keyboard=await open()
    const addButton=button(keyboard,'添加')
    await addButton.press('Enter')
    const editor=keyboard.getByRole('dialog').getByRole('textbox')
    await keyboard.waitForFunction(()=>document.activeElement?.matches('input'))
    await editor.fill('中文输入')
    await editor.dispatchEvent('keydown',{key:'Enter',isComposing:true})
    assert.equal(await editor.inputValue(),'中文输入')
    await editor.press('Enter')
    await button(keyboard,'中文输入').waitFor()
    await keyboard.waitForFunction(()=>document.activeElement?.textContent?.trim()==='添加')
    await addButton.press('Enter')
    await editor.press('Escape')
    await keyboard.getByRole('dialog').waitFor({state:'hidden'})
    await keyboard.waitForFunction(()=>document.activeElement?.textContent?.trim()==='添加')
    await button(keyboard,'删除 中文输入').press('Enter')
    await button(keyboard,'中文输入').waitFor({state:'hidden'})
    await keyboard.waitForFunction(()=>document.activeElement?.textContent?.trim()==='添加')
    await keyboard.close()
    const a=await open(), b=await open()
    const [left,right]=await Promise.all([draft(a,'第一项'),draft(b,'第二项')])
    await Promise.all([left.click(),right.click()])
    await button(a,'第一项').waitFor()
    await button(b,'第二项').waitFor()
    const fresh=await open()
    assert.equal(await fresh.locator('.item-check').count(),2,'Both concurrent additions must persist')
    await button(a,'第二项').waitFor()
    await button(b,'第一项').waitFor()
    await button(a,'删除 第一项').click()
    await button(b,'第一项').waitFor({state:'hidden'})
    await button(b,'第二项').click()
    await button(b,'第二项').and(b.locator('[aria-pressed=true]')).waitFor()
    await button(a,'撤销').click()
    await button(b,'第一项').waitFor()
    await fresh.reload()
    await button(fresh,'第一项').waitFor()
    assert.equal(await button(fresh,'第二项').getAttribute('aria-pressed'),'true')
    await button(a,'设置').click()
    await button(a,'鸢尾').click()
    await b.locator('html[data-palette="iris"]').waitFor()
    const other=await open('other/index.html')
    assert.equal(await other.locator('.item-check').count(),0)
    assert.notEqual(await other.locator('html').getAttribute('data-palette'),'iris')
    await (await draft(other,'另一个项目')).click()
    await button(other,'另一个项目').waitFor()
    await fresh.reload()
    await button(fresh,'第一项').waitFor()
    assert.equal(await fresh.locator('.item-check').count(),2)
    // Unscoped 2.6.0 data has no provable owner. Never import it into either app.
    await b.evaluate(()=>localStorage.setItem('app.items.v1','[{"id":"old","title":"旧数据","done":false}]'))
    await b.reload()
    await button(b,'第一项').waitFor()
    assert.equal(await button(b,'旧数据').count(),0)
    assert.equal(await b.evaluate(()=>JSON.parse(localStorage.getItem('app.items.v1'))[0].title),'旧数据')
    const unsupported=await context.newPage()
    await unsupported.addInitScript(()=>Object.defineProperty(navigator,'locks',{value:undefined}))
    await unsupported.goto(url)
    await (await draft(unsupported,'未提交的草稿')).click()
    const dialog=unsupported.getByRole('dialog')
    await dialog.getByRole('alert').filter({hasText:'Web Locks'}).waitFor()
    assert.equal(await dialog.getByRole('textbox').inputValue(),'未提交的草稿')
    await fresh.reload()
    await button(fresh,'第一项').waitFor()
    assert.equal(await button(fresh,'未提交的草稿').count(),0)
    // Hold the actual browser lock until the next edit or confirmed discard.
    const listKey='serein.serein-test-days.items.v1'
    const hold=()=>a.evaluate(key=>new Promise(ready=>{
      void navigator.locks.request(key,()=>new Promise(release=>{window.releaseItems=release;ready()}))
    }),listKey)
    const release=()=>a.evaluate(async key=>{
      window.releaseItems()
      await navigator.locks.request(key,()=>{})
    },listKey)
    const queued=()=>a.waitForFunction(async key=>(await navigator.locks.query()).pending.some(x=>x.name===key),listKey)
    await hold()
    await (await draft(b,'提交时的内容')).click()
    await queued()
    const input=b.getByRole('dialog').getByRole('textbox')
    await input.fill('后续的草稿')
    await release()
    await button(fresh,'提交时的内容').waitFor()
    assert.equal(await input.inputValue(),'后续的草稿','A late save must not close or clear a newer draft')
    await hold()
    await button(b.getByRole('dialog'),'添加').click()
    await queued()
    await button(b.getByRole('dialog'),'取消').click()
    await button(b,'放弃修改').click()
    await release()
    assert.ok(!(await b.evaluate(k=>localStorage.getItem(k),listKey)).includes('后续的草稿'),'Discarded submission wrote after cancel')
    // Force a late storage event. Changing density must not undo the other tab's palette.
    await button(b,'设置').click()
    await b.evaluate(()=>window.addEventListener('storage',event=>event.stopImmediatePropagation(),{capture:true}))
    await button(a,'海洋').click()
    await fresh.locator('html[data-palette="ocean"]').waitFor()
    await b.getByText('紧凑',{exact:true}).click()
    const prefKey='serein.serein-test-days.preferences.v1'
    await b.waitForFunction(k=>JSON.parse(localStorage.getItem(k)).design.density==='compact',prefKey)
    assert.equal(await b.evaluate(k=>JSON.parse(localStorage.getItem(k)).design.theme,prefKey),'ocean')
    for(const ids of [['x','x'],['   ','valid']]){
      const source=JSON.stringify(ids.map((id,i)=>({id,title:'保存原文'+i,done:false})))
      await fresh.evaluate(([key,value])=>localStorage.setItem(key,value),[listKey,source])
      await fresh.reload()
      await fresh.getByText('暂时无法读取本机清单').waitFor()
      assert.equal(await fresh.locator('.item-row').count(),0)
      assert.equal(await fresh.evaluate(k=>localStorage.getItem(k),listKey),source)
    }
    console.log('Same-origin projects, concurrent tabs, deletion, undo, themes and legacy storage OK')
  } finally { await context.close() }
}

// The optional page must survive moving the Skill and creating any React host.
// Include its smallest copyable example in strict type checking, with only public dependencies.
async function libraryProjects() {
  for (const target of ['react','desktop','tauri']) {
    const folder=join(realpathSync.native(sandbox),'library-'+target)
    const cli=(...args)=>execFileSync(process.execPath,[tool,...args],{cwd:sandbox,windowsHide:true,encoding:'utf8'})
    cli('create',folder,'--target',target,'--layout','assets','--name','Material','--id','material-'+target)
    const index=JSON.parse(cli('components','--project',folder,'--json'))
    const examples=new Set(index.items.filter(item=>item.exampleStatus==='available').map(item=>item.example))
    for(const example of examples)
      cpSync(join(root,kit.folder,example),join(folder,'src',example.split('/').pop()))
    const task=(...args)=>execFileSync(process.execPath,[pnpm,...args],{cwd:folder,windowsHide:true,stdio:'inherit'})
    task('install','--frozen-lockfile','--ignore-scripts',...(process.argv.includes('--offline')?['--offline']:[]))
    task(target==='tauri'?'build:ui':'build')
    console.log('Asset library:',target,'UI and public TSX example built')
    if (target === 'desktop') {
      await electronKeys(folder)
      await portableApp(folder,_electron,atelier('electron'))
      continue
    }
    if (target === 'tauri') {
      await tauriKeys(folder)
      continue
    }
    // A second entry exercises the actual indexed DataGrid recipe in the generated host.
    const workspace=join(folder,'src/workspace.tsx')
    const sample=index.items.find(item=>item.id==='grid').example.split('/').pop().replace(/\.tsx$/,'')
    const body=readFileSync(workspace,'utf8')
    writeFileSync(workspace,"import Records from './"+sample+"'\n"+body.replace('  return <AssetLibrary', "  if (location.hash === '#records') return <Records/>\n  return <AssetLibrary"))
    task('build')
    const server=await preview({root:folder,preview:{host:'127.0.0.1',port:0,open:false}})
    const page=await browser.newPage({viewport:{width:1010,height:736}})
    const errors=[]
    page.on('pageerror',error=>errors.push(error.message))
    page.setDefaultTimeout(6000)
    try {
      await page.goto(server.resolvedUrls.local[0])
      const next=page.getByRole('button',{name:'转到下一页'})
      await next.click()
      await next.click()
      await page.getByText('说明.txt',{exact:true}).waitFor()
      assert.equal(await page.getByRole('tree').locator('.astryx-tree-list-guide').count(),0)
      await page.getByRole('treeitem',{name:'待整理',exact:true}).click()
      await page.getByText('此目录为空',{exact:true}).waitFor()
      assert.equal(await next.count(),0)
      await page.getByRole('treeitem',{name:'品牌',exact:true}).click()
      await page.getByText('角标.png',{exact:true}).waitFor()
      const row=name=>page.getByRole('button',{name,exact:true})
      await row('角标.png').press('F2')
      const filename=page.getByRole('textbox',{name:'新文件名'})
      await filename.fill('旧字标.svg')
      await filename.press('Enter')
      await page.getByRole('region',{name:'素材文件'}).getByRole('alert').filter({hasText:'此目录已有同名文件'}).waitFor()
      await filename.press('Escape')
      await checkBatch(page)
      const type = page.getByRole('button',{name:'文件类型',exact:true})
      const command = page.getByRole('button',{name:'命令面板',exact:true})
      const time = page.getByRole('textbox',{name:'更新不早于'})
      await next.click()
      await next.click()
      await type.click()
      await page.getByRole('option',{name:'PNG'}).click()
      await page.getByPlaceholder('搜索类型').fill('svg')
      await page.getByRole('option',{name:'SVG'}).click()
      await page.keyboard.press('Escape')
      await page.getByText('共 5 项',{exact:true}).waitFor()
      await time.fill('09:30')
      await time.press('Enter')
      await page.getByText('共 3 项',{exact:true}).waitFor()
      for (const file of ['落霞.svg','启动画面.png','托盘.png']) await page.getByText(file,{exact:true}).waitFor()
      await time.fill('24:00')
      await time.press('Tab')
      await page.getByText('请修正时间后查看结果').waitFor()
      await time.fill('23:59')
      await time.press('Tab')
      await page.getByText('没有匹配的文件').waitFor()
      const dialog=page.getByRole('dialog')
      const reserved=await page.evaluate(()=>{
        const k=new KeyboardEvent('keydown',{key:'k',ctrlKey:true,cancelable:true,bubbles:true})
        window.dispatchEvent(k)
        return k.defaultPrevented
      })
      assert.equal(reserved,false)
      assert.equal(await dialog.count(),0)
      await command.click()
      await dialog.getByRole('combobox').fill('清除筛选')
      await dialog.getByRole('option',{name:'清除筛选'}).click()
      await dialog.waitFor({state:'hidden'})
      await page.getByText('共 7 项',{exact:true}).waitFor()
      await page.getByText('角标.png',{exact:true}).waitFor()
      assert.equal(await time.inputValue(),'')
      await page.setViewportSize({width:580,height:690})
      const more=page.getByRole('button',{name:'显示上级目录'})
      await more.click()
      await page.getByRole('menuitem',{name:'设计',exact:true}).click()
      await page.getByText('此目录为空',{exact:true}).waitFor()
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true)
      await page.setViewportSize({width:1080,height:780})
      await page.goto(server.resolvedUrls.local[0]+'#records')
      await page.reload()
      const record=page.getByRole('row',{name:/记录 001/})
      await record.getByRole('checkbox').check()
      await page.getByRole('button',{name:'归档所选',exact:true}).click()
      await record.getByText('已归档',{exact:true}).waitFor()
      await record.getByRole('button',{name:/更多操作/}).click()
      await page.getByRole('menuitem',{name:'查看详情'}).click()
      await page.getByRole('dialog').waitFor()
      await page.keyboard.press('Escape')
      await page.getByRole('dialog').waitFor({state:'hidden'})
      assert.deepEqual(errors,[])
      console.log('Browser: asset page, filter intersection, time validation, menu and browser shortcut OK')
    } finally {
      await page.close()
      await server.close()
    }
  }
}

// Observe only the accessible surface. The middle row must survive the operation.
async function checkBatch(page) {
  const files=page.getByRole('region',{name:'素材文件'})
  const list=files.getByRole('list',{name:'文件列表'})
  const row=name=>list.getByRole('button',{name,exact:true})
  const action=name=>page.getByRole('button',{name,exact:true})
  const names=['角标.png','旧字标.svg','落霞.svg']
  const labels=pressed=>list.getByRole('button',{pressed}).evaluateAll(rows=>rows.map(r=>r.getAttribute('aria-label')))
  await row(names[0]).click()
  await row(names[2]).click({modifiers:['Shift']})
  assert.deepEqual(await labels(true),names)
  await row(names[1]).click({modifiers:['Control']})
  await page.getByText('已选 2 项',{exact:true}).waitFor()
  assert.deepEqual(await labels(true),[names[0],names[2]])
  assert.equal(await action('移出素材库').isEnabled(),true)
  assert.equal(await page.getByRole('button',{name:'重命名',exact:true,disabled:false}).count(),0)
  await action('移出素材库').click()
  await page.getByText('已移出 2 项',{exact:true}).waitFor()
  assert.equal(await row(names[0]).count()+await row(names[2]).count(),0)
  const focused=el=>el.evaluate(node=>node===document.activeElement)
  assert.equal(await focused(row(names[1])),true)
  await row(names[1]).press('Space')
  await action('移出素材库').click()
  await row(names[1]).waitFor({state:'hidden'})
  await action('撤销移出').click()
  await row(names[1]).waitFor()
  assert.equal(await row(names[0]).count()+await row(names[2]).count(),0)
  await page.getByText('还可恢复 2 项',{exact:true}).waitFor()
  await action('撤销移出').click()
  await row(names[2]).waitFor()
  assert.deepEqual(await labels(undefined),names)
  assert.equal(await focused(row(names[0])),true)

  const clock=files.getByRole('textbox',{name:'更新不早于'})
  await clock.fill('24:00')
  await clock.press('Tab')
  assert.equal(await clock.getAttribute('aria-invalid'),'true')
  assert.equal(await focused(action('清除 更新不早于')),true)
  await page.keyboard.press('Tab')
  assert.equal(await focused(action('选择时间')),true)
  await action('清除 更新不早于').press('Enter')
  assert.equal(await focused(clock),true)
  assert.equal(await clock.getAttribute('aria-invalid'),null)
  await row(names[0]).waitFor()
}

async function checkCommandKeys(page) {
  page.setDefaultTimeout(9000)
  await checkBatch(page)
  const time = page.getByRole('textbox',{name:'更新不早于'})
  const dialog = page.getByRole('dialog')
  const search = dialog.getByRole('combobox')
  const type = page.getByRole('button',{name:'文件类型',exact:true})
  await page.getByText('共 7 项',{exact:true}).waitFor()
  await page.getByRole('button',{name:'命令面板',exact:true}).waitFor()
  await type.focus()
  await page.keyboard.press('Control+k')
  await search.waitFor()
  await page.keyboard.press('Control+k')
  assert.equal(await dialog.count(),1)
  await search.fill('clear filters')
  await dialog.getByText('没有匹配的页面或操作',{exact:true}).waitFor()
  await search.press('Escape')
  await dialog.waitFor({state:'hidden'})
  await page.waitForFunction(el=>document.activeElement===el,await type.elementHandle())
  await page.keyboard.press('Control+k')
  await search.fill('updated since')
  await search.press('Enter')
  await dialog.waitFor({state:'hidden'})
  await page.waitForFunction(el=>document.activeElement===el,await time.elementHandle())
  await time.fill('09:30')
  await time.press('Tab')
  await page.getByText('共 5 项',{exact:true}).waitFor()
  await page.keyboard.press('Control+k')
  await search.fill('清除筛选')
  await search.dispatchEvent('keydown',{key:'Enter',code:'Enter',isComposing:true})
  assert.equal(await dialog.count(),1)
  await search.press('Enter')
  await page.getByText('共 7 项',{exact:true}).waitFor()
  assert.equal(await time.inputValue(),'')
  await page.keyboard.press('Control+k')
  await search.fill('extension')
  await search.press('Enter')
  const list = page.getByRole('listbox')
  await list.waitFor()
  await page.keyboard.press('Control+k')
  assert.equal(await dialog.count(),0)
  await list.getByRole('option',{name:'SVG'}).click()
  await page.keyboard.press('Escape')
  await page.getByText('共 2 项',{exact:true}).waitFor()
}

async function electronKeys(folder) {
  const proc=await _electron.launch({executablePath:atelier('electron'),
    args:['--user-data-dir='+join(folder,'test-profile'),folder],timeout:28000})
  try {
    const page = await proc.firstWindow({timeout:15000})
    await checkCommandKeys(page)
    console.log('Electron: generated desktop asset shortcuts OK')
  } finally { await proc.close() }
}

// Test the generated Tauri front-end in Edge. Rust compilation is a separate Windows check.
async function tauriKeys(folder) {
  const server = await preview({root:folder,preview:{host:'127.0.0.1',port:0,open:false}})
  const page = await browser.newPage({viewport:{width:1120,height:750}})
  try {
    await page.addInitScript(()=>{
      window.readyCalls=0
      window.revealed=false
      window.frameCalls=0
      const fail=location.search.slice(1)
      window.__TAURI__={core:{async invoke(name,args) {
        if (name==='caption'&&args.action==='ready') {
          if (++window.readyCalls===1 && fail==='ready') throw Error('Temporary show failure')
          window.revealed=true
          return
        }
        if (name==='frame'&&++window.frameCalls===1) {
          if (fail==='frame') throw Error('Temporary frame failure')
          if (fail==='slow') return new Promise(()=>{})
        }
        if (name==='app_info') return {id:'local.serein.preview',version:'0.1.0'}
        if (name==='initial_size' && fail==='size') return new Promise(()=>{})
        if (name==='initial_size'||name==='caption') return
        if (name==='frame') return {width:innerWidth,height:innerHeight,scale:1,shaped:true,
          shadow:true,snapped:false,maximized:false}
        throw Error('Unexpected Tauri command: '+name)
      }}}
    })
    await page.goto(server.resolvedUrls.local[0])
    await checkCommandKeys(page)
    await page.waitForFunction(()=>window.revealed)
    for (const fault of ['frame','ready','slow','size']) {
      await page.goto(server.resolvedUrls.local[0]+'?'+fault)
      await page.waitForFunction(()=>window.revealed,null,{timeout:4000})
      assert.equal(await page.evaluate(()=>window.readyCalls),fault==='ready'?2:1)
      await page.getByRole('button',{name:'命令面板',exact:true}).click()
      await page.getByRole('dialog').waitFor()
    }
    console.log('Tauri UI with simulated bridge: commands, failed frame, delayed frame and ready retry OK')
  } finally { await page.close(); await server.close() }
}

async function monitorProject() {
  const folder=join(realpathSync.native(sandbox),'monitoring')
  const cli=(...args)=>execFileSync(process.execPath,[tool,...args],{cwd:sandbox,windowsHide:true,encoding:'utf8'})
  cli('create',folder,'--target','react','--layout','monitoring','--id','serein-monitor')
  const example=JSON.parse(cli('components','环图','--project',folder,'--json')).items[0].example
  cpSync(join(root,kit.folder,example),join(folder,'src/charts.tsx'))
  const task=(...args)=>execFileSync(process.execPath,[pnpm,...args],{cwd:folder,windowsHide:true,stdio:'inherit'})
  task('install','--frozen-lockfile','--ignore-scripts',...(process.argv.includes('--offline')?['--offline']:[]))
  task('build')
  const notices=readFileSync(join(folder,'dist/THIRD-PARTY.md'),'utf8')
  assert.ok(notices.includes('Apache ECharts · NOTICE') && notices.includes('licenses/LICENSE-d3'))
  const server=await preview({root:folder,preview:{host:'127.0.0.1',port:0,open:false}})
  const page=await browser.newPage({viewport:{width:1120,height:810}})
  try {
    await page.goto(server.resolvedUrls.local[0])
    const chart=page.getByRole('slider',{name:'服务请求'})
    await chart.press('Enter',{timeout:8000})
    await page.getByRole('button',{name:'恢复实时',exact:true}).click({timeout:4000})
    console.log('Monitoring project, indexed TypeScript example and chart notices verified')
  } finally {
    await page.close()
    await server.close()
  }
}
