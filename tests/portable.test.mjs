import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { completeNotices } from '../packages/ui/src/notices.mjs'

const root = resolve(import.meta.dirname, '..')
const base = join(root, 'apps/atelier')
const require = createRequire(join(base, 'package.json'))
const { productName, version, description } = require('./package.json')
const out = join(root, 'release', version, 'Atelier')
const file = productName + '.exe'
const executablePath = join(out, file)
const read = path => readFileSync(join(out, path), 'utf8')
const sha = data => createHash('sha256').update(Buffer.from(data)).digest('hex')

test('Atelier EXE · every icon size, version resource and original filename belong to the app', () => {
  const { Data, NtExecutable, NtExecutableResource, Resource } = require('resedit')
  const exe = NtExecutable.from(readFileSync(executablePath))
  const { entries } = NtExecutableResource.from(exe)
  const groups = Resource.IconGroupEntry.fromEntries(entries)
  assert.equal(groups.length, 1)
  const expected = Data.IconFile.from(readFileSync(join(base, 'assets/brand/app.ico'))).icons
  const digest = icon => sha(icon.isRaw() ? icon.bin : icon.generate())
  assert.deepEqual(groups[0].getIconItemsFromEntries(entries).map(digest).sort(),
    expected.map(item => digest(item.data)).sort())
  const [info] = Resource.VersionInfo.fromEntries(entries)
  const strings = info.getStringValues(info.getAllLanguagesForStringValues()[0])
  assert.equal(strings.ProductName, productName)
  assert.equal(strings.FileDescription, description)
  assert.equal(strings.OriginalFilename, file)
  assert.equal(strings.FileVersion, version)
  assert.equal(strings.ProductVersion, version)
  assert(!existsSync(join(out,'electron.exe')))
})

test('Atelier notices · preserve original licenses and only fill missing reviewed texts', () => {
  const notices = read('THIRD-PARTY.md')
  assert.equal(notices, read('resources/app/dist/THIRD-PARTY.md'))
  assert.equal(completeNotices(notices), notices)
  for (const name of ['@astryxdesign/core','@astryxdesign/theme-neutral','@stylexjs/stylex']) {
    const part = notices.split('## ' + name + ' - ')[1]?.split('\n## ')[0]
    assert.match(part, /Copyright \(c\).*Meta Platforms/)
    assert.match(part, /Permission is hereby granted/)
  }
  assert.throws(() => completeNotices('## @stylexjs/stylex - 2.0.0 (MIT)\n\n'), /Review/)
  assert.equal(read('SEREIN-LICENSE.md'),readFileSync(join(root, 'LICENSE.md'),'utf8'))
  assert.equal(read('TRADEMARKS.md'),readFileSync(join(root, 'TRADEMARKS.md'),'utf8'))
  assert.match(read('LICENSE'), /Electron contributors/)
  assert.ok(existsSync(join(out,'LICENSES.chromium.html')))
})

test('Packaged Atelier · real launch with an isolated profile', {timeout: 55000}, async () => {
  const { _electron } = require('playwright')
  const profile = mkdtempSync(join(tmpdir(),'Serein-portable-'))
  const proc = await _electron.launch({executablePath, cwd: out, args: ['--user-data-dir='+profile], timeout: 30000})
  try {
    const page = await proc.firstWindow({timeout: 13000})
    await page.getByRole('heading', {level:1}).waitFor({timeout: 8000})
    const state = await proc.evaluate(({app}) =>
      [app.isPackaged, app.getName(), app.getVersion(), app.getPath('userData')])
    assert.deepEqual(state, [true, productName, version, profile])
  } finally {
    await proc.close()
  }
})
