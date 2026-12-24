import { defineConfig } from 'vite'
import { sereinNotices } from '@serein/ui/notices'

export default defineConfig({
  base: './',
  plugins: [sereinNotices()],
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
          // Keep the shared theme runtime separate. Vite can then load Table,
          // touch sheets and other feature-specific widgets only on demand.
          if (id.includes('/@astryxdesign/')) {
            if (id.includes('/Table/')) return
            // Let Vite keep helpers used only by library examples in their lazy chunk.
            if (/\/(utils|i18n|keyboard|motion)\/[^/]*(date|time|calendar|tree|animatedLayout|file|pagination)/i.test(id)) return
            if (/\/(theme|i18n|locales|gestures|motion|keyboard|utils|icons)\//.test(id)) return 'astryx-base'
          }
          if (id.includes('/react-dom/') || id.includes('/react/') || id.includes('/scheduler/')) return 'react'
          if (id.includes('/motion-') || id.includes('/framer-motion/')) return 'motion'
        },
      },
    },
  },
})
