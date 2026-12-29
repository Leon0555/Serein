// Build an portable Windows application. Node and Cargo are build tools only.
import { execFileSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'

const workspace = import.meta.dirname
const target = process.env.CARGO_BUILD_TARGET ||
  execFileSync('rustc', ['-vV'], {encoding: 'utf8', windowsHide: true}).match(/^host: (\S+)/m)?.[1]
assert(['x86_64-pc-windows-msvc', 'x86_64-pc-windows-gnu'].includes(target))
const project = join(workspace, 'gallery')
const app = 'serein-gallery'
const output = join(workspace, 'target', 'portable', 'Native')
const cargo = (...args) => execFileSync('cargo', args, {
  cwd: project, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024, windowsHide: true,
})
const graph = JSON.parse(cargo('metadata', '--locked', '--format-version=1', '--filter-platform', target))
const selected = new Set(graph.resolve.nodes.map(node => node.id))
const local = graph.packages.filter(pkg => !pkg.source && selected.has(pkg.id))
assert.deepEqual(local.map(pkg => pkg.name).sort(), ['serein-native', 'serein-charts', app].sort())
const entry = local.find(pkg => pkg.id === graph.resolve.root)
assert.equal(entry.name, app)
// Native can ship independently of Atelier and the JavaScript packages.
const library = local.find(pkg => pkg.name === 'serein-native')
assert.equal(entry.version, library.version, 'Native gallery and component library versions must match')
assert(entry.dependencies.some(dep => dep.name === library.name))
const crates = graph.packages.filter(pkg => pkg.source && selected.has(pkg.id))
  .sort((a,b) => a.id.localeCompare(b.id,'en'))
const names = crates.map(pkg => pkg.name)
for (const required of ['eframe', 'egui', 'accesskit_windows', 'epaint_default_fonts']) assert(names.includes(required))
for (const name of names) assert(!/^(tauri|wry|webview2|iced)(-|_|$)/.test(name), name)
const blocks = ['Rust dependency notices · ' + target, 'Includes build dependencies of the default application.']
for (const pkg of crates) {
  const dir = dirname(pkg.manifest_path)
  const files = readdirSync(dir, { withFileTypes: true }).filter(entry =>
    entry.isFile() && /^(LICEN[CS]E|NOTICE|COPYING|COPYRIGHT)([._-]|$)/i.test(entry.name)).map(entry => entry.name).sort()
  if (pkg.name === 'epaint_default_fonts') {
    const fonts = readdirSync(join(dir, 'fonts')).filter(name => name.endsWith('.txt')).sort()
    for (const name of ['OFL.txt', 'UFL.txt', 'Hack-Regular.txt', 'emoji-icon-font-mit-license.txt']) assert(fonts.includes(name))
    files.push(...fonts.map(name => 'fonts/' + name))
  }
  blocks.push('## ' + pkg.name + ' ' + pkg.version + ' (' + pkg.license + ')',
    'https://crates.io/crates/' + pkg.name + '/' + pkg.version)
  if (files.length === 0) {
    if (pkg.name === 'clipboard-win' && pkg.license === 'BSL-1.0') {
      assert(crates.some(p => p.name === 'error-code' && p.license === 'BSL-1.0'))
      blocks.push('Boost Software License 1.0 (reproduced under error-code below).')
    } else {
      assert(pkg.license?.includes('Apache-2.0'), 'Review notices for ' + pkg.name)
      blocks.push('Apache License 2.0 (see LICENSE.md).')
    }
  }
  for (const file of files) {
    const text = readFileSync(join(dir, file), 'utf8')
    assert(!text.includes('\0') && !text.includes('\ufffd'), 'Review encoding of ' + pkg.name + '/' + file)
    blocks.push(file + '\n' + text.trim())
  }
}
const notices = blocks.join('\n\n') + '\n'
assert(notices.includes('Boost Software License - Version 1.0'))
console.log(crates.length + ' dependencies · embedded font licenses included')
if (!process.argv.includes('--check')) {
  mkdirSync(output, { recursive: true })
  const folder = process.env.CARGO_BUILD_TARGET || ''
  const binary = join(workspace, 'target', folder, 'release', app+'.exe')
  const atelier = resolve(workspace, '../apps/atelier')
  const require = createRequire(join(atelier,'package.json'))
  const { NtExecutable, NtExecutableResource, Data, Resource } = require('resedit')
  const exe = NtExecutable.from(readFileSync(binary))
  const res = NtExecutableResource.from(exe)
  const pictures = Data.IconFile.from(readFileSync(join(atelier, 'assets/brand/app.ico'))).icons.map(icon => icon.data)
  assert(pictures.length > 0)
  const lang = 2052
  Resource.IconGroupEntry.replaceIconsForResource(res.entries,1,lang,pictures)
  const name = 'Serein Native.exe'
  const tuple = entry.version.split('-')[0].split('.').map(Number)
  const info = Resource.VersionInfo.create(lang,{fileType:1,fileOS:0x40004},[])
  info.setFileVersion(...tuple,0,lang)
  info.setProductVersion(...tuple,0,lang)
  info.setStringValues({lang,codepage:1200},{
    FileDescription:'Serein Native · 组件预览', OriginalFilename:name, ProductName:'Serein Native',
    FileVersion:entry.version,ProductVersion:entry.version
  })
  info.outputToResourceEntries(res.entries)
  res.outputResource(exe)
  const built = Buffer.from(exe.generate())
  const check = NtExecutableResource.from(NtExecutable.from(built)).entries
  assert.equal(Resource.IconGroupEntry.fromEntries(check).length,1)
  assert.equal(Resource.VersionInfo.fromEntries(check)[0].getStringValues({lang,codepage:1200}).ProductVersion,entry.version)
  writeFileSync(join(output,name),built)
  for (const file of ['LICENSE.md','TRADEMARKS.md']) copyFileSync(resolve(workspace,'..',file), join(output,file))
  // Include demos built by the independent Cargo check.
  for (const demo of ['Records.exe', 'Basics.exe']) {
    const file = join(workspace, '../.cache/cargo-apps', demo)
    if (existsSync(file)) copyFileSync(file, join(output, demo))
  }
  const guide = readFileSync(join(project, 'README.md'), 'utf8')
  writeFileSync(join(output, 'README.md'), guide.replace('**Windows 11 x64**', '**Windows 11 x64**　／　'+entry.version))
  writeFileSync(join(output, 'THIRD-PARTY.txt'), notices)
}
