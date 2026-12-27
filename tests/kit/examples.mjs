// Compile the exact TSX files shown in Atelier with only the packaged project installed.
// Exercise the shared workspace in a browser. Native hosts have their own checks.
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
const {chromium} = createRequire(new URL('../../apps/atelier/package.json',import.meta.url))('playwright')
const {preview} = await import(pathToFileURL(join(dir,'node_modules/vite/dist/node/index.js')).href)
const browser = await chromium.launch({channel:'msedge',headless:true})
try {
  run('build')
  console.log('Type-checked',samples.length,'standalone TSX examples')
  await exercise('sidebar')
  const config = join(dir,'project.json')
  writeFileSync(config,JSON.stringify({...JSON.parse(readFileSync(config,'utf8')),layout:'dashboard'}))
  run('build')
  await exercise('dashboard')
  await libraryProjects()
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
    await page.goto(server.resolvedUrls.local[0])
    await b('添加').waitFor()
    const list=Array.from({length:180},(_,i)=>({id:''+i,title:'记录 '+String(i+1).padStart(3,'0'),done:false}))
    await page.evaluate(items=>localStorage.setItem('app.items.v1',JSON.stringify(items)),list)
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
      await b('删除 记录 001').click()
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
      await page.evaluate(()=>{
         const write=Storage.prototype.setItem
         Storage.prototype.setItem=function(key,value){
           if(key==='app.items.v1'){Storage.prototype.setItem=write;throw new Error('Simulated unavailable storage')}
           return write.call(this,key,value)
         }
      })
      await b('撤销').click()
      await b('重试').click()
      await b('记录 001').waitFor()
      await page.reload()
      await b('记录 001').waitFor()
      const first=await page.evaluate(()=>JSON.parse(localStorage.getItem('app.items.v1')).map(row=>row.title))
      assert.deepEqual(first.slice(0,3),['本地清单','记录 001','记录 002'])
      await b('删除 记录 001').click()
      // A second tab or damaged profile must never be overwritten by an old undo closure.
      const snapshot=await page.evaluate(()=>{
        const before=localStorage.getItem('app.items.v1')
        localStorage.setItem('app.items.v1','broken')
        return before
      })
      await b('撤销').click()
      assert.equal(await page.evaluate(()=>localStorage.getItem('app.items.v1')),'broken')
      await page.evaluate(before=>localStorage.setItem('app.items.v1',before),snapshot)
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

// The optional page must survive moving the Skill and creating any React host.
// Include its smallest copyable example in strict type checking, with only public dependencies.
async function libraryProjects() {
  for (const target of ['react','desktop','tauri']) {
    const folder=join(realpathSync.native(sandbox),'library-'+target)
    const cli=(...args)=>execFileSync(process.execPath,[tool,...args],{cwd:sandbox,windowsHide:true,encoding:'utf8'})
    cli('create',folder,'--target',target,'--layout','assets','--name','Material','--id','material-'+target)
    const index=JSON.parse(cli('components','文件树','--project',folder,'--json'))
    const file=join(root,kit.folder,index.items[0].example)
    cpSync(file,join(folder,'src/Browse.tsx'))
    const task=(...args)=>execFileSync(process.execPath,[pnpm,...args],{cwd:folder,windowsHide:true,stdio:'inherit'})
    task('install','--frozen-lockfile','--ignore-scripts',...(process.argv.includes('--offline')?['--offline']:[]))
    task(target==='tauri'?'build:ui':'build')
    console.log('Asset library:',target,'UI and public TSX example built')
    if (target!=='react') continue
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
      await page.keyboard.press('Control+k')
      await page.getByRole('dialog').waitFor()
      await page.keyboard.press('Escape')
      await page.getByRole('dialog').waitFor({state:'hidden'})
      await page.setViewportSize({width:580,height:690})
      const more=page.getByRole('button',{name:'显示上级目录'})
      await more.click()
      await page.getByRole('menuitem',{name:'设计',exact:true}).click()
      await page.getByText('此目录为空',{exact:true}).waitFor()
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true)
      assert.deepEqual(errors,[])
      console.log('Browser: asset page, empty folder, pager, keyboard commands and compact menu OK')
    } finally {
      await page.close()
      await server.close()
    }
  }
}
