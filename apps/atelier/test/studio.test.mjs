import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { scenario, until, eq, wait, stateKey } from './support.mjs'

const prefs=page=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)).design,stateKey)
const field=(page,name)=>page.getByRole('slider',{name,exact:true})
const chooseFile=(page,data)=>page.locator('input[type=file]').setInputFiles({
  name:'design.json',mimeType:'application/json',buffer:Buffer.from(typeof data==='string'?data:JSON.stringify(data)),
})
async function saveTo(ctx,profile,kind){
  const file=join(profile,kind+'.json')
  // The OS picker is the only stub. Exercise the bridge, file validation and disk write.
  await ctx.proc.evaluate(({dialog},filePath)=>{
    dialog.showSaveDialog=async()=>({filePath,canceled:false})
  },file)
  await ctx.b('导出').click()
  await ctx.text('已导出 JSON 文件').waitFor()
  return JSON.parse(await readFile(file,'utf8'))
}

await scenario('Theme · live comparison, draft isolation, checks, history, a real file and restart',async(ctx,restart,profile)=>{
  const {page,nav,pick,b,text,box,toggle,modal}=ctx
  await pick('浅色')
  await until(async()=>(await prefs(page)).mode==='light')
  const base=await prefs(page)
  await nav('主题编辑')
  const accent=box('强调色')
  const colors=()=>page.locator('.album-view button').evaluateAll(bs=>bs.map(b=>getComputedStyle(b).backgroundColor))
  const draft='#265881'
  const initialStroke = await box('输入框边线').inputValue()
  const sampleStyles=()=>page.locator('.album-view').evaluateAll(ns=>ns.map(n=>
    Object.fromEntries(Array.from(n.style).filter(v=>v.startsWith('--')).map(v=>[v,n.style.getPropertyValue(v)]))))
  await box('输入框边线').fill('#428160')
  const [original,changed]=await sampleStyles()
  assert.deepEqual(changed,{...original,'--field-stroke':'#428160'})
  await box('输入框边线').fill(initialStroke)
  eq(await page.locator('.draft-dot').count(),0)
  await accent.focus()
  await accent.fill(draft)
  await until(async()=>(await colors())[1]==='rgb(38, 88, 129)','real Astryx button')
  assert.deepEqual(await colors(),['rgb(192, 68, 23)','rgb(38, 88, 129)'])
  await b('收藏').first().click()
  eq(await b('已收藏').count(),2)
  await toggle('自动同步').last().click()
  eq(await toggle('自动同步').first().isChecked(),false)
  await b('撤销').click()
  eq(await accent.inputValue(),'#C04417')
  await b('重做').click()
  eq(await accent.inputValue(),draft)
  await box('输入框边线').fill('#428160')
  const searches=box('搜索照片')
  eq(await searches.count(),2)
  await searches.first().fill('湖畔')
  eq(await searches.last().inputValue(),'湖畔')
  eq(await page.locator('.album-view').last().evaluate(el=>getComputedStyle(el).getPropertyValue('--field-stroke')),'#428160')
  await accent.focus()
  eq(await searches.count(),0)
  await pick('深色')
  const [systemDark,previewDark]=await sampleStyles()
  assert.deepEqual(previewDark,systemDark)
  await accent.fill('#F5B981')
  await pick('浅色')
  eq(await accent.inputValue(),draft)
  await nav('工作台')
  assert.deepEqual(await prefs(page),base)
  await nav('主题编辑')
  eq(await accent.inputValue(),draft)
  await box('正文').fill('#FFFFFF')
  await page.locator('.checks-link.review').click()
  assert.ok(await page.locator('.contrast-item[data-pass=false]').count()>0)
  await page.locator('.contrast-item[data-pass=false]').first().click()
  await until(()=>box('正文').evaluate(node=>node===document.activeElement),'focus on color')
  await b('保存主题').click()
  eq(await toggle('同时应用到工作台').isChecked(),false)
  await b('取消').click()
  await modal.waitFor({state:'hidden'})
  await b('撤销').click()
  await text('已检查的 30 组配色达标').waitFor()
  await pick('尺寸')
  await field(page,'卡片圆角').press('End')
  await field(page,'控件圆角').press('End')
  await pick('紧凑')
  await until(()=>page.locator('.album-card').last().evaluate(n=>getComputedStyle(n).borderTopLeftRadius==='24px'))
  const file=await saveTo(ctx,profile,'theme')
  eq(file.version,2);eq(file.kind,'serein.theme')
  eq(file.colors.light.accent,draft);eq(file.colors.dark.accent,'#F5B981')
  eq(file.card,24);eq(file.control,16);eq(file.density,'compact')
  await b('还原草稿').click()
  await pick('颜色')
  eq(await accent.inputValue(),'#C04417')
  await chooseFile(page,file)
  await until(async()=>await accent.inputValue()===draft,'restored colors')
  await b('撤销').click()
  eq(await accent.inputValue(),'#C04417')
  await b('重做').click()
  eq(await accent.inputValue(),draft)
  await b('保存主题').click()
  eq(await toggle('同时应用到工作台').isChecked(),true)
  await box('预设名称').fill('海边暮色')
  await b('保存').click()
  await modal.waitFor({state:'hidden'})
  await until(async()=>(await prefs(page)).card===24)
  const next=await restart()
  const {kind,version,...design}=file
  assert.deepEqual(await prefs(next.page),design)
  await next.pick('深色')
  await until(()=>next.page.evaluate(()=>document.documentElement.style.getPropertyValue('--accent')==='#F5B981'))
  await next.nav('我的预设')
  eq(await next.page.locator('.chips-preview i').count(),4)
  await next.b('应用预设 海边暮色').click()
  await next.page.getByRole('heading',{level:1,name:'工作台'}).waitFor()
  await next.pick('落日')
  await until(async()=>!(await prefs(next.page)).colors)
})

