// Sandboxed preload. Only named actions are exposed. The main process validates them again.
const {contextBridge,ipcRenderer}=require('electron')
const arg=key=>process.argv.find(s=>s.startsWith('--serein-'+key+'='))?.split('=')[1]
const role=arg('role')==='preview'?'preview':'main'
const flags=(arg('features')||'').split(',')
const main=role==='main'
const host={
  role,edge:arg('edge'),comparing:arg('compare')==='true',
  settings:main&&flags.includes('settings'),commands:main&&flags.includes('commands'),
  style:(dark,edge,language,tinted=false)=>ipcRenderer.invoke('serein:style',dark,edge,language,tinted),
  listen:handler=>{
    const receive=(_,info)=>handler(info)
    ipcRenderer.on('serein:metrics',receive)
    return ()=>ipcRenderer.removeListener('serein:metrics',receive)
  },
}
if(main&&flags.includes('tray')){
  host.tray=arg('tray')
  host.closeAction=arg('close')
  host.setTray=value=>ipcRenderer.invoke('serein:tray',value)
  host.setCloseAction=value=>ipcRenderer.invoke('serein:close-action',value)
}
if(main&&flags.includes('recovery'))host.recovery={
  read:()=>ipcRenderer.invoke('serein:read-recovery'),
  write:value=>ipcRenderer.invoke('serein:write-recovery',value),
}
if(main&&flags.includes('preview'))host.preview=()=>ipcRenderer.invoke('serein:preview')
if(main&&flags.includes('export'))host.saveText=(name,format,text)=>ipcRenderer.invoke('serein:export',name,format,text)
contextBridge.exposeInMainWorld('serein',host)
