#!/usr/bin/env node
import { parseArgs } from 'node:util'
import { createHash } from 'node:crypto'
import { basename, dirname, resolve, join, sep, isAbsolute } from 'node:path'
import { fileURLToPath } from 'node:url'
import { existsSync, readFileSync, writeFileSync, mkdirSync, mkdtempSync, renameSync, rmSync, unlinkSync, rmdirSync, lstatSync, readdirSync } from 'node:fs'
import { inspectNative, nativeApp, switchNative } from './native.mjs'
import { components, describe } from './components.mjs'
import { describeSwitch, recoveryStatus } from './changes.mjs'
import { withProject, newFile } from './transaction.mjs'
import { validVersion } from './versions.mjs'
import { readIcon, displayName, themeName, htmlName, brand, describeBrand } from './brand.mjs'
import { upgrade, rollback, readProject } from './version.mjs'

const help = [
  'Serein · Node 22.12+ · pnpm 11.25.0',
  '  create <empty-directory> [--name Lumen] [--id lumen] [--target desktop|tauri|react|native]',
  '         native: [--layout assets|monitoring] [--icon path/to/square.png] [--theme sunset|ocean|turquoise|iris|nocturne|jade|vermilion|lavender|stellar|mist] · cargo run --locked',
  '         React targets: [--layout sidebar|split|compact|dashboard|conversation|assets|monitoring] [--locale zh-CN|en]',
  '         [--theme sunset|ocean|turquoise|iris|nocturne|jade|vermilion|lavender|stellar|mist] [--icon path/to/square.png]',
  '         [--no-settings] [--no-commands] [--tray]',
  '  components [name] --project <project> | --target desktop|react|tauri|native [--json] [--brief]',
  '  brand <project> [--name NAME] [--icon square.png] [--theme THEME] [--dry-run] [--json]',
  '  inspect <project>      Verify a local project and print the pinned framework version',
  '  upgrade <project> [--dry-run] [--json] [--allow-network]    Apply the installed kit to a compatible project, preserving its own files',
  '  recover <project> [--dry-run] [--json]    Restore the state before an unfinished write',
  '  rollback <project> [--dry-run] [--json]   Revert the latest upgrade while retaining business code and preferences',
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
  const name=displayName(options.name??'Lumen')
  const derived=basename(project).toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')
  const id=options.id??(/^[a-z][a-z0-9-]{0,47}$/.test(derived)?derived:'app-'+sha(project).slice(0,10))
  check(/^[a-z][a-z0-9-]{0,47}$/.test(id) && !/^(con|prn|aux|nul|com\d|lpt\d|electron|node_modules)$/i.test(id),
    'Use a distinct lowercase --id starting with a letter, then letters, numbers or hyphens (max 48).')
  const layout=options.layout??(desktop?'sidebar':'compact'),theme=themeName(options.theme??'sunset')
  const locale=options.locale??'zh-CN'
  check(['compact','sidebar','split','dashboard','conversation','assets','monitoring'].includes(layout),'Unknown layout.')
  check(['zh-CN','en'].includes(locale),'Expected zh-CN or en.')
  check(!options.tray||(desktop&&!options['no-settings']),'Tray needs a desktop project with settings.')
  if(options.icon!==undefined)map.set('public/app.png',readIcon(options.icon))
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
    const app=writeNew(project,map,inspectNative)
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
  const title=htmlName(name)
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
  writeNew(project,map,readProject)
  console.log('Created',name,'·',target,'·',layout,'·',theme,'· Serein',release.version,'\n'+project)
  console.log('pnpm install --frozen-lockfile\npnpm build\n'+(desktop?'pnpm start':'pnpm dev'))
}

// Validate a sibling tree before publication. Preserve existing empty directories
// (including cwd and ACLs) with exclusive links and compensate only our own writes.
function writeNew(project,map,verify) {
  function empty(){
    const info=lstatSync(project,{throwIfNoEntry:false})
    check(!info||(info.isDirectory()&&!readdirSync(project).length),
      'Destination must be empty. Choose a new folder or integrate the UI in your existing project.')
    return !!info
  }
  empty()
  mkdirSync(dirname(project),{recursive:true})
  const stage=mkdtempSync(join(dirname(project),'.serein-create-'))
  let published=false
  try{
    for(const [file,body] of map){
      const dest=join(stage,file)
      mkdirSync(dirname(dest),{recursive:true})
      writeFileSync(dest,body,{flag:'wx'})
    }
    const result=verify(stage)
    if(!empty()){
      renameSync(stage,project)
      published=true
    }else{
      const made=[],folders=[]
      try{
        for(const [file,body] of map){
          const dest=join(project,file)
          let parent=project
          for(const part of file.split('/').slice(0,-1)){
            parent=join(parent,part)
            if(!folders.includes(parent)){mkdirSync(parent);folders.push(parent)}
            check(lstatSync(parent).isDirectory(),'Check folder: '+parent)
          }
          newFile(join(stage,file),dest)
          made.push([dest,sha(body)])
        }
      }catch(e){
        for(const [file,hash] of made.reverse()){
          if(lstatSync(file,{throwIfNoEntry:false})?.isFile()&&sha(readFileSync(file))===hash)unlinkSync(file)
        }
        for(const folder of folders.reverse())if(!readdirSync(folder).length)rmdirSync(folder)
        throw e
      }
    }
    return result
  }finally{if(!published)rmSync(stage,{recursive:true,force:true,maxRetries:3})}
}

