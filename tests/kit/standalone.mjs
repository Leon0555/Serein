// Cross-workspace acceptance, with a fresh home, local caches, and no development credentials.
import assert from 'node:assert/strict'
import { portableApp } from './portable-app.mjs'
import { execFileSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { mkdtempSync, mkdirSync, existsSync, cpSync, readFileSync, writeFileSync, readdirSync, appendFileSync, realpathSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { createHash } from 'node:crypto'
import { tmpdir } from 'node:os'
import { parseArgs } from 'node:util'

const root=resolve(import.meta.dirname,'../..')
const {values}=parseArgs({options:{existing:{type:'boolean'},'registry-cache':{type:'string'},online:{type:'boolean'},baseline:{type:'boolean'},previous:{type:'string'},'store-dir':{type:'string'},kit:{type:'string'},react:{type:'boolean'}}})
// Windows TEMP may use an 8.3 alias. Vite must index inline CSS and HTML under the same path.
const area=realpathSync.native(mkdtempSync(join(process.env.RUNNER_TEMP || tmpdir(),'Serein-standalone-')))
console.log('QA area',area)
const read=(path)=>readFileSync(path,'utf8')
const json=(path)=>JSON.parse(read(path))
const sha=file=>createHash('sha256').update(readFileSync(file)).digest('hex')
const {chromium,_electron}=createRequire(join(root,'apps/atelier/package.json'))('playwright')
const current=values.kit?resolve(values.kit):join(root,json(join(root,'.cache/serein-kit.json')).folder)
const version=json(join(current,'assets/index.json')).version
const old=values.previous?resolve(values.previous):values.baseline?join(root,json(join(root,'.cache/serein-test-kit.json')).folder):null
const local=join(area,'tool')
cpSync(current,local,{recursive:true})
const scripts=join(local,'scripts/serein.mjs')
const original=join(area,'old')
if(old)cpSync(old,original,{recursive:true})
const runEnv=Object.fromEntries(Object.entries(process.env).filter(([key])=>
  /^(systemroot|windir|comspec|systemdrive|temp|tmp|os|processor_architecture|number_of_processors|pathext|path)$/i.test(key)))
Object.assign(runEnv,{
  USERPROFILE:area,HOME:area,APPDATA:join(area,'roaming'),LOCALAPPDATA:join(area,'local'),
  XDG_CONFIG_HOME:join(area,'config'),NPM_CONFIG_USERCONFIG:join(area,'empty.npmrc'),
  CI:'true',GIT_TERMINAL_PROMPT:'0',GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:join(area,'empty.gitconfig'),
})
for(const key of ['APPDATA','LOCALAPPDATA','XDG_CONFIG_HOME'])mkdirSync(runEnv[key])
writeFileSync(runEnv.NPM_CONFIG_USERCONFIG,'')
writeFileSync(runEnv.GIT_CONFIG_GLOBAL,'')
if(!values.react&&!values.existing){
  const runtime=process.env.electron_config_cache ?? join(root,'.cache/electron')
  const cache=join(area,'electron-cache')
  if(existsSync(runtime))cpSync(runtime,cache,{recursive:true,filter:file=>!file.endsWith('.zip')||file.includes('electron-v')})
  runEnv.electron_config_cache=cache
}
const pnpm=process.env.npm_execpath
if(!pnpm||!pnpm.endsWith('pnpm.cjs')&&!pnpm.endsWith('pnpm.mjs')&&!pnpm.endsWith('pnpm.js'))throw Error('Use pnpm test:standalone')
const store=values['store-dir']
if(store) runEnv.PNPM_CONFIG_STORE_DIR=resolve(store)
function invoke(cwd,...args){
  let stdout
  try{
    stdout=execFileSync(process.execPath,args,{cwd,windowsHide:true,env:runEnv,encoding:'utf8',
      stdio:['ignore','pipe','inherit'],timeout:180000})
  }catch(error){throw Error((error.stdout || error.message).slice(-1100))}
  if(/circular chunk|chunk[s]? (is|are) larger/i.test(stdout))throw Error('Build chunk warning')
  return stdout
}
function build(dir,expected){
  invoke(dir,pnpm,'install','--frozen-lockfile','--ignore-scripts',
    ...(values.online?['--registry=https://registry.npmjs.org/']:['--offline']),
    ...(store?['--store-dir',resolve(store)]:[]),
    ...(values['registry-cache']?['--config.cache-dir='+resolve(values['registry-cache'])]:[]))
  const modules=join(dir,'node_modules','@serein')
  const pkgs=readdirSync(modules)
  assert.equal(pkgs.length,values.react?4:5)
  for(const name of pkgs)assert.equal(json(join(modules,name,'package.json')).version,expected)
  invoke(dir,pnpm,'run','build')
  assert.ok(existsSync(join(dir,'dist','THIRD-PARTY.md')))
  if (existsSync(join(dir,'SEREIN-LICENSE.md'))) assert.equal(read(join(dir,'dist','SEREIN-LICENSE.md')),read(join(dir,'SEREIN-LICENSE.md')))
  assert.ok(existsSync(join(dir,'dist','app.png')))
  const content=readdirSync(join(dir,'dist/assets')).filter(n=>n.endsWith('.js')).map(n=>read(join(dir,'dist/assets',n))).join('')
  for(const key of [root.split('\\').join('/'),root,area,'Serein Atelier','Winflux','workbench.atelier','动效实验室'])assert.ok(!content.includes(key),key)
  assert.ok(!/github\.com\/Leon0555|_authToken|workspace:|[A-Z]:\\/.test(read(join(dir,'pnpm-lock.yaml'))))
  if(values.react)assert.ok(!content.includes('window.serein') && !content.includes('__TAURI__'))
  console.log('Build',expected,pkgs.length,'local packages. Frozen lock. Offline:',!values.online)
}
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))
const button=(page,name)=>page.getByRole('button',{name,exact:true})
async function action(page,first,shot,language=true){
  page.setDefaultTimeout(6000)
  const label='为周末挑两张照片'
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.locator('.workspace').waitFor()
  if(first){
    assert.equal(await page.title(),'白桦')
    assert.equal(await page.evaluate(()=>document.documentElement.dataset.palette),'turquoise')
    await button(page,'添加').click()
    const dlg=page.getByRole('dialog')
    await button(dlg,'添加').click()
    await dlg.getByRole('alert').waitFor()
    await dlg.getByRole('textbox').fill(label)
    await page.keyboard.press('Escape')
    await button(page,'继续编辑').click()
    assert.equal(await dlg.getByRole('textbox').inputValue(),label)
    await button(dlg,'添加').click()
    await button(page,label).waitFor()
    await button(page,'删除 '+label).click()
    await button(page,'撤销').click()
    await button(page,label).waitFor()
    // The web template leaves Ctrl+K to the browser. Older starters only had a shortcut.
    const commands=button(page,'命令面板')
    if(values.react && await commands.count())await commands.click()
    else await page.keyboard.press('Control+k')
    await page.getByLabel('搜索页面或操作',{exact:true}).first().waitFor()
    await page.keyboard.press('Escape')
    await wait(360)
    await page.keyboard.press('Control+,')
    await button(page,'鸢尾').click()
    await page.getByText('紧凑',{exact:true}).click()
    await page.getByText('深色',{exact:true}).click()
    await page.waitForFunction(()=>document.documentElement.dataset.scheme==='dark')
    if(language)await page.getByText('English',{exact:true}).click()
    await button(page,language?'My list':'清单').click()
  }
  if(values.previous && !first && !shot.endsWith('reload'))assert.equal(await page.title(),'清川')
  await button(page,label).waitFor()
  const current=await page.evaluate(()=>[document.documentElement.lang,document.documentElement.dataset.palette,
    document.documentElement.dataset.scheme,document.documentElement.dataset.density,
    window.serein?.tray??null,typeof window.serein])
  assert.deepEqual(current,[language?'en':'zh-CN','iris','dark','compact',null,values.react?'undefined':'object'])
  await wait(480)
  await page.screenshot({path:join(area,shot+'.png')})
  assert.deepEqual(errors,[])
  console.log('State',shot,JSON.stringify(current))
}
async function existingReact(){
  const example=join(area,'reference')
  const host=join(area,'existing')
  invoke(area,scripts,'create',example,'--target','react','--id','ui-reference')
  const ref=json(join(example,'package.json'))
  mkdirSync(join(host,'vendor'),{recursive:true})
  const app={
    name:'existing-web-app',version:'2.1.0',private:true,type:'module',packageManager:ref.packageManager,
    scripts:{build:'tsc && vite build',custom:'node --version'},
    dependencies:{react:ref.dependencies.react,'react-dom':ref.dependencies['react-dom']},
    devDependencies:ref.devDependencies
  }
  const html='<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>我的藏书</title></head>'+
    '<body><h1>我的藏书</h1><div id="root"></div><script type="module" src="/app.tsx"></script></body></html>'
  writeFileSync(join(host,'index.html'),html)
  const rules=["allowBuilds:", "  '@astryxdesign/core': false","  esbuild: false","overrides:"]
  for(const part of ['tokens','motion','ui']){
    const name='@serein/'+part
    const dep=ref.dependencies[name]
    app.dependencies[name]=dep
    rules.push("  '"+name+"': '"+dep+"'")
    cpSync(join(example,dep.slice(5)),join(host,dep.slice(5)))
  }
  writeFileSync(join(host,'package.json'),JSON.stringify(app,null,2))
  writeFileSync(join(host,'pnpm-workspace.yaml'),rules.join('\n')+'\n')
  writeFileSync(join(host,'tsconfig.json'),JSON.stringify({compilerOptions:{
    jsx:'react-jsx',target:'ES2023',module:'ESNext',moduleResolution:'Bundler',strict:true,
    types:['vite/client'],skipLibCheck:true,noEmit:true},include:['*.tsx']}))
  const fragment=read(join(local,'references/react.md')).split('\x60\x60\x60tsx\n')[1].split('\x60\x60\x60')[0]
  writeFileSync(join(host,'app.tsx'),fragment+"\nimport {createRoot} from 'react-dom/client'\ncreateRoot(document.getElementById('root')!).render(<Filter/>)\n")
  const flags=['--ignore-scripts',...(values.online?['--registry=https://registry.npmjs.org/']:['--offline']),
    ...(store?['--store-dir',resolve(store)]:[]),...(values['registry-cache']?['--config.cache-dir='+resolve(values['registry-cache'])]:[])]
  invoke(host,pnpm,'install','--lockfile-only','--no-frozen-lockfile',...flags)
  invoke(host,pnpm,'install','--frozen-lockfile',...flags)
  invoke(host,pnpm,'run','build')
  const lock=read(join(host,'pnpm-lock.yaml'))
  assert.doesNotMatch(lock,/@serein\/layouts|@serein\/electron|electron@|workspace:/)
  assert.equal(json(join(host,'package.json')).scripts.custom,'node --version')
  assert.equal(read(join(host,'index.html')),html)
  const {preview}=await import(pathToFileURL(join(host,'node_modules/vite/dist/node/index.js')).href)
  const server=await preview({root:host,preview:{host:'127.0.0.1',port:0,open:false}})
  try{
    const browser=await chromium.launch({channel:'msedge',headless:true})
    try{
      const page=await browser.newPage()
      page.setDefaultTimeout(5500)
      const errors=[]
      page.on('pageerror',e=>errors.push(e.message))
      await page.goto(server.resolvedUrls.local[0])
      await page.getByRole('heading',{name:'我的藏书'}).waitFor()
      const field=page.getByRole('textbox',{name:'关键词'})
      const clear=button(page,'清除')
      await field.waitFor()
      assert.ok(await clear.isDisabled())
      await field.fill('维度')
      await clear.click()
      assert.equal(await field.inputValue(),'')
      assert.ok(await clear.isDisabled())
      assert.deepEqual(errors,[])
      assert.equal(await page.evaluate(()=>typeof window.serein),'undefined')
      console.log('Existing React project: original page, literal TSX snippet, clear action, 3 Serein UI packages. No layouts or desktop dependencies.')
    }finally{await browser.close()}
  }finally{await server.close()}
}
if(values.existing){
  await existingReact()
}else{
const project=join(area,values.react?'react':'桌面 试用')
const appId='birch-project'
const flavor=values.react?'react':'desktop'
console.log(invoke(area,old?join(original,'scripts/serein.mjs'):scripts,'create',project,'--id',appId,'--name','白桦','--target',flavor,
  '--theme','turquoise','--layout','sidebar','--icon',join(local,'assets','desktop','public','app.png')).split('\n')[0])
const source=join(project,'src/workspace.tsx')
appendFileSync(source,'\n// This edit belongs to the product.\n')
const originalSource=sha(source)
function rebrand(rename){
  if(!values.previous)return
  const args=['brand',project,'--name',rename?'清川':'白桦','--theme',rename?'ocean':'turquoise','--json']
  const plan=JSON.parse(invoke(project,scripts,...args,'--dry-run'))
  assert.deepEqual(JSON.parse(invoke(project,scripts,...args)).changes,plan.changes)
  assert.equal(plan.id,appId)
}
const manifests=['package.json','pnpm-workspace.yaml','pnpm-lock.yaml','project.json','public/app.png']
const fingerprints=()=>manifests.map(key=>sha(join(project,key)))
const pinned=fingerprints()
if(values.react){
  const browser = await chromium.launch({ channel:'msedge', headless:true })
  try {
    const page = await browser.newPage({ viewport:{ width:1060, height:720 } })
    let port = 0
    async function open(edition, first, label) {
      build(project, edition)
      const { preview } = await import(pathToFileURL(join(project,'node_modules/vite/dist/node/index.js')).href)
      // Keep the origin and browser context stable across rebuilds, as on a real site.
      const server = await preview({ root:project, preview:{ host:'127.0.0.1', port, strictPort:true, open:false } })
      try {
        port = server.httpServer.address().port
        await page.goto('http://127.0.0.1:' + port + '/')
        await action(page, first, label)
        assert.equal(sha(source), originalSource)
        assert.equal(json(join(project,'package.json')).serein.target, 'react')
        if (first) {
          await page.reload()
          await action(page, false, 'react-reload')
        }
      } finally { await server.close() }
    }
    const initial = old ? json(join(original,'assets/index.json')).version : version
    await open(initial, true, 'react')
    if (old) {
      assert.deepEqual(fingerprints(), pinned)
      console.log(invoke(project,scripts,'upgrade',project).trim())
      rebrand(true)
      await open(version, false, 'react-upgraded')
      console.log(invoke(project,scripts,'rollback',project).trim())
      await open(initial, false, 'react-restored')
    }
  } finally { await browser.close() }
}else{
  const session=join(area,'test-profile')
  const requireApp=createRequire(join(project,'package.json'))
  async function open(edition,first,label) {
    build(project,edition)
    const executablePath=invoke(project,'-p','require("electron")').trim().split('\n').at(-1)
    assert.ok(executablePath.startsWith(project),executablePath)
    const app=await _electron.launch({cwd:project,executablePath,args:['--user-data-dir='+session,project],env:runEnv,timeout:30000})
    try{
      const page=await app.firstWindow({timeout:15000})
      await page.locator('.shell').waitFor({timeout:8000})
      const state=await app.evaluate(({app,BrowserWindow})=>{
        const window=BrowserWindow.getAllWindows()[0]
        const {contextIsolation,sandbox,nodeIntegration}=window.webContents.getLastWebPreferences()
        return [app.getName(),app.getVersion(),app.getPath('userData'),contextIsolation,sandbox,nodeIntegration,window.getSize()]
      })
      assert.deepEqual(state.slice(0,6),[values.previous&&!first?'清川':'白桦','0.1.0',session,true,true,false])
      if(first)await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].setSize(1024,700))
      else assert.deepEqual(state[6],[1024,700])
      await action(page,first,label)
      await page.keyboard.press('Control+b')
      await wait(410)
      const saved=await page.evaluate(()=>localStorage.getItem('app.preferences.v1'))
      assert.ok(saved)
    }finally{await app.close()}
    if (label==='upgraded' && values.previous) {
      // Exercise the upgraded packager on a second, customized app. Restore the
      // two fixture edits before checking that rollback preserves the real edits.
      const files=['package.json','electron/main.cjs'].map(name=>join(project,name))
      const pristine=files.map(path=>readFileSync(path))
      try {
        await portableApp(project,_electron,executablePath,{profile:session,env:runEnv,
          inspect:page=>action(page,false,'detached-upgraded')})
      } finally { files.forEach((path,i)=>writeFileSync(path,pristine[i])) }
    }
    assert.equal(sha(source),originalSource)
    assert.equal(json(join(project,'package.json')).serein.version,edition)
  }
  if(old){
    const initial=json(join(original,'assets/index.json')).version
    await open(initial,true,'before')
    assert.deepEqual(fingerprints(),pinned)
    console.log(invoke(project,scripts,'upgrade',project).trim())
    rebrand(true)
    await open(version,false,'upgraded')
    console.log(invoke(project,scripts,'rollback',project).trim())
    await open(initial,false,'restored')
  }else{
    await open(version,true,'installed')
  }
  assert.ok(requireApp.resolve('@serein/electron').startsWith(project))
}
rebrand(false)
assert.deepEqual(fingerprints(),pinned)
console.log('Verified project manifest, lock, icon, preferences, user content and custom source.')

}
