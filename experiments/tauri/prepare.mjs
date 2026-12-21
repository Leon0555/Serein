// Feed the same production React bundle into both hosts. Keep the original dist intact.
import { createHash } from 'node:crypto'
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'

const lab = path.dirname(fileURLToPath(import.meta.url))
const atelier = path.resolve(lab, '../../apps/atelier')
const web = path.join(lab, 'web')
const input = path.join(atelier, 'dist')
const sha = file => createHash('sha256').update(readFileSync(file)).digest('hex')
const index = readFileSync(path.join(input, 'index.html'), 'utf8')
assert.equal(index.split('<script type="module"').length, 2)
assert.ok(index.includes("connect-src 'none'"))
assert.ok(index.includes("script-src 'self'"))
// web is solely generated below this lab.
rmSync(web, { force: true, recursive: true })
cpSync(input, web, { recursive: true })
cpSync(path.join(lab, 'host'), web, { recursive: true })
const html = index.replace("connect-src 'none'", "connect-src ipc: http://ipc.localhost")
  .replace('<script type="module"', '<link rel="stylesheet" href="./frame.css" />\n    <script src="./desktop.js"></script>\n    <script type="module"')
writeFileSync(path.join(web, 'index.html'), html)
const icons = path.join(lab, 'src-tauri/icons')
mkdirSync(icons, { recursive: true })
for (const icon of ['app.ico', 'app.png']) cpSync(path.join(atelier, 'assets/brand', icon), path.join(icons, icon))
const hashes = {}
for (const file of readdirSync(input, { recursive: true, withFileTypes: true })) {
  if (!file.isFile()) continue
  const source = path.join(file.parentPath, file.name)
  const rel = path.relative(input, source).replaceAll('\\', '/')
  hashes[rel] = sha(source)
  if (rel !== 'index.html') assert.equal(sha(path.join(web,rel)), hashes[rel])
}
writeFileSync(path.join(lab, 'inputs.json'), JSON.stringify(hashes, null, 2) + '\n')
console.log('Unmodified input files:', Object.keys(hashes).length, 'HTML:', hashes['index.html'])
