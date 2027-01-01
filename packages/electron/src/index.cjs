const { app, BrowserWindow, ipcMain, screen, nativeTheme, dialog, Menu, Tray } = require('electron')
const fs = require('node:fs')
const path = require('node:path')
const { pathToFileURL } = require('node:url')
const { cornerRegion, fitWindow } = require('./window.cjs')
const { createShadow } = require('./shadow.cjs')


const windows=process.platform==='win32'
const edges=['native','16','18','20']
const choices=['quit','tray','ask']

// The application supplies its own brand, entry point and allow-listed features.
// Renderer processes never choose a module, channel, window URL or destination path.
function createDesktop({name,appId,html,icon,trayIcons,size='standard',features={},formats=[],maxText=8192}){
  if(!name||!appId||!path.isAbsolute(html))throw Error('Missing desktop identity or entry')
  app.setName(name)
  if(windows)app.setAppUserModelId(appId)
  if(!app.requestSingleInstanceLock()){app.quit();return}
  const entry=pathToFileURL(html).href
  const enabled={
    settings:!!features.settings,commands:!!features.commands,preview:!!features.preview,
    tray:!!features.tray&&windows&&!!trayIcons,export:formats.length>0,recovery:!!features.recovery,
  }
  const flags=Object.keys(enabled).filter(k=>enabled[k]).join(',')
  const styles=new WeakMap()
  let win,pending,preview,tray,quitting=false,parked=false,asking=false
  let closeAction='quit',locale='zh-CN'
  const text=(zh,en)=>locale==='zh-CN'?zh:en
  const file=role=>path.join(app.getPath('userData'),role==='preview'?'preview-bounds.json':'bounds.json')
  function readBounds(role='main'){
    try{return JSON.parse(fs.readFileSync(file(role),'utf8'))||{}}catch{return {}}
  }
  function snapshot(w) {
    const {edge,dark}=styles.get(w)
    return {rect:w.getNormalBounds(),maximized:w.isMaximized(),edge,dark,tray:!!tray,closeAction,locale}
  }
  function remember(w) {
    const {role}=styles.get(w)
    try{fs.writeFileSync(file(role),JSON.stringify(snapshot(w)),'utf8')}
    catch(error){console.warn('Could not remember window geometry',error.message)}
  }
  function overlay(dark) {
    return { color:'#00000000', symbolColor:dark?'#EFEFF2':'#26262C', height:34 }
  }
  function metrics(w) {
    const s = styles.get(w)
    const rect=w.getBounds()
    const scale=screen.getDisplayMatching(rect).scaleFactor
    const maximized=w.isMaximized() || w.isFullScreen()
    const snapped=windows && w.isSnapped()
    const shape=s.custom && !maximized && !snapped
    const key=shape ? [s.edge,rect.width,rect.height,scale].join(':') : ''
    if (key!==s.mask) {
      // Include Windows' invisible sizing frame in the hit region. Keep the client
      // surface transparent at the corners, so the visible edge is antialiased.
      try {
        const region=shape?cornerRegion(rect.width+16,rect.height+8,Number(s.edge)):[]
        w.setShape(region)
        s.mask=key
      } catch(error) {
        if(s.mask)w.setShape([])
        s.mask=''
        console.warn('Could not apply custom outline',error.message)
      }
    }
    // The Windows sizing frame rounds outwards at fractional DPI. Only the
    // content bounds track the visible surface drawn by the renderer.
    const client = w.getContentBounds()
    const shadow = s.shadow?.update(client,s.mask ? Number(s.edge) : 0,s.dark,scale) ?? false
    return {width:client.width,height:client.height,maximized,snapped,scale,shaped:!!s.mask,shadow}
  }
  function sync(w) {
    if (!w || w.isDestroyed()) return
    const s = styles.get(w)
    if (w.isMinimized() || !w.isVisible()) {
      s.shadow?.hide()
      return
    }
    // A normal move updates the native shadow without making React re-render.
    const next = metrics(w)
    if (s.last && Object.keys(next).every(k=>next[k]===s.last[k])) return
    s.last = next
    w.webContents.send('serein:metrics',next)
  }
  function owner(event,mainOnly=false) {
    const w=BrowserWindow.fromWebContents(event.sender)
    if(!w||w.isDestroyed()||!styles.has(w)||event.senderFrame!==w.webContents.mainFrame||
       event.senderFrame?.url!==entry||(mainOnly&&w!==win))throw Error('Invalid window')
    return w
  }
  ipcMain.handle('serein:style',(event,dark,edge,language,tinted=false)=>{
    const w=owner(event)
    if(typeof tinted!=='boolean'||typeof dark!=='boolean'||!edges.includes(edge)||!['zh-CN','en'].includes(language))throw Error('Invalid style')
    const s=styles.get(w)
    if(s.role==='main'&&language!==locale){locale=language;trayMenu()}
    if(windows&&(edge!=='native')!==s.custom){
      if(w===win&&!pending)open({...snapshot(w),dark,edge},w)
      return metrics(w)
    }
    s.edge=edge
    if(s.dark!==dark||!!s.tinted!==tinted){
      s.dark=dark
      s.tinted=tinted
      if(windows)w.setTitleBarOverlay(overlay(dark||tinted))
    }
    return metrics(w)
  })

  let loading=false
  if(enabled.export)ipcMain.handle('serein:export',async(event,name,format,source)=>{
    const w=owner(event,true)
    if (loading || !formats.includes(format) || typeof name!=='string'
      || typeof source!=='string' || source.length>maxText || name.length>64) return 'error'
    const clean=name.replace(/[\\/:*?"<>|\x00-\x1f]/g,'-').trim().replace(/[. ]+$/,'') || 'serein'
    loading=true
    try {
      const result=await dialog.showSaveDialog(w,{ title:text('导出文件','Export file'), defaultPath:clean+'.'+format,
        filters:[{name:format.toUpperCase(),extensions:[format]}] })
      if(result.canceled || !result.filePath) return 'cancel'
      if(path.extname(result.filePath).toLowerCase()!=='.'+format) return 'error'
      await fs.promises.writeFile(result.filePath,source,'utf8')
      return 'ok'
    } catch { return 'error' }
    finally { loading=false }
  })

  function front(){
    if(parked&&tray&&!win){parked=false;open();return}
    if(!win||win.isDestroyed())return
    if(win.isMinimized())win.restore()
    win.show()
    win.focus()
  }
  const iconPath=()=>nativeTheme.shouldUseDarkColorsForSystemIntegratedUI?trayIcons.light:trayIcons.dark
  function hideTray(){
    if(tray&&!tray.isDestroyed())tray.destroy()
    tray=undefined
  }
  function trayMenu(){
    if(!tray)return
    tray.setContextMenu(Menu.buildFromTemplate([
      {label:text('显示 ','Show ')+name,click:front},
      {type:'separator'},
      {label:text('退出','Quit'),click:()=>app.quit()},
    ]))
  }
  function setTray(value){
    if(!value||!enabled.tray)hideTray()
    else if(!tray){
      try{
        tray=new Tray(iconPath())
        tray.setToolTip(name)
        tray.on('click',front)
        trayMenu()
      }catch(error){hideTray();console.warn('Tray unavailable',error.message)}
    }
    return !!tray
  }
  if(enabled.tray){
    ipcMain.handle('serein:tray',(event,value)=>{
      const w=owner(event,true)
      if(typeof value!=='boolean')throw Error('Invalid tray state')
      const visible=setTray(value)
      if(!visible)closeAction='quit'
      remember(w)
      return visible
    })
    ipcMain.handle('serein:close-action',(event,value)=>{
      const w=owner(event,true)
      if(!tray||!choices.includes(value))throw Error('Invalid close action')
      closeAction=value
      remember(w)
      return closeAction
    })
  }
  if(enabled.recovery){
    // One opaque slot per app process. Never put recovery data into bounds,
    // launch arguments or the preview. A replacement window may only read.
    let snapshot=''
    ipcMain.handle('serein:read-recovery',event=>{
      const w=owner(event)
      if(w!==win&&w!==pending)throw Error('Invalid recovery window')
      return snapshot
    })
    ipcMain.handle('serein:write-recovery',(event,value)=>{
      owner(event,true)
      if(typeof value!=='string')throw Error('Invalid recovery data')
      snapshot=value
    })
  }
  if(enabled.preview)ipcMain.handle('serein:preview',event=>{
    const w=owner(event,true)
    if(preview&&!preview.isDestroyed()){
      if(preview.isMinimized())preview.restore()
      preview.focus()
      return true
    }
    const {dark,edge}=styles.get(w)
    open({...readBounds('preview'),dark,edge},null,'preview')
    return true
  })

  // A parked application has no BrowserWindow, renderer or shadow. Its tray
  // owns the restore command. Only an explicit Quit ends that session.
  async function askBeforeClose(w) {
    if(asking)return
    asking=true
    try{
      const result=await dialog.showMessageBox(w,{
        type:'question',message:text('关闭窗口后要保留托盘图标吗？','Keep the tray icon when closing?'),
        buttons:[text('收至托盘','Keep in tray'),text('退出','Quit'),text('取消','Cancel')],
        checkboxLabel:text('记住选择','Remember my choice'),cancelId:2,defaultId:0,
      })
      if(w!==win||w.isDestroyed()||result.response===2||quitting)return
      const choice=result.response===0?'tray':'quit'
      if(result.checkboxChecked)closeAction=choice
      styles.get(w).answer=choice
      w.close()
    }catch(error){console.warn('Close prompt failed',error.message)}
    finally{asking=false}
  }
  function onClose(w,event){
    const s=styles.get(w)
    if(s.role==='preview'){remember(w);return}
    if(w!==win)return
    if(pending&&!pending.isDestroyed())pending.destroy()
    const choice=s.answer??closeAction
    if(tray&&!quitting&&choice==='ask'){event.preventDefault();void askBeforeClose(w);return}
    parked=!!tray&&!quitting&&choice==='tray'
    if(preview&&!preview.isDestroyed()){remember(preview);preview.destroy()}
    remember(w)
  }

  function open(stored=readBounds(),previous,role='main'){
    const child=role==='preview'
    if(!child&&!previous){
      locale=stored.locale==='en'?'en':'zh-CN'
      if(stored.tray===true)setTray(true)
      closeAction=tray&&choices.includes(stored.closeAction)?stored.closeAction:'quit'
    }
    const edge=edges.includes(stored.edge)?stored.edge:'18'
    const custom=windows&&edge!=='native'
    const dark=typeof stored.dark==='boolean'?stored.dark:nativeTheme.shouldUseDarkColors
    const preset=child?'compact':size
    const bounds=fitWindow(stored.rect,screen.getAllDisplays(),screen.getPrimaryDisplay(),preset)
    const w=new BrowserWindow({
      ...bounds,title:child?name+text(' · 预览',' · Preview'):name,show:false,autoHideMenuBar:true,
      ...(child?{parent:win,skipTaskbar:true}:{}),icon,
      frame:!windows,titleBarStyle:'hidden',titleBarOverlay:windows?overlay(dark):false,
      roundedCorners:!custom,thickFrame:true,backgroundMaterial:'none',backgroundColor:'#00000000',
      webPreferences:{preload:path.join(__dirname,'preload.cjs'),nodeIntegration:false,
        contextIsolation:true,sandbox:true,webviewTag:false,spellcheck:false,
        additionalArguments:['--serein-edge='+edge,'--serein-features='+flags,'--serein-role='+role,
          '--serein-compare='+!!previous,'--serein-tray='+(tray?'shown':'hidden'),'--serein-close='+closeAction]},
    })
    if(child)preview=w
    else if(previous)pending=w
    else win=w
    styles.set(w,{edge,dark,custom,role,preset,mask:'',shadow:custom?createShadow(w):null})
    const tab=w.webContents
    tab.setWindowOpenHandler(()=>({action:'deny'}))
    tab.on('will-navigate',e=>e.preventDefault())
    tab.on('will-attach-webview',e=>e.preventDefault())
    if(child)tab.on('page-title-updated',e=>e.preventDefault())
    // A renderer that never paints must not leave an invisible, single-instance process.
    let waiting=true
    const failedStart=()=>{
      if(!waiting||w.isDestroyed())return
      waiting=false
      clearTimeout(timeout)
      w.destroy()
      if(!quitting)dialog.showErrorBox(name,text('窗口加载失败，请重新打开。','The window failed to load. Please reopen it.'))
    }
    const timeout=setTimeout(failedStart,15000)
    w.once('closed',()=>clearTimeout(timeout))
    w.once('ready-to-show',()=>{
      if(!waiting)return
      waiting=false
      clearTimeout(timeout)
      if(previous?.isDestroyed()||(child&&(!win||win.isDestroyed()))){w.destroy();return}
      if(stored.maximized===true)w.maximize()
      metrics(w)
      if(!child){win=w;pending=undefined}
      w.show()
      sync(w)
      if(previous){
        const reopen=preview&&!preview.isDestroyed()
        if(reopen){remember(preview);preview.destroy()}
        previous.destroy()
        if(reopen)open({...readBounds('preview'),edge,dark},null,'preview')
      }
    })
    for(const event of ['resize','resized','maximize','unmaximize','restore','minimize','show','hide',
                         'move','moved','enter-full-screen','leave-full-screen'])
      w.on(event,()=>sync(w))
    w.on('close',event=>onClose(w,event))
    w.on('closed',()=>{
      styles.get(w).shadow?.dispose()
      if(preview===w)preview=undefined
      if(win===w)win=undefined
      if(pending===w)pending=undefined
    })
    w.loadURL(entry).catch(error=>{
      console.error(error.message)
      failedStart()
    })
  }
  app.on('second-instance',front)
  app.on('before-quit',()=>{quitting=true;parked=false})
  app.on('will-quit',hideTray)
  app.whenReady().then(()=>{
    Menu.setApplicationMenu(null)
    const {defaultSession}=require('electron').session
    const allowed=(wc,permission)=>permission==='clipboard-sanitized-write'
      && !!wc&&!wc.isDestroyed()&&wc===win?.webContents&&wc.getURL()===entry
    defaultSession.setPermissionRequestHandler((wc,permission,answer)=>answer(allowed(wc,permission)))
    defaultSession.setPermissionCheckHandler(allowed)
    defaultSession.on('will-download',event=>event.preventDefault())
    nativeTheme.on('updated',()=>tray?.setImage(iconPath()))
    open()
    screen.on('display-metrics-changed',()=>{sync(win);sync(preview)})
    screen.on('display-removed',()=>{
      for(const w of [win,preview]){
        if(!w||w.isDestroyed()||w.isMaximized())continue
        const {x,y,width,height,minWidth,minHeight}=fitWindow(w.getBounds(),screen.getAllDisplays(),
          screen.getPrimaryDisplay(),styles.get(w).preset)
        w.setMinimumSize(minWidth,minHeight)
        w.setBounds({x,y,width,height})
        sync(w)
      }
    })
    app.on('activate',()=>{if(parked)front();else if(!win)open()})
  })
  app.on('window-all-closed',()=>{if(!parked||!tray)app.quit()})
}
module.exports={createDesktop}
