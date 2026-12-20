import { join, resolve } from 'node:path'
import { readFileSync } from 'node:fs'
import { packageWindows } from '../templates/starter/tools/portable.mjs'

const root = resolve(import.meta.dirname, '..')
const base = join(root, 'apps/atelier')
const { version } = JSON.parse(readFileSync(join(root, 'package.json'),'utf8'))
const brand = ['app.png','app.ico','tray-ink.ico','tray-white.ico'].map(asset=>'assets/brand/'+asset)
packageWindows({
  base, out: join(root,'release',version,'Atelier'), name:'serein-atelier',
  executable:'Serein Atelier', framework:version, required:brand, extra:brand,
})
