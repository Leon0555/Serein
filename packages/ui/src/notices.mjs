// Vite only sees the contents of the installed npm archives. The pinned releases
// below identify their license but omit its text. Keep the upstream text offline.
// https://github.com/meta/astryx/blob/main/LICENSE
// https://github.com/facebook/stylex/blob/main/LICENSE
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'

const reviewed = new Map([
  ['@astryxdesign/core - 0.7.36 (MIT)', 'astryx'],
  ['@astryxdesign/theme-neutral - 0.7.36 (MIT)', 'astryx'],
  ['@stylexjs/stylex - 0.19.2 (MIT)', 'stylex'],
])

export function completeNotices(source) {
  const sections = source.replaceAll('\r\n', '\n').split(/^## /m)
  const start = sections.shift()
  return start + sections.map(section => {
    const heading = section.split('\n', 1)[0]
    if (!/^@(astryxdesign|stylexjs)\//.test(heading) || section.slice(heading.length).trim())
      return '## ' + section
    const id = reviewed.get(heading)
    if (!id) throw Error('Review the missing third-party license for ' + heading)
    const text = readFileSync(new URL('./' + id + '-LICENSE.md', import.meta.url), 'utf8')
    return '## ' + heading + '\n\n' + text.trim() + '\n\n'
  }).join('')
}

export function sereinNotices() {
  let root
  return {
    name: 'serein:third-party-notices',
    apply: 'build',
    configResolved(config) { root=config.root },
    generateBundle: {
      order: 'post',
      handler(_, bundle) {
        const asset = bundle['THIRD-PARTY.md']
        if (asset?.type !== 'asset') this.error('Enable Vite build.license with fileName THIRD-PARTY.md')
        asset.source = completeNotices(Buffer.from(asset.source).toString('utf8'))
        // Vite extracts ECharts' LICENSE, but its NOTICE and D3 attribution live in separate files.
        if (/^## echarts - /m.test(asset.source) && bundleHasCharts(bundle)) {
          const app=createRequire(join(root,'package.json'))
          const charts=createRequire(app.resolve('@serein/charts'))
          const dir=dirname(charts.resolve('echarts/package.json'))
          for(const file of ['NOTICE','licenses/LICENSE-d3']) {
            const body=readFileSync(join(dir,file),'utf8')
            asset.source+='\n## Apache ECharts · '+file+'\n\n'+body.trim()+'\n'
          }
        }
      },
    },
  }
}

function bundleHasCharts(bundle) {
  return Object.values(bundle).some(asset=>asset.type==='chunk' &&
    Object.keys(asset.modules).some(id=>id.replaceAll('\\','/').includes('/charts/src/')))
}
