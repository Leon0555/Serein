import test from 'node:test'
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { existsSync } from 'node:fs'

test('Browser only · independent consumer, interactions and serial writes',{timeout:65000},async t=>{
  const base=fileURLToPath(new URL('./dist/',import.meta.url))
  const browser=await chromium.launch({headless:true,...(process.platform==='win32'?{channel:'msedge'}:{})})
  const events=[]
  try{
    const page=await browser.newPage({viewport:{width:900,height:630},colorScheme:'light',serviceWorkers:'block'})
    page.setDefaultTimeout(4100)
    page.on('pageerror',e=>events.push(e.message))
    page.on('console',m=>{if(m.type()==='error')events.push(m.text().slice(0,150))})
    await page.route('**/*',async route=>{
      const {origin,pathname}=new URL(route.request().url())
      if(origin==='https://serein.invalid'&&/^\/(?:assets\/)?[\w.-]*$/.test(pathname)&&!pathname.includes('..')){
        const file=join(base,pathname==='/'?'index.html':pathname.slice(1))
        if(existsSync(file))return route.fulfill({path:file})
      }
      events.push('unexpected request '+pathname)
      await route.abort()
    })
    const btn=name=>page.getByRole('button',{name,exact:true})
    await page.goto('https://serein.invalid/')
    const field=page.getByRole('textbox',{name:'Title'})
    await field.waitFor()
    await t.test('Runs without desktop bindings',async()=>{
      assert.deepEqual(await page.evaluate(()=>[typeof window.require,typeof window.serein,typeof window.atelier,document.documentElement.dataset.palette]),
        ['undefined','undefined','undefined','turquoise'])
      await page.keyboard.press('Control+k')
      assert.equal(await page.getByRole('dialog').count(),0)
    })
    await t.test('Failed write, retry, late response and newer edit',async()=>{
      await field.fill('Keep my title')
      await btn('Retry').waitFor()
      assert.equal(await field.inputValue(),'Keep my title')
      await btn('Retry').click()
      await field.fill('Newest')
      await page.waitForFunction(()=>document.querySelector('#writes').textContent==='Keep my title / Newest')
      assert.equal(await field.inputValue(),'Newest')
      assert.equal(await page.locator('output').innerText(),'saved')
    })
    await t.test('The same controls in two different layouts, focus and theme',async()=>{
      for(const label of ['Split','Compact']){
        const save=btn('Save')
        await save.click()
        await btn('Done').waitFor()
        await page.keyboard.press('Escape')
        await page.getByRole('dialog').waitFor({state:'hidden'})
        await page.waitForFunction(()=>document.activeElement?.innerText==='Save')
        await btn(label).click()
        assert.equal(await field.inputValue(),'Newest')
        await page.emulateMedia({colorScheme:'dark',reducedMotion:'reduce'})
      }
      await page.waitForFunction(()=>document.documentElement.dataset.scheme==='dark'&&document.documentElement.dataset.motion==='off')
      await btn('Print').evaluate(button=>{button.click();button.click()})
      await page.waitForFunction(()=>document.getElementById('printed').textContent==='1')
      await page.waitForTimeout(270)
      assert.equal(await page.locator('#printed').innerText(),'1')
    })
    await t.test('A small browser viewport can scroll without a desktop shell',async()=>{
      await page.setViewportSize({width:540,height:190})
      assert.equal(await page.evaluate(()=>{
        const root=document.scrollingElement
        if(!root || root.scrollHeight<=root.clientHeight)return false
        window.scrollTo(0,root.scrollHeight)
        return window.scrollY>0&&getComputedStyle(document.body).overflowY!=='hidden'
      }),true)
      await page.setViewportSize({width:900,height:630})
    })
    await t.test('Optional command menu',async()=>{
      await btn('Enable shortcuts').click()
      await page.keyboard.press('Control+k')
      await page.getByRole('dialog').waitFor()
      await page.keyboard.type('change')
      await page.getByText('Change layout',{exact:true}).waitFor()
      await page.keyboard.press('Enter')
      await btn('Compact').waitFor()
    })
    await t.test('Import exchange files with no desktop modules, preserve notes and switch schemes',async()=>{
      await page.emulateMedia({colorScheme:'light',reducedMotion:'no-preference'})
      const accent=()=>page.evaluate(()=>document.documentElement.style.getPropertyValue('--accent'))
      const choose=async data=>page.locator('input[type=file]').setInputFiles({
        name:'atlas.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data)),
      })
      const light={accent:'#265881',onAccent:'#FFFFFF',base:'#FFFFFF',panel:'#F8F8F9',rail:'#F5F5F6',stroke:'#E7E7EB',
        ink:'#1F2025',muted:'#67686F',field:'#B4B5BD'}
      const dark={accent:'#F5B981',onAccent:'#1C181B',base:'#19191B',panel:'#222225',rail:'#232326',stroke:'#36363B',
        ink:'#F3F3F5',muted:'#B2B2BD',field:'#666671'}
      const theme={kind:'serein.theme',version:2,theme:'sunset',mode:'system',density:'compact',motion:'lively',
        card:24,control:16,shadows:true,colors:{light,dark}}
      const motion={kind:'serein.motion',version:1,recipe:{target:'page',mode:'lively',duration:550,
        stiffness:265,damping:25,scale:75,travel:89,speed:0.25}}
      await choose(theme)
      await page.waitForFunction(()=>document.documentElement.style.getPropertyValue('--accent')==='#265881')
      assert.equal(await page.evaluate(()=>getComputedStyle(document.querySelector('.restore')).borderRadius),'24px')
      await page.waitForFunction(()=>getComputedStyle([...document.querySelectorAll('button')].find(n=>n.innerText==='Save')).backgroundColor==='rgb(38, 88, 129)')
      assert.equal(await field.inputValue(),'Newest')
      await choose({...theme,colors:{light:{...light,ink:'invalid'},dark}})
      await page.getByText('Unsupported design file').waitFor()
      assert.equal(await accent(),light.accent)
      await page.emulateMedia({colorScheme:'dark',reducedMotion:'no-preference'})
      await page.waitForFunction(()=>document.documentElement.dataset.scheme==='dark')
      assert.equal(await accent(),dark.accent)
      await choose(motion)
      await page.locator('#replay[data-target="page"][data-state="animated"]').waitFor()
      await btn('Replay').click()
      await page.waitForFunction(()=>getComputedStyle(document.querySelector('#replay')).transform!=='none')
      await page.emulateMedia({reducedMotion:'reduce'})
      await page.locator('#replay[data-state="instant"]').waitFor()
      await btn('Replay').click()
      assert.equal(await page.locator('#replay').evaluate(n=>getComputedStyle(n).transform),'none')
      await choose({...motion,recipe:{...motion.recipe,damping:0}})
      await page.getByText('Unsupported design file').waitFor()
      assert.ok((await page.locator('#replay').innerText()).includes('0.25×'))
    })
    await t.test('Tree guides are opt-in and preserve disclosure, selection and indentation',async()=>{
      await page.goto('https://serein.invalid/?tree')
      const tree=page.getByRole('tree',{name:'Folders'})
      const guides=tree.locator('.astryx-tree-list-guide')
      const label=id=>tree.locator('[data-folder-id="'+id+'"]')
      const offset=async id=>(await label(id).boundingBox()).x
      await label('group').click()
      await page.keyboard.press('ArrowRight')
      await label('leaf').waitFor()
      assert.equal(await guides.count(),0)
      const left=await offset('leaf')
      assert.equal(left-await offset('group'),16)
      await btn('Toggle guides').click()
      assert.ok(await guides.count()>0)
      assert.equal(await offset('leaf'),left)
      await label('group').click()
      await page.keyboard.press('ArrowRight')
      await page.keyboard.press('Enter')
      await tree.locator('[aria-selected=true] [data-folder-id=leaf]').waitFor()
      await btn('Toggle guides').click()
      assert.equal(await guides.count(),0)
      assert.equal(await offset('leaf'),left)
      assert.equal(await tree.locator('[aria-selected=true] [data-folder-id=leaf]').count(),1)
    })
    await t.test('Standalone segments keep equal targets across wrapping, keys and pointer input',async()=>{
      await page.goto('https://serein.invalid/?segments')
      const density=page.getByRole('radiogroup',{name:'Density'})
      const read=async()=>density.evaluate(group=>{
        const label=group.previousElementSibling.getBoundingClientRect()
        const buttons=[...group.querySelectorAll('[role=radio]')]
        return {stacked:label.bottom<=group.getBoundingClientRect().top,
          widths:buttons.map(b=>b.getBoundingClientRect().width),
          fits:buttons.every(b=>[...b.querySelectorAll('span')].every(s=>s.scrollWidth<=s.clientWidth+1))}
      })
      const wide=await read()
      assert.equal(wide.stacked,false)
      assert.ok(wide.fits&&wide.widths.length===3&&Math.max(...wide.widths)-Math.min(...wide.widths)<1)
      await page.setViewportSize({width:365,height:520})
      assert.deepEqual(await read(),{...wide,stacked:true})
      await density.getByRole('radio',{name:'Comfortable'}).click()
      await page.keyboard.press('ArrowLeft')
      await density.getByRole('radio',{name:'Standard',checked:true}).waitFor()
      assert.deepEqual(await read(),{...wide,stacked:true})
      const icons=page.getByRole('radiogroup',{name:'Mode'})
      await icons.getByRole('radio',{name:'Dark'}).click()
      await icons.getByRole('radio',{name:'Dark',checked:true}).waitFor()
      const widths=await icons.getByRole('radio').evaluateAll(list=>list.map(e=>e.getBoundingClientRect().width))
      assert.ok(widths.length===2&&Math.abs(widths[0]-widths[1])<1)
    })
    await t.test('Async undo survives attached and withdrawn feedback, retries and new actions',async()=>{
      await page.goto('https://serein.invalid/?notices')
      const action=async name=>btn(name).click()
      const count=async value=>page.locator('#operations').filter({hasText:value}).waitFor()
      const notice=page.locator('.toast')
      await action('Remove')
      await action('Undo')
      await action('Feedback')
      assert.ok(await btn('Dismiss').isDisabled())
      for(const colorScheme of ['light','dark']){
        await page.emulateMedia({colorScheme,reducedMotion:'reduce'})
        await page.waitForFunction(mode=>document.documentElement.dataset.scheme===mode,colorScheme)
        const colors=await notice.evaluate(element=>[element,element.querySelector('small')].map(el=>getComputedStyle(el).color))
        assert.equal(colors[1],colors[0],'Feedback must use the toast foreground in '+colorScheme+' mode')
      }
      assert.notEqual(await btn('Undo').evaluate(el=>getComputedStyle(el).cursor),'pointer')
      assert.ok(await btn('Undo').isDisabled())
      await action('Withdraw')
      await action('Resolve')
      await count('1/0')
      assert.equal(await notice.count(),0)
      await action('Remove')
      await action('Undo')
      await action('Feedback')
      await action('Reject')
      await btn('Retry').waitFor()
      await action('Withdraw')
      await action('Retry')
      await action('Another')
      await action('Feedback')
      // B cannot be acted on while A is still restoring. Its timer must not
      // expire during the wait, even if the user has moved away from the toast.
      await page.mouse.move(2,2)
      await page.waitForTimeout(6200)
      assert.match(await notice.innerText(),/Other removed/)
      await action('Resolve')
      await count('3/1')
      assert.match(await notice.innerText(),/Other removed/)
      await action('Undo')
      await action('Resolve')
      await count('4/0')
      assert.equal(await notice.count(),0)
      await action('Remove')
      await action('Undo')
      await action('Reject')
      await btn('Retry').waitFor()
      await action('Another')
      await action('Undo')
      await action('Reject')
      await btn('Retry').waitFor()
      await action('Dismiss')
      await btn('Retry').waitFor()
      assert.match(await notice.innerText(),/Draft removed/)
      await action('Retry')
      await action('Resolve')
      await count('7/0')
      assert.equal(await notice.count(),0)
    })
    assert.deepEqual(events,[])
  }finally{
    if(events.length)console.log(events.slice(0,5))
    await browser.close()
  }
})
