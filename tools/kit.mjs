// Build a portable Agent Skill. Source copies and tarballs stay outside the packaged applications.
import { execFileSync } from 'node:child_process'
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync, lstatSync, existsSync } from 'node:fs'
import { join, relative, resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { createHash } from 'node:crypto'
import { parts } from '../skills/serein/scripts/version.mjs'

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
    if((entry.name.startsWith('.') && entry.name!=='.gitignore')||
       ['node_modules','dist','vendor','release','assets','test-results','target','gen'].includes(entry.name)) continue
    const from=join(src,entry.name), to=join(dest,entry.name)
    if(entry.isDirectory())mirror(from,to)
    else if(entry.isFile()&&/(\.(cjs|mjs|ts|tsx|html|css|json|md|yaml|gitignore|png|rs|toml|lock))$/.test(entry.name))copyFileSync(from,to)
  }
}
mirror(join(root,'skills','serein'),output)
copyFileSync(join(root,'LICENSE.md'),join(output,'LICENSE.md'))
copyFileSync(join(root,'TRADEMARKS.md'),join(output,'TRADEMARKS.md'))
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
write(join(asset,'index.json'),{version:release,files})
write(join(root,'.cache','serein-kit.json'),
  {version:release,folder:relative(root,output).split('\\').join('/')})
console.log('KIT',output,release,Object.keys(files).length,'files')
