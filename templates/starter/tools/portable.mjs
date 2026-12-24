// Windows unpacked app. Recreate only from a freshly built project and the exact Electron runtime.
import { createRequire } from 'node:module'
import { existsSync, mkdirSync, readFileSync, writeFileSync, copyFileSync, cpSync, readdirSync, lstatSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createHash } from 'node:crypto'

// Reused by the local design application and by an independent starter.
// Only edit the in-memory copy of the unsigned runtime. Leave the original
// installation, application manifest, Electron notices and Chromium licenses intact.
async function windowsExecutable(require, runtime, image, filename, pkg) {
  const { NtExecutable, NtExecutableResource, Data, Resource } = require('resedit')
  const { version, productName, description, author, copyright } = pkg
  const numbers = /^(\d+)\.(\d+)\.(\d+)(?:\.(\d+))?(?:-[\w.-]+)?(?:\+[\w.-]+)?$/.exec(version)
  if (!numbers || numbers.slice(1).some(v => Number(v) > 65535))
    throw Error('Windows needs a numeric application version with each part between 0 and 65535.')
  const parts = numbers.slice(1).map(v => Number(v ?? 0))
  if (!productName?.trim() || [productName, description, copyright].some(v => v?.includes('\0')))
    throw Error('Invalid product metadata')
  const ico = image.endsWith('.ico') ? readFileSync(image) : await require('png-to-ico').default(image)
  const icons = Data.IconFile.from(ico).icons.map(item => item.data)
  const exe = NtExecutable.from(readFileSync(join(runtime, 'electron.exe')))
  const res = NtExecutableResource.from(exe)
  const groups = Resource.IconGroupEntry.fromEntries(res.entries)
  const versions = Resource.VersionInfo.fromEntries(res.entries)
  if (!icons.length || groups.length !== 1 || versions.length !== 1)
    throw Error('Unexpected Electron icon or version resources. Review this runtime before packaging.')
  Resource.IconGroupEntry.replaceIconsForResource(res.entries, groups[0].id, groups[0].lang, icons)
  const info = versions[0]
  const translations = info.getAllLanguagesForStringValues()
  if (!translations.length) throw Error('Missing Electron version strings')
  const company = typeof author === 'string' ? author.split('<')[0].trim() : author?.name
  for (const locale of translations) {
    info.setFileVersion(...parts, locale.lang)
    info.setProductVersion(...parts, locale.lang)
    info.removeStringValue(locale, 'CompanyName')
    info.removeStringValue(locale, 'LegalCopyright')
    info.setStringValues(locale, {
      ProductName: productName, FileDescription: description?.trim() || productName,
      FileVersion: version, ProductVersion: version, InternalName: pkg.name, OriginalFilename: filename,
      ...(company && {CompanyName: company}), ...(copyright && {LegalCopyright: copyright}),
    })
  }
  info.outputToResourceEntries(res.entries)
  res.outputResource(exe)
  return Buffer.from(exe.generate())
}

export async function packageWindows({base,out,name,executable=name,required,extra,framework,icon='dist/app.png'}){
  const require = createRequire(join(base,'package.json'))
  const pkg = require('./package.json')
  const { productName, version, main, devDependencies } = pkg
  if (!/^[a-z0-9][a-z0-9 -]{0,63}$/i.test(executable)) throw Error('Invalid executable path')
  if (process.platform !== 'win32' || process.arch !== 'x64') throw Error('This portable target requires Windows x64.')
  if (!/^[a-z][a-z0-9-]{0,47}$/.test(name) || !/^[0-9][0-9A-Za-z.+-]+$/.test(version) ||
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
  const binary = await windowsExecutable(require, runtime, join(base, icon), executable+'.exe', pkg)
  const dest = join(out,'resources','app')
  const copy = (src,to,skip=()=>false) => cpSync(src,to,{recursive:true,errorOnExist:true,force:false,
    filter:p=>{if(lstatSync(p).isSymbolicLink())throw Error('Unexpected link in build input'); return !skip(p)}})
  mkdirSync(out,{recursive:true})
  for (const file of readdirSync(runtime)) {
    if (file === 'electron.exe') writeFileSync(join(out,executable+'.exe'),binary,{flag:'wx'})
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
  const license = join(base,'SEREIN-LICENSE.md')
  if (existsSync(license)) copyFileSync(license,join(out,'SEREIN-LICENSE.md'))
  const digest = createHash('sha256').update(binary).digest('hex')
  console.log('Portable folder:',out)
  console.log('Executable SHA-256:',digest)
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const base = resolve(dirname(fileURLToPath(import.meta.url)), '..')
  const { name, version, serein } = JSON.parse(readFileSync(join(base,'package.json'),'utf8'))
  await packageWindows({
    base, name, framework:serein.version,
    out: join(base, 'release', name + '-' + version + '-win32-x64'),
    required: ['dist/app.png', 'project.json'], extra:['project.json'],
  })
}
