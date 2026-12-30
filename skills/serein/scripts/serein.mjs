#!/usr/bin/env node
import { parseArgs } from 'node:util'
import { createHash } from 'node:crypto'
import { basename, dirname, resolve, join, sep, isAbsolute } from 'node:path'
import { fileURLToPath } from 'node:url'
import { existsSync, readFileSync, writeFileSync, mkdirSync, lstatSync, readdirSync } from 'node:fs'
import { inspectNative, nativeApp, switchNative } from './native.mjs'
import { components, describe } from './components.mjs'
import { validVersion } from './versions.mjs'
import { upgrade, rollback, readProject } from './version.mjs'

const help = [
  'Serein · Node 22.12+ · pnpm 11.25.0',
  '  create <empty-directory> [--name Lumen] [--id lumen] [--target desktop|tauri|react|native]',
  '         native: [--layout assets|monitoring] [--theme sunset|ocean|turquoise|iris|nocturne] · cargo run --locked',
  '         React targets: [--layout sidebar|split|compact|dashboard|conversation|assets|monitoring] [--locale zh-CN|en]',
  '         [--theme sunset|ocean|turquoise|iris|nocturne] [--icon path/to/square.png]',
  '         [--no-settings] [--no-commands] [--tray]',
  '  components [name] --project <project> | --target desktop|react|tauri|native [--json] [--brief]',
  '  inspect <project>      Verify a local project and print the pinned framework version',
  '  upgrade <project>      Apply the installed kit to a compatible project, preserving its own files',
  '  rollback <project>     Revert the latest upgrade while retaining business code and preferences',
  '  version [--target native]   Show the kit or native crate version',
  'No installation, publication or network request is performed by create.',
].join('\n')

const string={type:'string'}, bool={type:'boolean'}
const self=resolve(dirname(fileURLToPath(import.meta.url)),'..')
const json=value=>JSON.stringify(value,null,2)+'\n'
const sha=data=>createHash('sha256').update(data).digest('hex')
function check(valid,message){if(!valid) throw Error(message)}
function assets() {
  let root=join(self,'assets')
  if(!existsSync(join(root,'index.json'))){
    const repo=resolve(self,'..','..')
    const pointer=join(repo,'.cache','serein-kit.json')
    check(existsSync(pointer),'No built Serein kit. Run pnpm kit from the Serein repository.')
    const meta=JSON.parse(readFileSync(pointer,'utf8'))
    check(/^\.cache\/kits\/[\w.-]+\/serein$/.test(meta.folder),'Unexpected kit folder')
    root=join(repo,meta.folder,'assets')
  }
  const {version,nativeVersion,files}=JSON.parse(readFileSync(join(root,'index.json'),'utf8'))
  check(validVersion(version) && validVersion(nativeVersion),'Invalid kit version')
  function verifiedFiles(target) {
    const map=new Map()
    for(const [name,hash] of Object.entries(files)){
      if(!name.startsWith(target+'/'))continue
      const path=name.slice(target.length+1)
      check(path && !isAbsolute(path) && path.split('/').every(segment=>
        /^[A-Za-z0-9_.-]+$/.test(segment)&&segment!=='.'&&segment!=='..'),'Invalid kit path')
      const file=resolve(root,name)
      check(file.startsWith(root+sep) && lstatSync(file).isFile(),'Invalid kit file: '+name)
      const body=readFileSync(file)
      check(sha(body)===hash,'Kit file changed: '+name+'. Reinstall the reviewed kit.')
      map.set(path,body)
    }
    return map
  }
  function load(target,charts=false) {
    check(['desktop','tauri','react','native'].includes(target),'Expected --target desktop, tauri, react or native.')
    const map=verifiedFiles(charts?target+'-monitoring':target)
    if(target==='native') {
      const pin=JSON.parse(map.get('serein.lock'))
      check(pin.target===target&&pin.version===nativeVersion&&!!pin.charts===charts,'Inconsistent native kit')
      return {map,pin}
    }
    const pkg=JSON.parse(map.get('package.json'))
    check(pkg.serein.version===version&&pkg.serein.target===target&&!!pkg.serein.charts===charts,'Inconsistent kit manifest')
    return {map,pkg}
  }
  return {version,nativeVersion,load,library:()=>verifiedFiles('library')}
}