function execute(command,folder,values,positionals){
  if(command==='brand') {
    check(folder && positionals.length===2 && Object.keys(values).every(k=>['name','theme','icon','dry-run','json'].includes(k)),
      'Expected brand <project> [--name NAME] [--theme THEME] [--icon PNG] [--dry-run] [--json].')
    const dir=resolve(folder)
    const project=existsSync(join(dir,'serein.lock')) ? inspectNative(dir) : readProject(dir).pkg
    const info=brand(dir,project.serein?{name:project.name,...project.serein}:project,values)
    console.log(values.json?json(info):describeBrand(info))
  }
  else if(command==='upgrade'||command==='rollback') {
    check(folder && positionals.length===2,'Expected one project directory.\n'+help)
    check(Object.keys(values).every(k=>['dry-run','json','allow-network'].includes(k)),'Creation flags cannot be used with '+command)
    const dir=resolve(folder), dryRun=!!values['dry-run']
    let result
    if(existsSync(join(dir,'serein.lock'))) {
      const kit=command==='upgrade'?assets().load('native',inspectNative(dir).charts):undefined
      result=switchNative(dir,kit,dryRun)
    } else if(command==='rollback')result=rollback(dir,dryRun)
    else {
      const project=readProject(dir)
      result=upgrade(project,assets().load(project.pkg.serein.target,project.pkg.serein.charts),dryRun,!!values['allow-network'])
    }
    if(command==='upgrade')
      result.rollback=recoveryStatus(result,()=>result.target==='native'?switchNative(dir,undefined,true):rollback(dir,true))
    console.log(values.json?json(result):describeSwitch(result))
  }
  else if(values['dry-run']!==undefined) throw Error('Use --dry-run with brand, upgrade or rollback.')
  else if(values.brief!==undefined || (values.json!==undefined&&command!=='inspect') || values.project!==undefined) throw Error('Use --brief, --json or --project with components.')
  else if(command==='version')console.log(values.target==='native'?assets().nativeVersion:assets().version)
  else{
    check(folder && positionals.length===2,'Expected one project directory.\n'+help)
    const dir=resolve(folder)
    if(command==='create')install(dir,values)
    else if(command==='inspect') {
      check(Object.keys(values).every(k=>k==='json'),'Creation flags cannot be used with '+command)
      if(existsSync(join(dir,'serein.lock')))console.log(json(inspectNative(dir)))
      else{
        const {pkg}=readProject(dir)
        console.log(json({name:pkg.name,...pkg.serein}))
      }
    } else throw Error(help)
  }
}

try {
  const {values,positionals}=parseArgs({allowPositionals:true,strict:true,options:{
    target:string, name:string, id:string, layout:string, theme:string, locale:string, icon:string,
    'dry-run':bool,'allow-network':bool,'no-settings':bool,'no-commands':bool,tray:bool,help:bool,project:string,json:bool,brief:bool}})
  const [command,folder]=positionals
  if(values['allow-network']&&command!=='upgrade')throw Error('--allow-network applies only to upgrade.')
  if(values.help||!command)console.log(help)
  else if(command==='components'){
    check(positionals.length<=2 && Object.keys(values).every(k=>['project','target','json','brief'].includes(k)),
      'Expected one optional name, --project or --target, and optional --json or --brief.')
    const result=components(assets(),folder,values)
    console.log(values.json?json(result):describe(result))
  }
  else if(command==='recover'){
    check(folder&&positionals.length===2&&Object.keys(values).every(k=>['dry-run','json'].includes(k)),
      'Expected recover <project> [--dry-run] [--json].')
    const preview=!!values['dry-run']
    const result=withProject(resolve(folder),!preview,command,preview)
    const labels={clean:'没有未完成的操作。',recoverable:'可恢复至操作前，尚未写入。',recovered:'已恢复至操作前，请重新运行 inspect。'}
    console.log(values.json?json(result):[result.reason||labels[result.status],...result.changes].join('\n'))
    if(result.status==='conflict')process.exitCode=1
  }
  else if(folder&&['upgrade','rollback','brand','inspect'].includes(command)){
    const write=command!=='inspect'&&!values['dry-run']&&(command!=='brand'||['name','theme','icon'].some(k=>Object.hasOwn(values,k)))
    withProject(resolve(folder),write,command,!write,()=>execute(command,folder,values,positionals))
  }
  else execute(command,folder,values,positionals)
}catch(error){
  const args=process.argv.slice(2)
  if((['brand','upgrade','rollback','recover','inspect'].includes(args[0])&&args.includes('--json'))||(args[0]==='inspect'&&error.status))
    console.log(json({action:args[0],dryRun:args.includes('--dry-run'),status:error.status||'blocked',reason:error.message,
      changes:error.changes,conflicts:error.conflicts,code:error.diagnostic}))
  else console.error('Serein:',error.message)
  process.exitCode=1
}
