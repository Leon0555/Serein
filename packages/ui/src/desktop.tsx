import { useLayoutEffect, useState } from 'react'
import { Row, Segments, Switch, useSerein, type Notice } from './index'

type CloseAction = 'quit' | 'tray' | 'ask'
type WindowMetrics = { shaped: boolean }
type Desktop = {
  edge: 'native' | '16' | '18' | '20'
  style: (dark: boolean, edge: Desktop['edge'], language: string, tinted?:boolean) => Promise<WindowMetrics>
  listen: (fn: (info: WindowMetrics) => void) => () => void
  tray?: 'shown' | 'hidden'
  closeAction?: CloseAction
  setTray?: (enabled: boolean) => Promise<boolean>
  setCloseAction?: (choice: CloseAction) => Promise<CloseAction>
}

// Only the preferences UI is shared. Each desktop host owns its native lifecycle.
export function useDesktop(host: Desktop, notify: Notice, tinted=false) {
  const { dark, locale, t } = useSerein()
  const [enabled, setEnabled] = useState(host.tray === 'shown')
  const [choice, setChoice] = useState<CloseAction>(host.closeAction ?? 'quit')
  const [busy, setBusy] = useState(false)
  useLayoutEffect(() => {
    let active = true
    function shape(info: WindowMetrics) {
      if (!active) return
      const doc = document.documentElement
      const custom = info.shaped && host.edge !== 'native'
      doc.dataset.outline = custom ? 'custom' : 'system'
      doc.style.setProperty('--window-radius', custom ? host.edge + 'px' : '0px')
    }
    const off = host.listen(shape)
    host.style(dark, host.edge, locale,tinted).then(shape).catch(() => {
      if (active) notify(t('窗口样式应用失败','Window style could not be applied'))
    })
    return () => { active = false; off() }
  }, [host, dark, locale, t, notify,tinted])

  async function change(value: boolean | CloseAction) {
    if (busy || !host.setTray || !host.setCloseAction) return
    setBusy(true)
    try {
      if (typeof value === 'boolean') {
        const result = await host.setTray(value)
        setEnabled(result)
        if (!result) setChoice('quit')
        if (value !== result) throw Error('Tray unavailable')
      } else setChoice(await host.setCloseAction(value))
    } catch { notify(t('窗口偏好未更改，请重试','Could not update window preferences. Try again.')) }
    finally { setBusy(false) }
  }
  const trayLabel = t('显示托盘图标','Show tray icon')
  const close = t('关闭窗口时','When closing')
  const tray = host.setTray && host.setCloseAction ? <>
    <Row label={trayLabel}><Switch label={trayLabel} isLabelHidden isDisabled={busy}
      value={enabled} onChange={value => void change(value)} /></Row>
    {enabled && <Row label={close}><Segments<CloseAction> label={close} value={choice}
      values={{ quit:t('退出','Quit'), tray:t('收至托盘','Tray'), ask:t('询问','Ask') }}
      onChange={value => void change(value)} /></Row>}
  </> : null
  return { desktop: true, tray }
}
