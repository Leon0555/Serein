// Windows unpacked app. Recreate only from a freshly built project and the exact Electron runtime.
import { createRequire, isBuiltin } from 'node:module'
import { existsSync, mkdirSync, readFileSync, writeFileSync, copyFileSync, cpSync, readdirSync, lstatSync, realpathSync } from 'node:fs'
import { dirname, join, resolve, relative, isAbsolute, sep } from 'node:path'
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

// Resolve literal imports without executing application code. Copy installed
// production packages (including their data and licenses), never a developer's
// entire node_modules. Relative paths inside electron/ retain their meaning.
function runtimeFiles(base, pkg, require, extra) {
  const ts = require('typescript')
  const root = join(base,'node_modules')
  const files = new Map()
  const visiting = new Set()
  const inside = (dir,file) => {
    const path = relative(dir,file)
    return path && !isAbsolute(path) && !path.startsWith('..'+sep) && path !== '..'
  }
  function collect(name, from, dest, ancestors, optional=false) {
    if (name==='electron' || name==='@serein/electron' || isBuiltin(name)) return
    if (!/^(?:@[\w-][\w.-]*\/)?[\w-][\w.-]*$/.test(name)) throw Error('Unsupported package name: '+name)
    const paths = createRequire(join(from,'package.json')).resolve.paths(name) ?? []
    const folder = paths.map(p=>join(p,name)).find(p=>inside(root,p) && existsSync(join(p,'package.json')))
    if (!folder && optional) return
    if (!folder) throw Error('Missing main-process dependency: '+name+'. Run pnpm install.')
    const source = realpathSync(folder)
    if (!inside(root,source)) throw Error('Use a self-contained installed package for '+name)
    // An ancestor with this name is visible to Node; a different version must be nested.
    if (ancestors.get(name)===source) return
    const target = join(dest,'node_modules',name)
    if (files.has(join(target,'package.json'))) return
    if (visiting.has(source)) throw Error('Unsupported dependency cycle through '+name)
    visiting.add(source)
    const next = new Map(ancestors).set(name,source)
    const manifest = JSON.parse(readFileSync(join(source,'package.json'),'utf8'))
    function list(dir) {
      for (const item of readdirSync(dir,{withFileTypes:true})) {
        if (item.name==='node_modules' || item.name==='.git') continue
        const path = join(dir,item.name)
        const rel = relative(source,path)
        if (item.isDirectory()) list(path)
        else if (!item.isFile() || /\.(?:node|dll|exe)$/i.test(item.name) || /^(\.env(?:\..*)?|\.npmrc)$/i.test(item.name))
          throw Error('Unsupported file in '+name+': '+rel+'. Use a dedicated packager.')
        else files.set(join(target,rel),path)
      }
    }
    list(source)
    const {dependencies,optionalDependencies,peerDependencies,peerDependenciesMeta} = manifest
    for (const dep of Object.keys({...dependencies,...optionalDependencies,...peerDependencies})) {
      const optional = Object.hasOwn(optionalDependencies??{},dep) ||
        (!Object.hasOwn(dependencies??{},dep) && peerDependenciesMeta?.[dep]?.optional)
      collect(dep,source,target,next,optional)
    }
    visiting.delete(source)
  }
  const app = join(base,'electron')
  function check(specifier, file, cjs=false) {
    if (!specifier || !ts.isStringLiteralLike(specifier))
      throw Error('Dynamic module in '+relative(base,file)+'. Use a literal import or a dedicated packager.')
    const id = specifier.text
    if (id==='electron' || id.startsWith('electron/') || isBuiltin(id)) return
    if (id.startsWith('.')) {
      const local = createRequire(file).resolve(id)
      if (local === join(base,'package.json') || extra.some(path=>local===join(base,path))) return
      if (!inside(app,local)) throw Error('Module outside electron/: '+id)
      if (lstatSync(resolve(dirname(file),id),{throwIfNoEntry:false})?.isDirectory() ||
          realpathSync(local)!==local) throw Error('Require the actual file, not a folder or link: '+id)
      return include(local)
    }
    const name = id.split('/').slice(0,id.startsWith('@')?2:1).join('/')
    if (!Object.hasOwn(pkg.dependencies??{},name) && !Object.hasOwn(pkg.optionalDependencies??{},name))
      throw Error('Declare the main-process dependency in dependencies: '+name)
    if (cjs) createRequire(file).resolve(id)
    collect(name,base,'',new Map())
  }
  // Follow only the application entry and explicit runtime assets. A developer's
  // scratch files, notes and environment must never enter the portable by accident.
  function include(file) {
    const rel = relative(base,file)
    if (files.has(rel)) return
    if (!inside(app,file) || rel.split(sep).some(part=>part.startsWith('.') || /^node_modules$/i.test(part)) ||
        !/\.(?:[cm]?js|json|html|css|svg|png|jpe?g|ico|webp|woff2?|wav|txt)$/i.test(rel) ||
        !lstatSync(file,{throwIfNoEntry:false})?.isFile() || realpathSync(file)!==file)
      throw Error('Unsupported runtime file: '+rel)
    files.set(rel,file)
    if (!/\.[cm]?js$/i.test(file)) return
    const code = ts.createSourceFile(file,readFileSync(file,'utf8'),ts.ScriptTarget.Latest)
    function visit(node) {
      if (ts.isCallExpression(node) && ['require','require.resolve','import','module.require'].includes(node.expression.getText(code)))
        check(node.arguments[0],file,node.expression.kind!==ts.SyntaxKind.ImportKeyword)
      if ((ts.isImportDeclaration(node)||ts.isExportDeclaration(node)) && node.moduleSpecifier)
        check(node.moduleSpecifier,file)
      ts.forEachChild(node,visit)
    }
    visit(code)
  }
  if (pkg.main!=='electron/main.cjs' || lstatSync(app).isSymbolicLink()) throw Error('Expected electron/main.cjs')
  include(join(base,pkg.main))
  const assets = pkg.sereinRuntimeFiles ?? []
  if (!Array.isArray(assets)) throw Error('Expected an array of runtime file paths in sereinRuntimeFiles.')
  for (const path of assets) {
    if (typeof path!=='string' || !path.startsWith('electron/') || /[\\:*?"<>|]/.test(path) ||
        path.split('/').some(part=>!part || part.startsWith('.') || /[. ]$/.test(part)))
      throw Error('Unsupported runtime file: '+path)
    include(join(base,path))
  }
  return files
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
  const modules = runtimeFiles(base,pkg,require,extra)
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
  for (const file of extra) {
    mkdirSync(dirname(join(dest,file)),{recursive:true})
    copyFileSync(join(base,file),join(dest,file))
  }
  const serein = pkg.serein && {target:pkg.serein.target,version:pkg.serein.version,charts:pkg.serein.charts}
  const manifest = {name,productName,version,main,private:true,type:pkg.type,serein}
  writeFileSync(join(dest,'package.json'),JSON.stringify(manifest,null,2)+'\n',{flag:'wx'})
  for (const [file,source] of modules) {
    mkdirSync(dirname(join(dest,file)),{recursive:true})
    copyFileSync(source,join(dest,file))
  }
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
