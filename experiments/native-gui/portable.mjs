// Build an isolated Windows preview. Node and Cargo are build tools only.
import { execFileSync } from 'node:child_process'
import { copyFileSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import assert from 'node:assert/strict'

const lab = import.meta.dirname
const target = 'x86_64-pc-windows-msvc'
const palette = process.argv.includes('--palette')
const project = palette ? join(lab, 'palette') : lab
const app = palette ? 'serein-palette' : 'serein-native-lab'
const output = join(lab, 'target', palette ? 'preview-palette' : 'preview')
const cargo = (...args) => execFileSync('cargo', args, {
  cwd: project, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024, windowsHide: true,
})
const graph = JSON.parse(cargo('metadata', '--locked', '--format-version=1', '--filter-platform', target))
const selected = new Set(graph.resolve.nodes.map(node => node.id))
const local = graph.packages.filter(pkg => !pkg.source && selected.has(pkg.id))
assert.deepEqual(local.map(pkg => pkg.name).sort(), ['serein-native', app].sort())
const entry = local.find(pkg => pkg.id === graph.resolve.root)
assert.equal(entry.name, app)
if (palette) assert.deepEqual(entry.dependencies.map(dep => dep.name), ['serein-native'])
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
  const exe = app + '.exe'
  copyFileSync(join(lab, 'target', target, 'release', exe), join(output, exe))
  for (const file of ['LICENSE.md', 'TRADEMARKS.md']) copyFileSync(resolve(lab, '../..', file), join(output, file))
  copyFileSync(join(project, 'README.md'), join(output, 'README.md'))
  writeFileSync(join(output, 'THIRD-PARTY.txt'), notices)
}
