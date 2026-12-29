// Build a portable Agent Skill. Source copies and tarballs stay outside the packaged applications.
import { execFileSync } from 'node:child_process'
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync, lstatSync, existsSync } from 'node:fs'
import { join, relative, resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { createHash } from 'node:crypto'
import { fingerprint, vendor } from '../skills/serein/scripts/native.mjs'
import { browseGuide, checkIndex } from './component-index.mjs'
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
function mirror(src,dest) {
  mkdirSync(dest,{recursive:true})
  for(const entry of readdirSync(src,{withFileTypes:true})){
    if(entry.isSymbolicLink()) throw Error('Refusing linked kit input: '+entry.name)
    if((entry.name.startsWith('.') && !['.gitignore','.gitattributes'].includes(entry.name))||
       ['node_modules','dist','vendor','release','assets','test-results','target','gen'].includes(entry.name)) continue
    const from=join(src,entry.name), to=join(dest,entry.name)
    if(entry.isDirectory())mirror(from,to)
    else if(entry.isFile()&&/(\.(cjs|mjs|ts|tsx|html|css|json|md|yaml|gitignore|gitattributes|png|rs|toml|lock))$/.test(entry.name))copyFileSync(from,to)
  }
}
mirror(join(root,'skills','serein'),output)
copyFileSync(join(root,'LICENSE.md'),join(output,'LICENSE.md'))
copyFileSync(join(root,'TRADEMARKS.md'),join(output,'TRADEMARKS.md'))
writeFileSync(join(output,'references/browse.md'),browseGuide('../assets/library/'))
const asset=join(output,'assets')
for(const target of ['desktop','tauri','react']){
  const dest=join(asset,target)
  mirror(join(root,'templates','common'),dest)
  mirror(join(root,'templates',target==='desktop'?'starter':target),dest)
  copyFileSync(join(root,'LICENSE.md'),join(dest,'SEREIN-LICENSE.md'))
  const spec=read(join(dest,'package.json'))
  const names=parts(target)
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
  spec.serein={target,version:release}
  write(join(dest,'package.json'),spec)
  writeFileSync(join(dest,'pnpm-workspace.yaml'),[
    'allowBuilds:',"  '@astryxdesign/core': false",'  esbuild: false',
    'overrides:',...overrides,''].join('\n'))
  const lock=join(root,'templates','locks',target+'.yaml')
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
// Use the same data and feature module in the galleries and standalone templates.
// Normal projects don't receive the optional layout or its sample data.
const library=join(asset,'library')
mirror(join(root,'templates/assets'),library)
const recipes=new Set(JSON.parse(readFileSync(join(library,'components.json'),'utf8')).items.map(item=>item.react.example).filter(Boolean))
for(const file of recipes) copyFileSync(join(root,'apps/atelier/src/recipes',file),join(library,file))
for(const [source,outputName,relative] of [
  ['apps/atelier/src/assets-example.tsx','workspace.tsx','./library.json'],
  ['native/gallery/src/assets.rs','assets.rs','library.json']
]){
  const body=readFileSync(join(root,source),'utf8')
  const marker='../../../templates/assets/library.json'
  if (body.split(marker).length!==2) throw Error('Missing library import in '+source)
  writeFileSync(join(library,outputName),body.replace(marker,relative))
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