await scenario('Theme · legacy import, malformed and oversized files, failed writes and correction',async({page,nav,b,box,modal,pick,text,toggle})=>{
  await nav('主题编辑')
  await pick('浅色')
  const field=box('强调色'),initial=await prefs(page)
  const legacy={version:1,...initial,theme:'ocean',tokens:{accent:'ignored'}}
  await chooseFile(page,'\uFEFF'+JSON.stringify(legacy))
  await until(async()=>await field.inputValue()==='#1A60BD')
  for(const [input,why] of [
    ['{','JSON 不完整'],[' '.repeat(32769),'文件过大'],[{},'请选择 Serein'],
    [{...legacy,card:1000},'主题参数缺失'],[{...legacy,ignored:'extra'},'请选择 Serein'],
    [{...initial,kind:'serein.theme',version:2,colors:{light:{}}},'请检查两套配色'],
    [{kind:'serein.theme',version:12},'暂不支持'],
  ]){
    await chooseFile(page,input)
    await page.locator('.editor-error').filter({hasText:why}).waitFor()
    eq(await field.inputValue(),'#1A60BD')
  }
  const top=()=>page.locator('.studio-pair').evaluate(n=>n.getBoundingClientRect().y)
  await page.locator('.editor-error').getByRole('button',{name:'关闭提示'}).click()
  await wait(120)
  const y=await top()
  await field.fill('#0')
  await text('强调色需填写 6 位色值').waitFor()
  eq(await top(),y)
  await b('保存主题').click()
  eq(await modal.count(),0)
  await b('导出').click()
  eq(await field.getAttribute('aria-invalid'),'true')
  await field.fill('005A9E')
  eq(await field.inputValue(),'#005A9E')
  await page.evaluate(()=>{
    const write=Storage.prototype.setItem
    Storage.prototype.setItem=function(...args){
      if(args[1]?.includes('云湖'))throw Error('quota')
      return write.apply(this,args)
    }
  })
  await b('保存主题').click()
  await box('预设名称').fill('云湖')
  await b('保存').click()
  eq(await modal.count(),1)
  eq(await box('预设名称').inputValue(),'云湖')
  await modal.getByRole('alert').filter({hasText:'未能保存'}).waitFor()
  await box('预设名称').fill('远山')
  await toggle('同时应用到工作台').click()
  await b('保存').click()
  await modal.waitFor({state:'hidden'})
  assert.deepEqual(await prefs(page),initial)
  await nav('我的预设')
  await text('远山').waitFor()
})

