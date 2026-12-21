// Vite only sees the contents of the installed npm archives. The pinned releases
// below identify their license but omit its text. Keep the upstream text offline.
// https://github.com/meta/astryx/blob/main/LICENSE
// https://github.com/facebook/stylex/blob/main/LICENSE
import { readFileSync } from 'node:fs'

const reviewed = new Map([
  ['@astryxdesign/core - 0.7.25 (MIT)', 'astryx'],
  ['@astryxdesign/theme-neutral - 0.7.25 (MIT)', 'astryx'],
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
  return {
    name: 'serein:third-party-notices',
    apply: 'build',
    generateBundle: {
      order: 'post',
      handler(_, bundle) {
        const asset = bundle['THIRD-PARTY.md']
        if (asset?.type !== 'asset') this.error('Enable Vite build.license with fileName THIRD-PARTY.md')
        asset.source = completeNotices(Buffer.from(asset.source).toString('utf8'))
      },
    },
  }
}
