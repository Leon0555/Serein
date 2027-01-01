// Local application only. The generated Tauri configuration grants no guest plugins.
export type WindowMetrics = {
  width: number
  height: number
  scale: number
  shaped: boolean
  shadow: boolean
  snapped: boolean
  maximized: boolean
}
type CloseAction = 'quit' | 'tray' | 'ask'
type Outline = 'native' | '16' | '18' | '20'
type Tray = { enabled: boolean; action: CloseAction }
type Core = { invoke<T>(command: string, args?: Record<string, unknown>): Promise<T> }

export function invoke<T>(command: string, args?: Record<string, unknown>): Promise<T> {
  const host = (window as Window & { __TAURI__?: { core: Core } }).__TAURI__
  if (!host) return Promise.reject(Error('Launch this app with pnpm start inside Tauri.'))
  return host.core.invoke<T>(command, args)
}

function readTray(key: string): Tray {
  try {
    const saved = JSON.parse(localStorage.getItem(key) || 'null')
    if (saved?.enabled === true && ['tray', 'quit', 'ask'].includes(saved.action)) {
      return { enabled: true, action: saved.action }
    }
  } catch { /* Invalid preferences must never strand the app in the tray. */ }
  return { enabled: false, action: 'quit' }
}

export async function createDesktop(options: { id: string; tray: boolean; locale: string; edge?: Outline }) {
  const boundsKey = options.id + '.size.v1'
  let saved: { width?: number; height?: number } = {}
  try {
    const size = JSON.parse(localStorage.getItem(boundsKey) || 'null')
    if (size && [size.width, size.height].every(n => Number.isInteger(n) && n > 0 && n < 65536)) {
      saved = { width:size.width, height:size.height }
    }
  } catch { /* A bad size never prevents opening the window. */ }
  // The native startup guard also runs if the page itself never starts.
  let timer: number | undefined
  try {
    await Promise.race([
      invoke('initial_size', { width:saved.width ?? null, height:saved.height ?? null }),
      new Promise<void>(resolve => { timer = window.setTimeout(resolve, 900) }),
    ])
  } catch { /* Keep the preset if a display disappeared during startup. */ }
  finally { window.clearTimeout(timer) }
  const key = options.id + '.window.v1'
  let language = options.locale
  let prefs: Tray = { enabled: false, action: 'quit' }
  const apply = (value: Tray) => invoke<Tray>('tray_preferences', { ...value, language })
  if (options.tray) prefs = await apply(readTray(key)).catch(() => prefs)
  async function save(next: Tray) {
    const actual = await apply(next)
    try {
      localStorage.setItem(key, JSON.stringify(actual))
    } catch (error) {
      await apply(prefs)
      throw error
    }
    prefs = actual
    return prefs
  }

  const listeners = new Set<(metrics: WindowMetrics) => void>()
  let dark = false
  let edge: Outline = options.edge ?? '18'
  let saveSize: number | undefined
  let serial = 0
  let ready = false
  let revealing = false
  let fallback: number | undefined
  let resume: number | undefined
  const caption = (action: string) => invoke<void>('caption', { action })
  const bar = document.createElement('div')
  bar.id = 'sr-native-caption'
  const buttons = ['minimize', 'maximize', 'close'].map(action => {
    const button = document.createElement('button')
    button.type = 'button'
    button.dataset.action = action
    button.addEventListener('click', () => void caption(action))
    bar.append(button)
    return button
  })
  function update(maximized: boolean) {
    const labels = language === 'zh-CN' ? ['最小化', maximized ? '还原' : '最大化', '关闭']
      : ['Minimize', maximized ? 'Restore' : 'Maximize', 'Close']
    const glyphs = ['\uE921', maximized ? '\uE923' : '\uE922', '\uE8BB']
    buttons.forEach((button, index) => {
      button.textContent = glyphs[index]
      button.setAttribute('aria-label', labels[index])
      button.title = labels[index]
    })
  }
  update(false)
  document.body.append(bar)
  async function sync(reveal = false) {
    const sequence = ++serial
    const metrics = await invoke<WindowMetrics>('frame', { edge, dark, reveal })
    if (sequence === serial) {
      document.documentElement.dataset.caption = dark ? 'dark' : 'light'
      update(metrics.maximized)
      for (const fn of listeners) fn(metrics)
      const { width, height, maximized, snapped, shaped } = metrics
      if (ready && !document.hidden && !maximized && !snapped && width > 0 && height > 0 &&
        (shaped || edge === 'native') && (width !== saved.width || height !== saved.height)) {
        window.clearTimeout(saveSize)
        saveSize = window.setTimeout(() => {
          saved = { width, height }
          try { localStorage.setItem(boundsKey, JSON.stringify(saved)) } catch { /* Session only. */ }
        }, 180)
      }
    }
    return metrics
  }
  // Keep the normal two-frame paint, but don't make visibility depend on a
  // successful frame call or on animation callbacks in a hidden WebView.
  async function reveal() {
    if (ready || revealing) return
    revealing = true
    window.clearTimeout(fallback)
    fallback = undefined
    try {
      // "ready" only calls window.show(). It is safe to repeat, unlike a toggle.
      await caption('ready').catch(() => caption('ready'))
      ready = true
      await sync(true)
    } catch (error) {
      console.warn('Serein window initialization failed', error)
    } finally { revealing = false }
  }
  function refresh() {
    window.clearTimeout(resume)
    if (!ready || document.hidden || !innerWidth || !innerHeight) return
    void sync().catch(() => {})
    // The shadow follows the page after a restore. Never draw a floating frame first.
    resume = window.setTimeout(() => { if (!document.hidden) void sync(true).catch(() => {}) }, 180)
  }
  window.addEventListener('resize', refresh)
  window.addEventListener('focus', refresh)
  document.addEventListener('visibilitychange', refresh)
  document.addEventListener('mousedown', event => {
    if (event.button !== 0 || !(event.target instanceof Element)) return
    if (event.target.closest('.title-bar, .brand') && !event.target.closest('button, input, a, [role=button]')) {
      event.preventDefault()
      void caption(event.detail === 2 ? 'maximize' : 'drag')
    }
  })
  return {
    edge, tray: prefs.enabled ? 'shown' as const : 'hidden' as const, closeAction: prefs.action,
    ...(options.tray ? {
      setTray: async (enabled: boolean) => (await save({ enabled, action: 'quit' })).enabled,
      setCloseAction: async (action: CloseAction) => (await save({ enabled: prefs.enabled, action })).action,
    } : {}),
    async style(isDark: boolean, outline: Outline, locale: string) {
      const changed = language !== locale
      language = locale
      dark = isDark
      edge = outline
      if (!ready && fallback === undefined) fallback = window.setTimeout(reveal, 800)
      try {
        if (changed && prefs.enabled) await apply(prefs)
        return await sync()
      } finally {
        if (!ready) requestAnimationFrame(() => requestAnimationFrame(reveal))
      }
    },
    listen(fn: (next: WindowMetrics) => void) {
      listeners.add(fn)
      return () => { listeners.delete(fn) }
    },
  }
}
