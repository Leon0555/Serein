import { fingerprint, vendor } from '../../skills/serein/scripts/native.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import { join, resolve } from 'node:path'
import { mkdtempSync, readFileSync, existsSync, cpSync, writeFileSync, appendFileSync, renameSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { spawnSync } from 'node:child_process'

const root = resolve(import.meta.dirname, '../..')
const scratch = mkdtempSync(join(tmpdir(), 'Serein-Native-'))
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

test('a portable Skill creates a relocatable native Cargo app, isolated from the gallery', () => {
  const dir = join(scratch, '溪流 Native')
  const version = cli(true, 'version', '--target', 'native').trim()
  cli(true, 'create', dir, '--target', 'native', '--id', 'brook', '--name', '溪流 "Rust"', '--theme', 'iris')
  const moved = join(scratch, '移交后的工程')
  renameSync(dir, moved)
  assert.deepEqual(JSON.parse(cli(true, 'inspect', moved)), { name: 'brook', target: 'native', version })
  assert.equal(version, kit.nativeVersion)
  assert.equal(json(moved, 'project.json').name, '溪流 "Rust"')
  assert.equal(json(moved, 'project.json').theme, 'iris')
  assert.equal(existsSync(join(moved, 'package.json')), false)
  assert.match(read(moved, 'Cargo.toml'), /\[workspace\]/)
  assert.ok(read(moved, 'Cargo.toml').includes('version = "='+version+'"'))
  assert.match(read(moved, 'Cargo.lock'), /name = "brook"/)
  assert.doesNotMatch(read(moved, 'Cargo.lock'), /serein-gallery|tauri|webview2/i)
  assert.ok(existsSync(join(moved, 'vendor', 'serein-native-'+version, 'src', 'lib.rs')))
  assert.ok(existsSync(join(moved, 'SEREIN-LICENSE.md')))
  for (const dotfile of ['.gitattributes', '.gitignore']) {
    assert.equal(read(moved, dotfile), read(join(root, 'templates/native'), dotfile))
  }
})

// Other packages (e.g. parking 2.2.1) can have the same version as Serein.
function setNativeLockVersion(dir, from, to) {
  const lock = read(dir,'Cargo.lock')
  const updated = lock.replace(/(^name = "serein-native"\r?\nversion = ")([^"]+)"/m, (_,prefix,version)=>{
    assert.equal(version,from)
    return prefix+to+'"'
  })
  assert.notEqual(updated,lock)
  writeFileSync(join(dir,'Cargo.lock'),updated)
}

// Model a compatible previous kit without claiming an earlier release.
function earlier(dir,old='1.99.0-rc.9') {
  cli(true, 'create', dir, '--target', 'native', '--id', 'brook')
  const pin = json(dir, 'serein.lock')
  renameSync(join(dir, vendor(pin.version)), join(dir, vendor(old)))
  setNativeLockVersion(dir,pin.version,old)
  for (const key of ['Cargo.toml',vendor(old)+'/Cargo.toml'])
    writeFileSync(join(dir,key), read(dir,key).replaceAll(pin.version,old))
  appendFileSync(join(dir,vendor(old),'src/lib.rs'), '\n// synthetic older library\n')
  writeFileSync(join(dir,'serein.lock'), JSON.stringify({...pin,version:old,sha256:fingerprint(dir,old)}, null, 2)+'\n')
  return old
}

test('upgrade and rollback switch only the library, preserving the app and later edits', () => {
  const dir = join(scratch, 'my project')
  const old = earlier(dir)
  assert.equal(JSON.parse(cli(true,'inspect',dir)).version, old)
  appendFileSync(join(dir,'src/main.rs'),'\n// customer code\n')
  appendFileSync(join(dir,'Cargo.toml'),'\n[package.metadata.customer]\nlevel = 42\n')
  const readPins=()=>['Cargo.toml','Cargo.lock','serein.lock'].map(key=>read(dir,key))
  const before = readPins()
  cli(true,'upgrade',dir)
  assert.equal(JSON.parse(cli(true,'inspect',dir)).version, kit.nativeVersion)
  assert.match(read(dir,'Cargo.toml'),/level = 42/)
  assert.match(read(dir,'src/main.rs'),/customer code/)
  appendFileSync(join(dir,'src/main.rs'),'\n// later changes\n')
  writeFileSync(join(dir,'project.json'),'{"name":"新名称","theme":"ocean"}')
  cli(true,'upgrade',dir)
  cli(true,'rollback',dir)
  assert.equal(JSON.parse(cli(true,'inspect',dir)).version, old)
  assert.deepEqual(readPins(),before)
  assert.match(read(dir,'src/main.rs'),/later changes/)
  assert.equal(json(dir,'project.json').theme,'ocean')
  cli(true,'upgrade',dir)
  assert.equal(JSON.parse(cli(true,'inspect',dir)).version,kit.nativeVersion)
})

