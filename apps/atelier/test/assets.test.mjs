import { scenario, eq } from './support.mjs'

await scenario('Asset library · the two Brand folders have independent contents',async({page,nav,pick,text})=>{
  await nav('布局示例')
  await pick('素材库')
  const tree=page.getByRole('tree',{name:'素材目录'})
  await tree.waitFor()
  await text('角标.png').waitFor()
  eq(await tree.locator('.astryx-tree-list-guide').count(),0)
  const archive=tree.getByText('归档',{exact:true})
  await archive.click()
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('Enter')
  await text('旧版标识.svg').waitFor()
  eq(await page.getByText('角标.png',{exact:true}).count(),0)
  await tree.getByText('品牌',{exact:true}).first().click()
  await text('角标.png').waitFor()
})

await scenario('Asset library · a short final page never carries over to a new folder',async({page,nav,pick,text})=>{
  await nav('布局示例')
  await pick('素材库')
  const files=page.getByRole('region',{name:'素材文件'})
  const list=files.getByRole('list',{name:'文件列表'})
  const next=files.getByRole('button',{name:'转到下一页'})
  await list.waitFor()
  eq(await list.getByRole('listitem').count(),3)
  await next.press('Enter')
  await text('启动画面.png').waitFor()
  await next.click()
  await text('说明.txt').waitFor()
  eq(await list.getByRole('listitem').count(),1)
  eq(await next.isDisabled(),true)
  const tree=page.getByRole('tree',{name:'素材目录'})
  await tree.getByText('待整理',{exact:true}).click()
  await text('此目录为空').waitFor()
  eq(await next.count(),0)
  await tree.getByText('品牌',{exact:true}).click()
  await text('角标.png').waitFor()
  eq(await files.getByRole('button',{name:'转到上一页'}).isDisabled(),true)
})

await scenario('Asset library · compact ancestors stay reachable and Escape restores focus',async({proc,page,nav,pick,text})=>{
  await nav('布局示例')
  await pick('素材库')
  const path=page.getByRole('navigation',{name:'当前路径'})
  await path.getByText('品牌',{exact:true}).waitFor()
  const oneLine=async()=>eq(await path.evaluate(n=>{
    const items=[...n.querySelectorAll('li')].map(item=>item.getBoundingClientRect())
    return items.every(item=>Math.abs(item.y-items[0].y)<5) && n.scrollWidth<=n.clientWidth+1
  }),true)
  await oneLine()
  await proc.evaluate(({BrowserWindow}) => BrowserWindow.getAllWindows().find(w=>w.isVisible()).setSize(900,620))
  const more=path.getByRole('button',{name:'显示上级目录'})
  await more.waitFor()
  await oneLine()
  await more.press('Enter')
  const menu=page.getByRole('menu')
  await menu.getByText('设计',{exact:true}).waitFor()
  await page.keyboard.press('Escape')
  await menu.waitFor({state:'hidden'})
  eq(await more.evaluate(n=>document.activeElement===n),true)
  await more.click()
  await menu.getByText('Serein',{exact:true}).click()
  await path.locator('[aria-current="page"]').getByText('Serein',{exact:true}).waitFor()
  await text('此目录为空').waitFor()
  eq(await page.getByRole('treeitem',{name:'Serein',exact:true}).getAttribute('aria-selected'),'true')
})

for(const width of [900,1280]){
  await scenario(`Asset library · returning through the path reveals a hidden ancestor (${width}px)`,async({proc,page,nav,pick,text})=>{
    await nav('布局示例')
    await pick('素材库')
    // Make both breadcrumb presentations independent of the runner's desktop size.
    await proc.evaluate(({BrowserWindow},w)=>BrowserWindow.getAllWindows().find(win=>win.isVisible()).setSize(w,700),width)
    const tree=page.getByRole('tree',{name:'素材目录'})
    const path=page.getByRole('navigation',{name:'当前路径'})
    const folder=tree.getByRole('treeitem',{name:'设计',exact:true})
    await folder.press('ArrowLeft')
    eq(await folder.getAttribute('aria-expanded'),'false')
    await text('角标.png').waitFor()
    if(width===900){
      await path.getByRole('button',{name:'显示上级目录'}).click()
      await page.getByRole('menu').getByText('Serein',{exact:true}).click()
    }else{
      await path.getByText('Serein',{exact:true}).click()
    }
    await text('此目录为空').waitFor()
    eq(await folder.getAttribute('aria-expanded'),'true')
    eq(await tree.getByRole('treeitem',{name:'Serein',exact:true}).getAttribute('aria-selected'),'true')
  })
}

