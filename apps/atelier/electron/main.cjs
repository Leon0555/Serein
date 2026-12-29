const path=require('node:path')
const {createDesktop}=require('@serein/electron')
const brand=file=>path.join(__dirname,'..','assets','brand',file)
// The small composition is also exercised by the desktop integration tests.
const full=!process.argv.includes('--atelier-minimal')
createDesktop({
  name:'Serein Atelier',appId:'Serein.Atelier',
  html:path.join(__dirname,'..','dist','index.html'),
  icon:brand(process.platform==='win32'?'app.ico':'app.png'),
  trayIcons:{light:brand('tray-white.ico'),dark:brand('tray-ink.ico')},
  formats:['json','css','ts','rs'],maxText:32*1024,
  features:{settings:full,commands:full,tray:full,preview:full,recovery:full},
})
