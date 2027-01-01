import type { Notice } from '@serein/ui'
import { useDesktop } from '@serein/ui/desktop'
import { createDesktop, invoke } from '@serein/tauri'
import '@serein/tauri/caption.css'
import project from '../project.json'

// This command is owned by the application. It returns the stable native app identity.
const app = await invoke<{ id: string; version: string }>('app_info')
const host = await createDesktop({ id: app.id, tray: project.features.tray, locale: project.locale })

export function usePlatform(notify: Notice, _tinted=false) {
  return useDesktop(host, notify)
}