async function compile(examples){
  const {default:ts}=await import('typescript')
  const config=ts.readConfigFile('tsconfig.json',ts.sys.readFile)
  const {options}=ts.parseJsonConfigFileContent(config.config,ts.sys,process.cwd())
  const host=ts.createCompilerHost(options)
  const source=host.getSourceFile
  const units=new Map(examples.map((example,i)=>[resolve('src','Example'+i+'.tsx'),example]))
  host.getSourceFile=(file,...args)=>units.has(resolve(file))?
    ts.createSourceFile(file,units.get(resolve(file)),ts.ScriptTarget.ES2023,true,ts.ScriptKind.TSX):source(file,...args)
  const program=ts.createProgram(Array.from(units.keys()),options,host)
  const diags=ts.getPreEmitDiagnostics(program)
  eq(diags.length,0,ts.formatDiagnostics(diags,host).slice(0,1150))
}

await scenario('Library · real controls, previews, copy and TypeScript compilation',async({page,b,box,nav,pick,toggle,text})=>{
  await nav('组件库')
  const code=()=>page.locator('pre code').innerText()
  const examples=[]
  const height=()=>page.locator('.button-stage button').first().evaluate(n=>n.offsetHeight)
  await pick('小')
  const sm=await height()
  await pick('大')
  assert.ok(await height()>sm)
  await pick('明暗对照')
  const buttons=page.locator('.button-stage button')
  eq(await buttons.count(),2)
  const fill=()=>buttons.evaluateAll(bs=>bs.map(n=>getComputedStyle(n).backgroundColor))
  await until(async()=>new Set(await fill()).size===2)
  examples.push(await code())
  await pick('主题对照')
  const caption='雨 "夜" \\ <b> {测试}'
  await box('按钮文字').fill(caption)
  for(const variant of ['主要','次要','透明','危险','文字','图标']){
    await pick(variant)
    const value=await code()
    assert.ok(value.includes(JSON.stringify(caption)))
    assert.ok(value.includes('size="lg"'))
    assert.ok(value.includes('"theme":"ocean"'))
    eq(value.includes('isIconOnly'),variant==='图标')
    examples.push(value)
  }
  await pick('次要')
  await toggle('显示图标').click()
  await toggle('禁用').click()
  await toggle('加载中').click()
  assert.equal(await buttons.first().isDisabled(),true)
  const expected=await code()
  assert.ok(expected.includes('isDisabled')&&expected.includes('isLoading')&&!expected.includes('ArrowRight'))
  examples.push(expected)
  // Intercept only the final sink so the system clipboard stays untouched.
  await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async s=>{window.example=s}},configurable:true}))
  await b('复制代码').click()
  await text('已复制代码').waitFor()
  eq(await page.evaluate(()=>window.example),expected)
  await b('重置参数').click()
  eq(await buttons.count(),1)
  eq(await b('继续').isEnabled(),true)
  await pick('表单')
  await box('名称').fill('工程 "A"')
  await toggle('加入收藏').click()
  await field(page,'滑块').press('End')
  const fields=await code()
  assert.ok(fields.includes('useState(false)')&&fields.includes('useState(100)'))
  examples.push(fields)
  await pick('弹窗')
  examples.push(await code())
  await pick('页面状态')
  const select=page.getByRole('combobox',{name:'页面状态'})
  for(const name of ['首次使用','加载中','正常','空数据','无结果','错误','离线','已禁用']){
    await select.click()
    await page.getByRole('option',{name,exact:true}).click()
    examples.push(await code())
  }
  for(const group of [
    '设置卡片','选择','日期时间','文件选择','进度反馈','操作菜单','分页','树形列表',
    '组合表单','筛选记录','管理记录','确认与撤销',
  ]){
    await page.getByRole('tab',{name:group,exact:true}).click()
    await b('复制代码').click()
    const copied=await page.evaluate(()=>window.example)
    eq(copied.replaceAll('\r\n','\n'),await code())
    examples.push(copied)
  }
  eq(examples.length,30)
  await compile(examples)
})

