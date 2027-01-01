import { crc32 } from 'node:zlib'
import { existsSync, lstatSync, readFileSync } from 'node:fs'
import { dirname,join } from 'node:path'
import { applyFiles, readEditableJSON } from './changes.mjs'

// Keep the same bounds for all hosts and reject truncated images before writing.
export function readIcon(path) {
  const stat=lstatSync(path)
  if (!stat.isFile() || stat.size>4*1024*1024) throw Error('Use a local PNG up to 4 MiB.')
  const data=readFileSync(path)
  const invalid=()=>{throw Error('Expected a complete square PNG from 32 to 2048 pixels.')}
  if(data.length<45 || data.subarray(0,8).toString('hex')!=='89504e470d0a1a0a')invalid()
  const size=data.readUInt32BE(16)
  if(size<32||size>2048||size!==data.readUInt32BE(20))invalid()
  let pixels=false
  for(let at=8;at+12<=data.length;){
    const len=data.readUInt32BE(at)
    const kind=data.toString('latin1',at+4,at+8)
    const end=at+8+len
    if(end+4>data.length || crc32(data.subarray(at+4,end))!==data.readUInt32BE(end))invalid()
    if(at===8 && (kind!=='IHDR'||len!==13))invalid()
    if(kind==='IDAT' && len)pixels=true
    if(kind==='IEND'){
      if(len||!pixels||end+4!==data.length)invalid()
      return data
    }
    at=end+4
  }
  invalid()
}

export function displayName(input) {
  const name=input.trim()
  if(!name || name.length>64 || /[\x00-\x1f\x7f]/.test(name))throw Error('Use a short application name.')
  return name
}
export function themeName(theme) {
  if(!['turquoise','ocean','sunset','nocturne','iris','jade','vermilion','lavender','stellar','mist'].includes(theme))throw Error('Unknown theme.')
  return theme
}
export const htmlName=name=>name.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')

// Only edit the display fields owned by the generated app. In particular,
// package names, Tauri identifiers, Cargo manifests and user data stay put.
export function brand(dir,project,options) {
  const {name:id,version,target}=project
  const native=target==='native'
  const before={},after={},issues=[]
  function take(key) {
    const file=join(dir,key)
    if(!lstatSync(dirname(file)).isDirectory()||!lstatSync(file).isFile())throw Error('Expected a regular project file: '+key)
    return before[key]=readFileSync(file)
  }
  const parse=key=>readEditableJSON(take(key))
  function save(key,value) {
    const source=before[key].toString()
    const indent=source.match(/\n([ \t]+)"/)?.[1]??(source.includes('\n')?'  ':'')
    const eol=source.includes('\r\n')?'\r\n':'\n'
    after[key]=Buffer.from(JSON.stringify(value,null,indent).replaceAll('\n',eol)+(source.endsWith('\n')?eol:''))
  }
  const config=parse('project.json')
  const previous=config.name
  const rename=options.name!==undefined
  // Queries and unrelated edits must preserve even noncanonical display names.
  if(!rename && displayName(previous)!==previous)issues.push('应用名称含首尾空格，可用 --name 确认修改。')
  const name=rename?displayName(options.name):previous
  const theme=themeName(options.theme??config.theme)
  if((options.theme!==undefined && config.theme!==theme) || (rename && name!==previous)){
    config.name=name
    config.theme=theme
    save('project.json',config)
  }
  function sync(object,field,label) {
    if(object[field]!==previous&&!rename)issues.push(label+' 与 project.json 不一致，请确认后用 --name 同步。')
    if(rename && object[field]!==name){
      object[field]=name
      return true
    }
    return false
  }
  if(!native) {
    if(target!=='react') {
      const pkg=parse('package.json')
      if(sync(pkg,'productName','package.json · productName'))save('package.json',pkg)
    }
    if(target==='tauri'){
      const file='src-tauri/tauri.conf.json',tauri=parse(file)
      const main=tauri.app?.windows?.filter(w=>w.label==='main')
      if(main?.length!==1)throw Error('Check src-tauri/tauri.conf.json. Expected one main window.')
      const changed=sync(tauri,'productName','tauri.conf.json · productName')
      if(sync(main[0],'title','Tauri 主窗口标题')||changed)save(file,tauri)
    }
    const html=take('index.html').toString()
    const titles=[...html.matchAll(/<title>([^<]*)<\/title>/gi)]
    if(titles.length!==1) {
      if(rename)throw Error('Review the custom title in index.html before renaming.')
      issues.push('请手动核对 index.html 的自定义页面标题。')
    } else {
      if(titles[0][1]!==htmlName(previous)&&!rename)issues.push('index.html 标题与 project.json 不一致。')
      if(rename&&titles[0][1]!==htmlName(name))
        after['index.html']=Buffer.from(html.replace(titles[0][0],()=>'<title>'+htmlName(name)+'</title>'))
    }
  }
  const asset='public/app.png'
  const supportsIcon=!native || (existsSync(join(dir,'build.rs')) && take('build.rs').toString().includes('public/app.png'))
  if(supportsIcon) {
    const folder=lstatSync(join(dir,'public'),{throwIfNoEntry:false})
    if(folder&&!folder.isDirectory())throw Error('Expected a real directory: public')
    if(lstatSync(join(dir,asset),{throwIfNoEntry:false}))take(asset)
    else before[asset]=null
    if(options.icon!==undefined){
      if(!folder)throw Error('Restore the public directory before replacing public/app.png.')
      after[asset]=readIcon(options.icon)
    }else if(before[asset]===null)issues.push('缺少 public/app.png，请用 --icon 补上应用图标。')
    else try {readIcon(join(dir,asset))}catch{issues.push('请替换无效的 public/app.png。')}
  } else {
    const info='此原生模板未接入窗口和 EXE 图标。升级组件库不会替换入口，请查 references/native.md。'
    if(options.icon!==undefined)throw Error(info)
    issues.push(info)
  }
  const changes=Object.keys(after).filter(k=>before[k]===null||!before[k].equals(after[k]))
  const dryRun=!!options['dry-run']
  if(!dryRun&&changes.length)applyFiles(dir,before,after,changes)
  return {action:'brand',dryRun,target,id,version,name,theme,icon:supportsIcon?asset:null,changes,issues}
}

export function describeBrand(info) {
  const lines=[info.name+' · '+info.target+' · '+info.theme,'应用标识保留 '+info.id]
  if(info.changes.length)lines.push((info.dryRun?'将同步 ':'已同步 ')+info.changes.join('、'))
  else lines.push(info.issues.length?'未写入文件。':'品牌配置一致。')
  return [...lines,...info.issues].join('\n')
}
