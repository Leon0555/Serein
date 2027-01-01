// This entry deliberately has no native host dependency.
import type { Notice } from '@serein/ui'

export function usePlatform(_notify: Notice, _tinted=false) {
  return { desktop: false, tray: null }
}