await scenario('Motion · five targets, spring controls, slow replay, reduced motion and exchange',async(ctx,restart,profile)=>{
  const {page,b,text,pick,nav}=ctx
  await nav('动效实验室')
  const base=await prefs(page)
  const lab=page.locator('.lab')
  const target=()=>page.locator('.lab [data-move]')
  const moving=()=>target().evaluate(n=>getComputedStyle(n).transform!=='none')
  await pick('0.25×')
  await field(page,'刚度').press('ArrowRight')
  await field(page,'阻尼').press('ArrowRight')
  await field(page,'基准时长').press('ArrowRight')
  await field(page,'位移幅度').press('ArrowLeft')
  await field(page,'起始缩放').press('Home')
  for(const [n,id] of [['徽标','mark'],['按钮','button'],['开关','switch'],['导航','nav'],['转场','page']]){
    if(id!=='mark')await pick(n)
    eq(await lab.getAttribute('data-demo'),id)
    await b('播放').click()
    await until(moving,'animated '+id)
    await b('重播').click()
    await until(moving,'replayed '+id)
    eq(await lab.getAttribute('data-replay'),'2')
  }
  const exported=await saveTo(ctx,profile,'motion')
  assert.deepEqual(exported,{kind:'serein.motion',version:1,recipe:{
    target:'page',mode:'lively',speed:0.25,duration:550,stiffness:265,damping:25,scale:75,travel:89,
  }})
  await b('重置预览').click()
  eq(await field(page,'基准时长').getAttribute('aria-valuenow'),'540')
  eq(await lab.getAttribute('data-replay'),'0')
  await pick('按钮')
  await chooseFile(page,exported)
  await text('已载入动效参数').waitFor()
  eq(await lab.getAttribute('data-demo'),'page')
  eq(await field(page,'位移幅度').getAttribute('aria-valuenow'),'89')
  await chooseFile(page,{...exported,recipe:{...exported.recipe,speed:-1}})
  await page.getByRole('alert').filter({hasText:'动效参数缺失'}).waitFor()
  eq(await field(page,'阻尼').getAttribute('aria-valuenow'),'25')
  await pick('轻盈')
  eq(await field(page,'刚度').count(),0)
  await b('播放').click()
  await until(moving,'tween')
  await page.emulateMedia({reducedMotion:'reduce'})
  await until(async()=>await lab.getAttribute('data-playback')==='off','reduced')
  await b('重播').click()
  await wait(90)
  eq(await moving(),false)
  await page.emulateMedia({reducedMotion:'no-preference'})
  await pick('关闭')
  await b('重播').click()
  eq(await moving(),false)
  assert.deepEqual(await prefs(page),base)
})