test('reject modified or mismatched vendor files and unsupported flags without changing a project', () => {
  for (const flag of ['--tray','--no-settings','--no-commands']) {
    const dir = join(scratch,flag)
    assert.match(cli(false,'create',dir,'--target','native',flag), /Unsupported native/)
    assert.ok(!existsSync(dir))
  }
  const dir = join(scratch, 'edits')
  const old = earlier(dir)
  const manifest = read(dir,'Cargo.toml')
  const file = join(dir,vendor(old),'src','lib.rs')
  const source = readFileSync(file)
  appendFileSync(file, '// changed')
  for (const action of ['inspect','upgrade']) assert.match(cli(false,action,dir),/library changed/)
  assert.equal(read(dir,'Cargo.toml'),manifest)
  writeFileSync(file,source)
  cli(true,'upgrade',dir)
  appendFileSync(file,'// changed after upgrade')
  const newer = read(dir,'Cargo.toml')
  assert.match(cli(false,'rollback',dir),/library changed/)
  assert.equal(read(dir,'Cargo.toml'),newer)
  writeFileSync(file,source)
  cli(true,'rollback',dir)
  assert.match(cli(false,'rollback',dir), /No matching/)
  assert.equal(read(dir,'Cargo.toml'),manifest)
  setNativeLockVersion(dir,old,'9.9.9')
  assert.match(cli(false,'upgrade',dir),/Cargo.lock/)
  assert.equal(read(dir,'Cargo.toml'),manifest)
})

test('refuse a different Cargo dependency graph, even if the direct crate names still match', () => {
  const dir = join(scratch, 'incompatible')
  const old = earlier(dir)
  const toml = join(dir,vendor(old),'Cargo.toml')
  const content = readFileSync(toml,'utf8')
  writeFileSync(toml,content.replace(/eframe = \{ version = "=[^"]+"/,'eframe = { version = "=0.1.0"'))
  assert.notEqual(readFileSync(toml,'utf8'),content)
  const pin = json(dir,'serein.lock')
  writeFileSync(join(dir,'serein.lock'),JSON.stringify({...pin,sha256:fingerprint(dir,old)}))
  const before = ['Cargo.toml','Cargo.lock','serein.lock'].map(file=>read(dir,file))
  assert.match(cli(false,'upgrade',dir),/dependency graph/)
  assert.deepEqual(['Cargo.toml','Cargo.lock','serein.lock'].map(file=>read(dir,file)),before)
})

test('frame bindings do not excuse any other Windows feature change', () => {
  const dir = join(scratch, 'unexpected windows features')
  const old = earlier(dir,'2.6.0')
  const file = join(dir,vendor(old),'Cargo.toml')
  const original = readFileSync(file,'utf8')
  const prior = original.replace(/\r?\n    "Win32_Graphics_Gdi", "Win32_UI_Shell", "Win32_UI_Input_KeyboardAndMouse", /, ' ')
  assert.notEqual(original,prior)
  const pin = json(dir,'serein.lock')
  const setManifest = text => {
    writeFileSync(file,text)
    writeFileSync(join(dir,'serein.lock'),JSON.stringify({...pin,sha256:fingerprint(dir,old)}))
  }
  setManifest(prior)
  assert.equal(JSON.parse(cli(true,'upgrade',dir,'--dry-run','--json')).status,'ready')
  setManifest(prior.replace('Win32_Graphics_Dwm','Win32_Graphics_Gdi'))
  assert.match(cli(false,'upgrade',dir,'--dry-run'),/dependency graph/)
  assert.equal(json(dir,'serein.lock').version,old)
})

// Only the project pin is simulated here. No API from this fixture is linked.
test('a pinned project distinguishes shipped segments from the later setting row', () => {
  const dir = join(scratch,'pinned settings')
  earlier(dir,'2.5.0')
  const lookup = word => JSON.parse(cli(true,'components',word,'--project',dir,'--brief','--json'))
  assert.equal(lookup('分段控制器').api.status, 'available')
  const row = lookup('serein_native::ui::segment_row')
  assert.equal(row.api.status,'upgrade-required')
  assert.match(row.note,/2\.5\.1/)
  assert.match(row.note,/segments/)
  assert.equal(lookup('分段设置行').api.status,row.api.status)
  assert.equal(lookup('设置卡片').items[0].exampleStatus,'available')
  assert.equal(lookup('指标卡').items[0].componentStatus,'optional')
  assert.equal(JSON.parse(cli(true,'inspect',dir)).version,'2.5.0')
})

test('native preflight checks the same recovery point and edits as the actual switch, with no writes',()=>{
  const dir=join(scratch,'native check')
  const from=earlier(dir,'2.5.1')
  const check=cmd=>JSON.parse(cli(true,cmd,dir,'--dry-run','--json'))
  const plan=check('upgrade')
  assert.equal(plan.from,from)
  assert.equal(plan.to,kit.nativeVersion)
  assert.equal(plan.target,'native')
  assert.equal(plan.status,'ready')
  assert.ok(plan.changes.includes('Cargo.lock'))
  assert.ok(plan.changes.includes('serein.lock'))
  assert.deepEqual(plan.dependencies,['serein-native'])
  assert.equal(plan.restorePoint,'.serein/native-rollback.json')
  assert.equal(existsSync(join(dir,'.serein')),false)
  assert.equal(existsSync(join(dir,vendor(kit.nativeVersion))),false)
  const applied=JSON.parse(cli(true,'upgrade',dir,'--json'))
  assert.equal(applied.status,'applied')
  assert.deepEqual(applied.changes,plan.changes)
  assert.equal(check('upgrade').status,'unchanged')
  appendFileSync(join(dir,'src/main.rs'),'\n// after the upgrade')
  const revert=check('rollback')
  assert.equal(revert.to,from)
  assert.equal(revert.from,kit.nativeVersion)
  assert.equal(json(dir,'serein.lock').version,kit.nativeVersion)
  cli(true,'rollback',dir)
  assert.equal(json(dir,'serein.lock').version,from)
  assert.match(read(dir,'src/main.rs'),/after the upgrade/)
  assert.match(cli(false,'rollback',dir,'--dry-run'), /No matching/)
})
