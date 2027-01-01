import type { Notice } from '@serein/ui'
import { useDesktop } from '@serein/ui/desktop'
import type { DesktopHost } from '@serein/electron/bridge'

declare global { interface Window { serein: DesktopHost } }

export function usePlatform(notify: Notice, tinted=false) {
  return useDesktop(window.serein, notify,tinted)
}