await scenario('Sizing · 900 × 600 English labels remain visible in each calibration view',async({proc,nav,pick,page})=>{
  await nav('设置')
  await pick('English')
  await proc.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].setSize(900,600))
  await wait(400)
  for(const [section,words] of [
    ['Theme editor',['Start with','Field outline','Secondary text','Revert draft']],
    ['Components',['Light & dark','Button style','Reset controls','Button label','Page states']],
    ['Motion lab',['Navigation','Start scale','Stiffness','Reset preview','Base duration']],
  ]){
    await nav(section)
    await wait(400)
    assert.deepEqual(await page.locator('.page').evaluate((el,labels)=>{
      const clipped=[]
      for(const child of el.querySelectorAll('span,label,button')){
        if(labels.includes(child.innerText)&&child.clientWidth>1&&child.scrollWidth>child.clientWidth+2)clipped.push(child.innerText)
      }
      if(el.scrollWidth>el.clientWidth+2)clipped.push('page')
      return clipped
    },words),[])
  }
})

await scenario('Field focus · one stable edge for the editor, a distinct stop for the color chip',async({page,box,nav,pick})=>{
  await pick('浅色')
  const field=box('文件名')
  const edge=input=>input.evaluate(el=>{
    const style=getComputedStyle(el.parentElement)
    return {border:style.borderColor,shadow:style.boxShadow,outline:style.outlineStyle,
      size:[style.width,style.height].join('x')}
  })
  const normal=await edge(field)
  for (const method of ['click','keyboard']){
    if (method==='click') await field.click()
    else {
      await field.press('Shift+Tab')
      await page.keyboard.press('Tab')
    }
    eq(await field.evaluate(el=>el===document.activeElement),true)
    await wait(230)
    const current=await edge(field)
    assert.notEqual(current.border,normal.border)
    eq(current.size,normal.size)
    eq(current.shadow,'none')
    eq(current.outline,'none')
  }
  await nav('主题编辑')
  const hex=box('强调色')
  const rest=await edge(hex)
  await hex.press('Shift+Tab')
  eq(await page.evaluate(()=>document.activeElement.type),'color')
  eq(await page.evaluate(()=>getComputedStyle(document.activeElement).outlineStyle),'solid')
  eq((await edge(hex)).outline,'none')
  eq((await edge(hex)).border,rest.border)
  await page.keyboard.press('Tab')
  eq(await hex.evaluate(el=>el===document.activeElement),true)
  const editing=await edge(hex)
  assert.notEqual(editing.border,rest.border)
  eq(editing.outline,'none')
  eq(editing.size,rest.size)
  await hex.fill('#12')
  eq(await hex.getAttribute('aria-invalid'),'true')
  assert.notEqual((await edge(hex)).border,editing.border)
})

await scenario('Theme · semantic foregrounds, actionable contrast and stale workbench protection',async({page,b,pick,nav,box,modal,toggle})=>{
  await pick('浅色')
  await nav('主题编辑')
  await box('页面背景').fill('#101418')
  await page.locator('.checks-link.review').click()
  const success=page.locator('.contrast-item').filter({hasText:'成功 · 页面背景'})
  eq(await success.getAttribute('data-pass'),'false')
  assert.match(await success.innerText(),/2.79/)
  await success.click()
  await until(()=>box('页面背景').evaluate(el=>el===document.activeElement))
  await b('撤销').click()
  await box('输入框边线').fill('#FFFFFF')
  await page.locator('.checks-link.review').click()
  const outline=page.locator('.contrast-item').filter({hasText:'输入框边线 · 页面背景'})
  eq(await outline.getAttribute('data-pass'),'false')
  await outline.click()
  await b('撤销').click()
  await box('强调色').fill('#265881')
  await nav('工作台')
  await pick('海洋')
  await nav('主题编辑')
  eq(await box('强调色').inputValue(),'#265881')
  await b('保存主题').click()
  eq(await toggle('同时应用到工作台').isChecked(),false)
  assert.match(await modal.innerText(),/工作台外观已更新/)
  await b('保存').click()
  await modal.waitFor({state:'hidden'})
  eq((await prefs(page)).theme,'ocean')
  await nav('工作台')
  await pick('鸢尾')
  await nav('主题编辑')
  eq(await box('强调色').inputValue(),'#7644B9')
})
