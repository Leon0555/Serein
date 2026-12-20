// Windows unpacked app. Recreate only from a freshly built project and the exact Electron runtime.
import { createRequire } from 'node:module'
import { existsSync, mkdirSync, readFileSync, writeFileSync, copyFileSync, cpSync, readdirSync, lstatSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createHash } from 'node:crypto'

// Reused by the local design application and by an independent starter.
export function packageWindows({base,out,name,executable=name,required,extra,framework}){
  const require = createRequire(join(base,'package.json'))
  const { productName, version, main, devDependencies } = require('./package.json')
  if (!/^[a-z0-9][a-z0-9 -]{0,63}$/i.test(executable)) throw Error('Invalid executable path')
  if (process.platform !== 'win32' || process.arch !== 'x64') throw Error('This portable target requires Windows x64.')
  if (!/^[a-z][a-z0-9-]{0,47}$/.test(name) || !/^[0-9][0-9A-Za-z.-]+$/.test(version) ||
      /^(con|prn|aux|nul|com\d|lpt\d|electron)$/i.test(name)) throw Error('Invalid executable name or version')
  const runtime = dirname(require('electron'))
  if (readFileSync(join(runtime,'version'),'utf8').trim() !== devDependencies.electron)
    throw Error('Unexpected Electron runtime')
  const host = resolve(dirname(require.resolve('@serein/electron')), '..')
  if (JSON.parse(readFileSync(join(host,'package.json'),'utf8')).version !== framework)
    throw Error('Install the selected framework version before packaging.')
  for (const file of ['dist/index.html','dist/THIRD-PARTY.md','electron/main.cjs',...required]) {
    if (!existsSync(join(base,file))) throw Error('Missing '+file)
  }
  if (existsSync(out)) throw Error('A build with this name already exists. Archive the previous output or bump your app version.')
  const dest = join(out,'resources','app')
  const copy = (src,to,skip=()=>false) => cpSync(src,to,{recursive:true,errorOnExist:true,force:false,
    filter:p=>{if(lstatSync(p).isSymbolicLink())throw Error('Unexpected link in build input'); return !skip(p)}})
  mkdirSync(out,{recursive:true})
  for (const file of readdirSync(runtime)) {
    if (file === 'electron.exe') copyFileSync(join(runtime,file),join(out,executable+'.exe'))
    else copy(join(runtime,file),join(out,file),p=>p===join(runtime,'resources','default_app.asar'))
  }
  mkdirSync(dest,{recursive:true})
  copy(join(base,'dist'),join(dest,'dist'))
  copy(join(base,'electron'),join(dest,'electron'))
  for (const file of extra) {
    mkdirSync(dirname(join(dest,file)),{recursive:true})
    copyFileSync(join(base,file),join(dest,file))
  }
  writeFileSync(join(dest,'package.json'),JSON.stringify({name,productName,version,main,private:true},null,2)+'\n',{flag:'wx'})
  const target=join(dest,'node_modules','@serein','electron')
  mkdirSync(join(target,'src'),{recursive:true})
  for (const file of ['package.json','src/index.cjs','src/preload.cjs','src/window.cjs','src/shadow.cjs'])
    copyFileSync(join(host,file),join(target,file))
  copyFileSync(join(base,'dist','THIRD-PARTY.md'),join(out,'THIRD-PARTY.md'))
  const digest = createHash('sha256').update(readFileSync(join(out,executable+'.exe'))).digest('hex')
  console.log('Portable folder:',out)
  console.log('Executable SHA-256:',digest)
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const base = resolve(dirname(fileURLToPath(import.meta.url)), '..')
  const { name, version, serein } = JSON.parse(readFileSync(join(base,'package.json'),'utf8'))
  packageWindows({
    base, name, framework:serein.version,
    out: join(base, 'release', name + '-' + version + '-win32-x64'),
    required: ['dist/app.png', 'project.json'], extra:['project.json'],
  })
}
