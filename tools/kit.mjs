// Build a portable Agent Skill. Source copies and tarballs stay outside the packaged applications.
import { execFileSync } from 'node:child_process'
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync, lstatSync, existsSync } from 'node:fs'
import { join, relative, resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { createHash } from 'node:crypto'
import { fingerprint, vendor } from '../skills/serein/scripts/native.mjs'
import { browseGuide, checkIndex, recipeFiles } from './component-index.mjs'
import { parts } from '../skills/serein/scripts/version.mjs'

checkIndex()
const root=resolve(dirname(fileURLToPath(import.meta.url)), '..')
const {values:options}=parseArgs({options:{'refresh-locks':{type:'boolean'},offline:{type:'boolean'}}})
const read=p=>JSON.parse(readFileSync(p,'utf8'))
const write=(p,data)=>writeFileSync(p,JSON.stringify(data,null,2)+'\n')
const digest=file=>createHash('sha256').update(readFileSync(file)).digest('hex')
const release=read(join(root,'package.json')).version
const meta=process.env.npm_execpath
if (!meta || !/\bpnpm\.(cjs|mjs|js)$/i.test(meta)) throw Error('Run with pnpm kit')
const pnpm=(cwd,args)=>execFileSync(process.execPath,[meta,...args],{cwd,stdio:'inherit',windowsHide:true})
const area=join(root,'.cache','kits')
mkdirSync(area,{recursive:true})
const run=mkdtempSync(join(area,release+'-'))
const output=join(run,'serein')
const archives=join(run,'packed')
mkdirSync(archives)
pnpm(root,['--filter','./packages/**','pack','--pack-destination',archives])
// Copy only the versioned source tree. Exclude local installs, tests, saved designs and hidden files.
function mirror(src,dest,omit) {
  mkdirSync(dest,{recursive:true})
  for(const entry of readdirSync(src,{withFileTypes:true})){
    if(entry.name===omit)continue
    if(entry.isSymbolicLink()) throw Error('Refusing linked kit input: '+entry.name)
    if((entry.name.startsWith('.') && !['.gitignore','.gitattributes'].includes(entry.name))||
       ['node_modules','dist','vendor','release','assets','test-results','target','gen'].includes(entry.name)) continue
    const from=join(src,entry.name), to=join(dest,entry.name)
    if(entry.isDirectory())mirror(from,to,omit)
    else if(entry.isFile()&&/(\.(cjs|mjs|ts|tsx|html|css|json|md|yaml|gitignore|gitattributes|png|rs|toml|lock))$/.test(entry.name))copyFileSync(from,to)
  }
}
mirror(join(root,'skills','serein'),output)
// Only the self-contained YAML reader ships with the CLI. Consumers need no install.
const yaml=join(root,'node_modules','js-yaml')
const readers=join(output,'scripts','vendor')
mkdirSync(readers)
copyFileSync(join(yaml,'dist','js-yaml.mjs'),join(readers,'js-yaml.mjs'))
copyFileSync(join(yaml,'LICENSE'),join(readers,'js-yaml-LICENSE.md'))
copyFileSync(join(root,'LICENSE.md'),join(output,'LICENSE.md'))
copyFileSync(join(root,'TRADEMARKS.md'),join(output,'TRADEMARKS.md'))
writeFileSync(join(output,'references/browse.md'),browseGuide('../assets/library/'))
const asset=join(output,'assets')
const monitor=join(root,'templates/monitoring')
function monitoringFiles(dest,native){
  const src=join(dest,'src')
  const base=join(root,native?'native/gallery/src':'apps/atelier/src')
  const data=native?'monitor_data.rs':'monitor-data.ts'
  const marker='../../../examples/fixtures/monitoring.json'
  const source=readFileSync(join(base,data),'utf8')
  if(source.split(marker).length!==2) throw Error('Missing monitoring data import in '+data)
  writeFileSync(join(src,data),source.replace(marker,native?'monitoring.json':'./monitoring.json'))
  copyFileSync(join(root,'examples/fixtures/monitoring.json'),join(src,'monitoring.json'))
  const files=native?['monitoring.rs','monitor_table.rs','monitor_tests.rs']:['monitoring.tsx','monitoring.css']
  for(const file of files) copyFileSync(join(base,file),join(src,file))
  const entry=native?'main.rs':'workspace.tsx'
  copyFileSync(join(monitor,entry),join(src,entry))
  const notes=readFileSync(join(monitor,'README.md'),'utf8')
  const readme=join(dest,'README.md')
  writeFileSync(readme,(native?'# Serein Native\n\n使用 `cargo run --locked` 启动。':readFileSync(readme,'utf8').trimEnd())+'\n\n'+notes)
}
for(const charts of [false,true])for(const target of ['desktop','tauri','react']){
  const key=charts?target+'-monitoring':target
  const dest=join(asset,key)
  mirror(join(root,'templates','common'),dest)
  mirror(join(root,'templates',target==='desktop'?'starter':target),dest)
  copyFileSync(join(root,'LICENSE.md'),join(dest,'SEREIN-LICENSE.md'))
  const spec=read(join(dest,'package.json'))
  if(charts)monitoringFiles(dest,false)
  const names=parts(target,charts)
  const overrides=[]
  mkdirSync(join(dest,'vendor'))
  for(const part of names){
    const name='@serein/'+part
    const archive='serein-'+part+'-'+release+'.tgz'
    const src=join(archives,archive)
    if (!lstatSync(src).isFile()) throw Error('Missing package: '+archive)
    copyFileSync(src,join(dest,'vendor',archive))
    const specifier='file:vendor/'+archive
    spec.dependencies[name]=specifier
    overrides.push("  '"+name+"': '"+specifier+"'")
  }
  spec.serein={target,version:release,...(charts?{charts}: {})}
  write(join(dest,'package.json'),spec)
  writeFileSync(join(dest,'pnpm-workspace.yaml'),[
    'allowBuilds:',"  '@astryxdesign/core': false",'  esbuild: false',
    'overrides:',...overrides,''].join('\n'))
  const lock=join(root,'templates','locks',key+'.yaml')
  const src=join(dest,'pnpm-lock.yaml')
  const refresh=options['refresh-locks']
  if(!refresh && !existsSync(lock)) throw Error('First run: pnpm kit --refresh-locks')
  if(!refresh)copyFileSync(lock,src)
  pnpm(dest,['install','--ignore-scripts','--lockfile-only',refresh?'--no-frozen-lockfile':'--frozen-lockfile',
    ...(options.offline?['--offline']:[])])
  const lockText=readFileSync(src,'utf8')
  if(/\b(workspace:|link:|file:(?!vendor\/serein-)|[A-Z]:[\\/])|github\.com\/Leon0555/i.test(lockText))
    throw Error('Non-portable lockfile '+target)
  for(const file of readdirSync(join(dest,'vendor'))){
    const expected=createHash('sha512').update(readFileSync(join(dest,'vendor',file))).digest('base64')
    if(!lockText.includes('integrity: sha512-'+expected+', tarball: file:vendor/'+file+'}'))
      throw Error('Archive has changed since the last lock: '+file+'. Review the change, then pnpm kit --refresh-locks')
  }
  if(refresh){
    mkdirSync(dirname(lock),{recursive:true})
    copyFileSync(src,lock)
  }
}
// Native clients get source and a Cargo lock, never a build cache, gallery or npm runtime.
const native=join(asset,'native')
const crate=join(root,'native/serein-native')
const nativeVersion=readFileSync(join(crate,'Cargo.toml'),'utf8').match(/^version = "([\w.-]+)"$/m)?.[1]
if (!nativeVersion) throw Error('Missing native crate version')
const path=vendor(nativeVersion)
const lib=join(native,path)
mirror(join(root,'templates/native'),native)
mirror(join(root,'templates/common/public'),join(native,'public'))
mirror(join(crate,'src'),join(lib,'src'))
mirror(join(crate,'examples'),join(lib,'examples'))
copyFileSync(join(crate,'Cargo.toml'),join(lib,'Cargo.toml'))
for(const file of ['LICENSE.md','TRADEMARKS.md'])copyFileSync(join(root,file),join(native,'SEREIN-'+file))
const manifest=join(native,'Cargo.toml')
const before=readFileSync(manifest,'utf8')
if(!before.includes('version = "='+nativeVersion+'", path = "../../native/serein-native"'))
  throw Error('Native template and crate versions differ')
writeFileSync(manifest,before.replace('../../native/serein-native',path))
write(join(native,'serein.lock'),{target:'native',version:nativeVersion,sha256:fingerprint(native,nativeVersion)})
// Optional native charts share the core's immutable version directory. One fingerprint
// covers both crates and a switch can stage them in one operation.
const withCharts=join(asset,'native-monitoring')
mirror(native,withCharts,'tests.rs')
mkdirSync(join(withCharts,path),{recursive:true})
mirror(lib,join(withCharts,path))
const chart=join(root,'native/serein-charts')
const chartDest=join(withCharts,path,'charts')
mirror(join(chart,'src'),join(chartDest,'src'))
const chartManifest=readFileSync(join(chart,'Cargo.toml'),'utf8')
if(!chartManifest.includes('version = "'+nativeVersion+'"')||!chartManifest.includes('path = "../serein-native"'))
  throw Error('Check chart and core crate versions')
writeFileSync(join(chartDest,'Cargo.toml'),chartManifest.replace('path = "../serein-native"','path = ".."'))
writeFileSync(join(withCharts,'Cargo.toml'),readFileSync(manifest,'utf8').replace('[dependencies]',
  '[dependencies]\nserein-charts = { version = "='+nativeVersion+'", path = "'+path+'/charts" }'))
const baseLock=readFileSync(join(native,'Cargo.lock'),'utf8').replaceAll('\r\n','\n')
const mainLock=readFileSync(join(root,'native/Cargo.lock'),'utf8').replaceAll('\r\n','\n')
const [head,...blocks]=baseLock.split('[[package]]\n')
const additions=mainLock.split('[[package]]\n').filter(b=>/^name = "(egui_plot|serein-charts)"/.test(b))
if(additions.length!==2) throw Error('Review chart lock dependencies')
for(const block of additions)blocks.splice(blocks.findIndex(b=>b>block),0,block)
const locked=head+blocks.map(b=>'[[package]]\n'+(b.startsWith('name = "serein-starter"\n')?
  b.replace(' "serein-native",',' "serein-charts",\n "serein-native",'):b)).join('')
writeFileSync(join(withCharts,'Cargo.lock'),locked)
monitoringFiles(withCharts,true)
write(join(withCharts,'serein.lock'),{target:'native',version:nativeVersion,charts:true,sha256:fingerprint(withCharts,nativeVersion)})
// Use the same data and feature module in the galleries and standalone templates.
// Normal projects don't receive the optional layout or its sample data.
const library=join(asset,'library')
mirror(join(root,'templates/assets'),library)
const docTargets=new Map([[join(root,'docs/browse.md'),join(output,'references/browse.md')]])
for(const file of readdirSync(library)) docTargets.set(join(root,'templates/assets',file),join(library,file))
const recipes=recipeFiles()
for(const file of recipes){
  const source=join(root,'apps/atelier/src/recipes',file)
  copyFileSync(source,join(library,file))
  docTargets.set(source,join(library,file))
}
for(const [source,outputName,relative] of [
  ['apps/atelier/src/assets-example.tsx','workspace.tsx','./library.json'],
  ['native/gallery/src/assets.rs','assets.rs','library.json']
]){
  docTargets.set(join(root,source),join(library,outputName))
  const body=readFileSync(join(root,source),'utf8')
  const marker='../../../templates/assets/library.json'
  if (body.split(marker).length!==2) throw Error('Missing library import in '+source)
  writeFileSync(join(library,outputName),body.replace(marker,relative))
}
// Resolve repository links against the same source paths used to build the offline library.
for(const name of ['SKILL.md','references/maintenance.md',...readdirSync(join(output,'references/tasks'))
  .filter(file=>file.endsWith('.md')).map(file=>'references/tasks/'+file)]){
  const file=join(output,name)
  const source=join(root,'skills/serein',name)
  const text=readFileSync(file,'utf8').replace(/\]\((\.\.\/[^)#]+)\)/g,(link,url)=>{
    const dest=docTargets.get(resolve(dirname(source),url))
    return dest?']('+relative(dirname(file),dest).replaceAll('\\','/')+')':link
  })
  writeFileSync(file,text)
}
// Native assets replace the base README, while the other asset layouts append to it.
const policy=readFileSync(join(root,'templates/serein-note.md'),'utf8').trim()
for(const dir of readdirSync(asset)){
  const file=dir==='library'?join(library,'native.md'):join(asset,dir,'README.md')
  writeFileSync(file,readFileSync(file,'utf8').trimEnd()+'\n\n'+policy+'\n')
}
const files={}
function index(dir){
  for(const entry of readdirSync(dir,{withFileTypes:true})){
    const file=join(dir,entry.name)
    if(entry.isDirectory())index(file)
    else if(entry.isFile())files[relative(asset,file).split('\\').join('/')]=digest(file)
    else throw Error('Unexpected kit input')
  }
}
index(asset)
write(join(asset,'index.json'),{version:release,nativeVersion,files})
write(join(root,'.cache','serein-kit.json'),
  {version:release,nativeVersion,folder:relative(root,output).split('\\').join('/')})
console.log('KIT',output,release,Object.keys(files).length,'files')
