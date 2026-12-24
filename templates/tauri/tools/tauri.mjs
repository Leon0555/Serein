import { execFileSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import pngToIco from 'png-to-ico'

const root = resolve(import.meta.dirname, '..')
const src = join(root, 'src-tauri')
const target = 'x86_64-pc-windows-msvc'
const exe = join(src, 'target', target, 'release', 'serein-app.exe')
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
const cargo = (args, output = false) => {
  try {
    return execFileSync('cargo', args, {
      cwd: src, windowsHide: true, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024,
      stdio: output ? ['ignore', 'pipe', 'inherit'] : 'inherit',
    })
  } catch (error) {
    if (error.code === 'ENOENT') throw Error('Install Rust with the x64 MSVC toolchain and C++ Build Tools. See README.md.')
    throw error
  }
}

// Include the selected Rust dependency graph and the notices supplied by each crate.
// Do not emit Cargo IDs, paths, registry credentials or local author identities.
function rustNotices() {
  const graph = JSON.parse(cargo(['metadata', '--locked', '--format-version=1', '--filter-platform', target], true))
  const selected = new Set(graph.resolve.nodes.map(node => node.id))
  const crates = graph.packages.filter(p => p.source && selected.has(p.id)).sort((a,b) =>
    (a.name + '@' + a.version).localeCompare(b.name + '@' + b.version, 'en'))
  const blocks = ['Rust dependencies · ' + target, 'Includes build dependencies and upstream notices.']
  for (const crate of crates) {
    const folder = dirname(crate.manifest_path)
    const notices = readdirSync(folder, { withFileTypes: true })
      .filter(entry => entry.isFile() && /^(LICEN[CS]E|NOTICE|COPYING|COPYRIGHT)([._-]|$)/i.test(entry.name))
      .map(entry => entry.name).sort()
    if (crate.license_file && !notices.includes(crate.license_file) && !/[\\/]/.test(crate.license_file)) {
      notices.push(crate.license_file)
    }
    const link = 'https://crates.io/crates/' + crate.name + '/' + crate.version
    const license = crate.license || 'See upstream notices'
    blocks.push('## ' + crate.name + ' ' + crate.version + ' (' + license + ')', link)
    for (const name of notices) {
      const file = readFileSync(join(folder, name), 'utf8')
      if (file.includes('\0')) throw Error('Review non-text notices for ' + crate.name)
      blocks.push(name + '\n' + file.trim())
    }
    if (!notices.length && !crate.license) throw Error('Review the license for ' + crate.name)
  }
  return blocks.join('\n\n') + '\n'
}

const action = process.argv[2]
if (process.platform !== 'win32' || process.arch !== 'x64') throw Error('Requires Windows x64 and x64 Node.js.')
if (action === 'build') {
  mkdirSync(join(src, 'icons'), { recursive: true })
  writeFileSync(join(src, 'icons/app.ico'), await pngToIco(join(root, 'dist/app.png')))
  cargo(['build', '--release', '--locked', '--target', target, '--target-dir', 'target'])
  console.log('Built', exe)
} else if (action === 'start') {
  if (!existsSync(exe)) throw Error('Run pnpm build first.')
  execFileSync(exe, [], { cwd: dirname(exe), stdio: 'inherit' })
} else if (action === 'portable') {
  if (!/^[a-z][a-z0-9-]{0,47}$/.test(pkg.name) || !/^\d+\.\d+\.\d+([-+][a-z0-9.-]+)?$/i.test(pkg.version)) {
    throw Error('Check package.json name and version.')
  }
  const folder = join(root, 'release', pkg.name + '-' + pkg.version + '-win-x64')
  if (existsSync(folder)) throw Error('Keep your previous build safe. Move the output folder or change the product version.')
  const notices = rustNotices()
  mkdirSync(dirname(folder), { recursive: true })
  mkdirSync(folder)
  for (const name of ['SEREIN-LICENSE.md', 'THIRD-PARTY.md']) copyFileSync(join(root, 'dist', name), join(folder, name))
  writeFileSync(join(folder, 'RUST-NOTICES.txt'), notices)
  copyFileSync(exe, join(folder, pkg.name + '.exe'))
  console.log('Portable app', folder)
} else throw Error('Expected build, start or portable.')
