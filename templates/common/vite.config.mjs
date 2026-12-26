import { existsSync, readFileSync } from 'node:fs'
import { defineConfig } from 'vite'
import { sereinNotices } from '@serein/ui/notices'

export default defineConfig({
  base: './',
  esbuild: { jsx: 'automatic' },
  resolve: { dedupe: ['react', 'react-dom'] },
  plugins: [sereinNotices(), {
    name: 'serein:license',
    apply: 'build',
    generateBundle() {
      // Older independent apps can predate the bundled license file.
      const file = new URL('./SEREIN-LICENSE.md', import.meta.url)
      if (existsSync(file)) this.emitFile({ type: 'asset', fileName: 'SEREIN-LICENSE.md', source: readFileSync(file) })
    },
  }, {
    name: 'local-dev-websocket',
    apply: 'serve',
    transformIndexHtml: html => html.replace("connect-src 'none'", "connect-src 'self' ws://127.0.0.1:*"),
  }],
  build: {
    license: { fileName: 'THIRD-PARTY.md' },
    target: 'chrome140',
    assetsInlineLimit: 0,
    rollupOptions: {
      onwarn(warning, report) {
        // Astryx and Motion mark React client components. This renderer is entirely client-side.
        if (warning.code === 'MODULE_LEVEL_DIRECTIVE' && warning.message.includes('use client')) return
        report(warning)
      },
      output: {
        manualChunks(id) {
          if (!id.includes('/node_modules/')) return
          // Ignore drive, project and pnpm store directory names when assigning chunks.
          id = '/' + id.split('/node_modules/').at(-1)
          if (id.includes('/@astryxdesign/')) {
            if (id.includes('/Table/')) return 'astryx-table'
            if (/\/(theme|i18n|locales|gestures|motion|keyboard|utils|icons)\//.test(id)) return 'astryx-base'
          }
          if (id.includes('/react-dom/') || id.includes('/react/') || id.includes('/scheduler/')) return 'react'
          if (id.includes('/motion-') || id.includes('/framer-motion/')) return 'motion'
        },
      },
    },
  },
})