function install(project,options) {
  const release=assets()
  const target=options.target??'desktop', desktop=target!=='react'
  const {map,pkg}=release.load(target,options.layout==='monitoring')
  const name=(options.name??'Lumen').trim()
  const derived=basename(project).toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')
  const id=options.id??(/^[a-z][a-z0-9-]{0,47}$/.test(derived)?derived:'app-'+sha(project).slice(0,10))
  check(/^[a-z][a-z0-9-]{0,47}$/.test(id) && !/^(con|prn|aux|nul|com\d|lpt\d|electron|node_modules)$/i.test(id),
    'Use a distinct lowercase --id starting with a letter, then letters, numbers or hyphens (max 48).')
  check(name && name.length<=64 && !/[\x00-\x1f\x7f]/.test(name),'Use a short application name.')
  const layout=options.layout??(desktop?'sidebar':'compact'),theme=options.theme??'sunset'
  const locale=options.locale??'zh-CN'
  check(['compact','sidebar','split','dashboard','conversation','assets','monitoring'].includes(layout),'Unknown layout.')
  check(['turquoise','ocean','sunset','nocturne','iris'].includes(theme),'Unknown theme.')
  check(['zh-CN','en'].includes(locale),'Expected zh-CN or en.')
  check(!options.tray||(desktop&&!options['no-settings']),'Tray needs a desktop project with settings.')
  if (layout==='assets') {
    const library=release.library()
    const entries=target==='native' ? ['main.rs','assets.rs'] : ['workspace.tsx']
    for (const file of ['library.json',...entries]) {
      check(library.has(file),'Missing asset library template: '+file)
      map.set('src/'+file,library.get(file))
    }
    const notes=library.get(target==='native'?'native.md':'react.md')
    check(notes,'Missing asset library guide')
    if (target==='native') {
      map.delete('src/tests.rs')
      map.set('README.md',notes)
    } else {
      map.set('README.md',map.get('README.md').toString().trimEnd()+'\n\n'+notes)
    }
  }
  if(target==='native') {
    nativeApp(map,{name,id,theme},options)
    writeNew(project,map)
    const app=inspectNative(project)
    console.log('Created',name,'· native ·',theme,'· Serein',app.version,'\n'+project)
    console.log('cargo run --locked')
    return
  }
  pkg.name=id
  if(desktop)pkg.productName=name
  const config={name,layout,theme,locale,features:{
    settings:!options['no-settings'],commands:!options['no-commands'],tray:!!options.tray}}
  map.set('project.json',json(config))
  map.set('package.json',json(pkg))
  const title=name.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
  map.set('index.html',map.get('index.html').toString().replace('<title>Lumen</title>',()=>'<title>'+title+'</title>')
    .replace('lang="zh-CN"','lang="'+locale+'"'))
  if (target === 'tauri') {
    const file = 'src-tauri/tauri.conf.json'
    const config = JSON.parse(map.get(file))
    const presets = new Map([
      ['compact', [720,520,560,400]], ['split', [1440,900,1080,680]], ['conversation', [1280,820,900,600]],
    ])
    const [width,height,minWidth,minHeight] = presets.get(layout) ?? [1200,800,900,600]
    config.productName = name
    config.identifier = 'local.serein.' + id
    Object.assign(config.app.windows[0], { title: name, width, height, minWidth, minHeight })
    map.set(file, json(config))
    map.set('index.html', map.get('index.html').replace("connect-src 'none'", "connect-src ipc: http://ipc.localhost"))
    map.set('.gitignore', map.get('.gitignore').toString().trimEnd() + '\nsrc-tauri/target/\nsrc-tauri/gen/\nsrc-tauri/icons/app.ico\n')
  }
  if(options.icon){
    const stat=lstatSync(options.icon)
    check(stat.isFile() && stat.size<=4*1024*1024,'Use a local PNG smaller than 4 MiB.')
    const data=readFileSync(options.icon)
    const size=data.length>=32?data.readUInt32BE(16):0
    check(data.subarray(0,8).toString('hex')==='89504e470d0a1a0a' && data.toString('ascii',12,16)==='IHDR'
      && size>=32 && size<=2048 && size===data.readUInt32BE(20),'Expected a square PNG from 32 to 2048 pixels.')
    map.set('public/app.png',data)
  }
  writeNew(project,map)
  readProject(project)
  console.log('Created',name,'·',target,'·',layout,'·',theme,'· Serein',release.version,'\n'+project)
  console.log('pnpm install --frozen-lockfile\npnpm build\n'+(desktop?'pnpm start':'pnpm dev'))
}

function writeNew(project,map) {
  check(!existsSync(project)||(lstatSync(project).isDirectory()&&!readdirSync(project).length),
    'Destination must be empty. Choose a new folder or integrate the UI in your existing project.')
  mkdirSync(project,{recursive:true})
  for (const [file,body] of map) {
    const dest=join(project,file)
    mkdirSync(dirname(dest),{recursive:true})
    writeFileSync(dest,body,{flag:'wx'})
  }
}

try {
  const {values,positionals}=parseArgs({allowPositionals:true,strict:true,options:{
    target:string, name:string, id:string, layout:string, theme:string, locale:string, icon:string,
    'no-settings':bool,'no-commands':bool,tray:bool,help:bool,project:string,json:bool,brief:bool}})
  const [command,folder]=positionals
  if(values.help||!command)console.log(help)
  else if(command==='components'){
    check(positionals.length<=2 && Object.keys(values).every(k=>['project','target','json','brief'].includes(k)),
      'Expected one optional name, --project or --target, and optional --json or --brief.')
    const result=components(assets(),folder,values)
    console.log(values.json?json(result):describe(result))
  }
  else if (values.brief!==undefined || values.json!==undefined || values.project!==undefined) throw Error('Use --brief, --json or --project with components.')
  else if(command==='version')console.log(values.target==='native'?assets().nativeVersion:assets().version)
  else{
    check(folder && positionals.length===2,'Expected one project directory.\n'+help)
    const dir=resolve(folder)
    if(command==='create')install(dir,values)
    else{
      check(!Object.keys(values).length,'Creation flags cannot be used with '+command)
      if(existsSync(join(dir,'serein.lock'))){
        if(command==='inspect')console.log(json(inspectNative(dir)))
        else if(command==='upgrade')switchNative(dir,assets().load('native',inspectNative(dir).charts))
        else if(command==='rollback')switchNative(dir)
        else throw Error(help)
      }else if(command==='rollback')rollback(dir)
      else{
        const project=readProject(dir)
        if(command==='inspect')console.log(json({name:project.pkg.name,...project.pkg.serein}))
        else if(command==='upgrade')upgrade(project,assets().load(project.pkg.serein.target,project.pkg.serein.charts))
        else throw Error(help)
      }
    }
  }
}catch(error){console.error('Serein:',error.message);process.exitCode=1}
