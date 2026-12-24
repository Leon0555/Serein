import { join, resolve } from 'node:path'
import { readFileSync, copyFileSync } from 'node:fs'
import { packageWindows } from '../templates/starter/tools/portable.mjs'

const root = resolve(import.meta.dirname, '..')
const base = join(root, 'apps/atelier')
const { version } = JSON.parse(readFileSync(join(root, 'package.json'),'utf8'))
const brand = ['app.png','app.ico','tray-ink.ico','tray-white.ico'].map(asset=>'assets/brand/'+asset)
const out = join(root, 'release', version, 'Atelier')
await packageWindows({
  base, out, name:'serein-atelier',
  executable:'Serein Atelier', icon:'assets/brand/app.ico', framework:version, required:brand, extra:brand,
})
copyFileSync(join(root, 'LICENSE.md'), join(out, 'SEREIN-LICENSE.md'))
copyFileSync(join(root, 'TRADEMARKS.md'), join(out, 'TRADEMARKS.md'))
