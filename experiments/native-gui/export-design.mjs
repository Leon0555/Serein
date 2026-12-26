// Reuse Atelier's public exporter. The native app does not ship Node or TypeScript.
import { createRequire } from 'node:module'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { execFileSync } from 'node:child_process'
import assert from 'node:assert/strict'

const root = resolve(import.meta.dirname, '../..')
const require = createRequire(join(root, 'tests/browser/package.json'))
const out = join(root, '.cache/native-design')
const target = join(import.meta.dirname, 'serein-native/src/generated')
execFileSync(process.execPath, [require.resolve('typescript/bin/tsc'), '--outDir', out,
  '--strict', '--target', 'ES2023', '--module', 'commonjs', '--skipLibCheck',
  'packages/tokens/src/index.ts'], { cwd: root, windowsHide: true, stdio: 'inherit' })
const { defaults, exportDesign } = require(join(out, 'index.js'))
const check = process.argv.includes('--check')
if (!check) mkdirSync(target, { recursive:true })
for (const [theme, density] of [['sunset','standard'], ['ocean','compact']]) {
  const file = join(target, theme + '.rs')
  const source = exportDesign({ ...defaults, theme, density }, 'rs')
  if (check) assert.equal(readFileSync(file, 'utf8').replaceAll('\r\n','\n'), source, 'Regenerate ' + theme + '.rs')
  else writeFileSync(file, source)
  console.log(theme, density, check ? 'verified' : 'exported')
}