await scenario('Asset library · open, switch and copy the two indexed examples',async({page,nav,pick,b,modal,proc})=>{
  await nav('布局示例')
  await pick('素材库')
  const entry=b('使用示例')
  await entry.press('Enter')
  const code=modal.locator('pre')
  const checkCopyVisible=async()=>{
    const copy=modal.getByRole('button',{name:'复制代码'})
    eq(await copy.evaluate(button=>{
      const box=button.getBoundingClientRect()
      return [box.top+3,box.bottom-3].every(y=>button.contains(document.elementFromPoint(box.left+box.width/2,y)))
    }),true)
  }
  const checkSymbols=async()=>{
    await checkCopyVisible()
    const source=await code.textContent()
    const symbols=await modal.locator('.asset-symbols code').allTextContents()
    eq(symbols.filter(symbol=>!source.includes(symbol)).join(', '),'')
  }
  await modal.getByText('目录树',{exact:true}).waitFor()
  await modal.getByText('面包屑',{exact:true}).waitFor()
  await modal.getByText('分页器',{exact:true}).waitFor()
  for (const item of ['可搜索多选','时间选择器','命令面板']) await modal.getByText(item,{exact:true}).waitFor()
  eq((await code.innerText()).includes('from \'@serein/ui\''),true)
  await checkSymbols()
  await modal.getByText('Rust 原生',{exact:true}).click()
  eq((await code.innerText()).includes('use serein_native::'),true)
  await checkSymbols()
  await page.evaluate(()=>{Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{
    if (!window.retryCopy) throw Error('clipboard denied')
    window.testCopy=text
  }}})})
  const copy=modal.getByRole('button',{name:'复制代码'})
  await copy.click()
  await modal.getByText(/复制失败/).waitFor()
  await page.evaluate(()=>{window.retryCopy=true})
  await copy.press('Enter')
  await modal.getByText('已复制代码').waitFor()
  eq(await modal.getByText(/复制失败/).count(),0)
  eq(await page.evaluate(()=>window.testCopy),await code.textContent())
  await modal.getByText('React',{exact:true}).click()
  eq(await modal.getByText('已复制代码').count(),0)
  await page.keyboard.press('Escape')
  await modal.waitFor({state:'hidden'})
  eq(await entry.evaluate(n=>document.activeElement===n),true)
  await proc.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows().find(w=>w.isVisible()).setSize(900,600))
  await entry.click()
  await modal.waitFor()
  eq(await modal.evaluate(n=>{const r=n.getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight+1&&n.scrollWidth<=n.clientWidth+1}),true)
  for (const name of ['React','Rust 原生']) {
    await modal.getByText(name,{exact:true}).click()
    await checkCopyVisible()
    eq(await modal.locator('.asset-guide-top code').evaluate(n=>n.offsetHeight<24&&n.scrollWidth<=n.clientWidth+1),true)
  }
})

await scenario('Asset library · honors the active theme, radii and reduced motion',async({page,nav,pick,text})=>{
  await page.emulateMedia({reducedMotion:'reduce'})
  await page.getByRole('slider',{name:'卡片圆角'}).press('End')
  await page.getByRole('slider',{name:'控件圆角'}).press('End')
  const tones=new Set()
  for (const tone of ['落日','海洋','松石','鸢尾','夜幕']) {
    await page.getByRole('radio',{name:tone,exact:true}).click()
    await nav('布局示例')
    await pick('素材库')
    await text('角标.png').waitFor()
    const sample=await page.locator('.sr-library-grid').evaluate(n=>{
      const control=n.querySelector('.sr-library-caption')
      return [getComputedStyle(n).borderTopLeftRadius,getComputedStyle(control).borderTopLeftRadius,
        getComputedStyle(n.querySelector('.sr-asset-title i')).color]
    })
    eq(sample[0],'24px')
    eq(sample[1],'16px')
    tones.add(sample[2])
    await nav('工作台')
  }
  eq(tones.size,5)
})
