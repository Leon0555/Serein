import test from 'node:test'
import assert from 'node:assert/strict'
import { join, resolve } from 'node:path'
import { mkdtempSync, readFileSync, existsSync, cpSync, writeFileSync, appendFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { spawnSync } from 'node:child_process'

const root = resolve(import.meta.dirname, '../..')
const scratch = mkdtempSync(join(tmpdir(), 'Serein-Rust-'))
const read = (dir, file) => readFileSync(join(dir, file), 'utf8')
const json = (dir, file) => JSON.parse(read(dir, file))
const kit = json(root, '.cache/serein-kit.json')
const skill = join(scratch, 'portable skill')
cpSync(join(root, kit.folder), skill, { recursive: true })
function cli(ok, ...args) {
  const result = spawnSync(process.execPath, [join(skill, 'scripts/serein.mjs'), ...args],
    { cwd: scratch, windowsHide: true, encoding: 'utf8', timeout: 25000 })
  if (result.error) throw result.error
  assert.equal(result.status, ok ? 0 : 1, result.stderr || result.stdout)
  return ok ? result.stdout : result.stderr
}

test('an independent Skill creates and recognises an opt-in Tauri desktop app', () => {
  const dir = join(scratch, '晨光 Rust')
  cli(true, 'create', dir, '--target', 'tauri', '--id', 'aurora-test', '--name', '晨光 & 雨',
    '--theme', 'iris', '--tray')
  assert.deepEqual(JSON.parse(cli(true, 'inspect', dir)), { name: 'aurora-test', target: 'tauri', version: kit.version })
  const app = json(dir, 'project.json')
  assert.equal(app.layout, 'sidebar')
  assert.equal(app.theme, 'iris')
  assert.equal(app.features.tray, true)
  const conf = json(dir, 'src-tauri/tauri.conf.json')
  assert.equal(conf.productName, '晨光 & 雨')
  assert.equal(conf.identifier, 'local.serein.aurora-test')
  assert.ok(existsSync(join(dir, 'src-tauri/src/main.rs')))
  const pkg = json(dir, 'package.json')
  assert.ok(pkg.dependencies['@serein/tauri'].startsWith('file:vendor/'))
  assert.ok(!pkg.dependencies['@serein/electron'] && !pkg.devDependencies.electron)
  assert.ok(!existsSync(join(dir, 'electron')))
  assert.match(read(dir, 'index.html'), /<title>晨光 &amp; 雨<\/title>/)
})

test('an upgrade preserves the selected host and app code, even on a mismatched manifest', () => {
  for (const target of ['tauri', 'desktop']) {
    const dir = join(scratch, target + '-round-trip')
    cli(true, 'create', dir, ...(target === 'tauri' ? ['--target', target] : []))
    const entry = target === 'tauri' ? 'src-tauri/src/main.rs' : 'electron/main.cjs'
    appendFileSync(join(dir, entry), '\n// Product-specific implementation\n')
    const expected = read(dir, entry)
    assert.match(cli(true, 'upgrade', dir), /Already using/)
    assert.match(cli(false, 'upgrade', dir, '--target', 'react'), /Creation flags/)
    const file = join(dir, 'package.json')
    const pkg = json(dir, 'package.json')
    assert.equal(pkg.serein.target, target)
    pkg.serein.target = 'react'
    writeFileSync(file, JSON.stringify(pkg))
    assert.match(cli(false, 'inspect', dir), /host/i)
    assert.match(cli(false, 'upgrade', dir), /host/i)
    assert.equal(read(dir, entry), expected)
    assert.equal(read(dir, 'package.json'), JSON.stringify(pkg))
  }
})

test('Tauri ships a pinned native app without enabling the tray or network plugins by default', () => {
  const dir = join(scratch, 'compact')
  cli(true, 'create', dir, '--target', 'tauri', '--layout', 'compact', '--no-settings')
  assert.equal(json(dir, 'project.json').features.tray, false)
  const { windows, security } = json(dir, 'src-tauri/tauri.conf.json').app
  assert.equal(windows[0].width, 720)
  assert.equal(windows[0].height, 520)
  assert.deepEqual(security.capabilities, [])
  assert.match(read(dir, 'index.html'), /connect-src ipc: http:\/\/ipc\.localhost;/)
  assert.ok(existsSync(join(dir, 'src-tauri/Cargo.lock')), 'A new app must include a reviewed Cargo.lock')
  assert.ok(existsSync(join(dir, 'tools/tauri.mjs')))
  assert.ok(!existsSync(join(dir, 'src-tauri/target')))
  assert.match(cli(false, 'create', join(scratch, 'invalid-tray'), '--target', 'tauri', '--no-settings', '--tray'), /settings/)
})
