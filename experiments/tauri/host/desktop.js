// Only local bundled pages receive this desktop bridge. No shell, filesystem or HTTP plugin.
(() => {
  'use strict'
  const { core, window: windows } = window.__TAURI__
  const role = windows.getCurrentWindow().label === 'preview' ? 'preview' : 'main'
  const listeners = new Set()
  let edge = '18'
  try {
    const saved = JSON.parse(localStorage.getItem('serein.atelier.workspace.v1') || '{}')
    if (['native', '16', '18', '20'].includes(saved.edge)) edge = saved.edge
  } catch { /* Atelier handles invalid saved preferences. */ }
  let language = 'zh-CN'
  let dark = false
  let sequence = 0
  let shown = false
  const caption = action => core.invoke('caption', { action })
  const buttons = new Map()
  function updateButtons(maximized) {
    const zh = language === 'zh-CN'
    const labels = zh ? ['最小化', maximized ? '还原' : '最大化', '关闭'] :
      ['Minimize', maximized ? 'Restore' : 'Maximize', 'Close']
    const codes = ['\uE921', maximized ? '\uE923' : '\uE922', '\uE8BB']
    let i = 0
    for (const button of buttons.values()) {
      button.textContent = codes[i]
      button.title = labels[i]
      button.setAttribute('aria-label', labels[i++])
    }
  }
  async function sync(reveal = false) {
    const id = ++sequence
    const info = await core.invoke('frame', { edge, dark, reveal })
    if (id === sequence) {
      document.documentElement.dataset.caption = dark ? 'dark' : 'light'
      updateButtons(info.maximized)
      for (const fn of listeners) fn(info)
    }
    return info
  }
  const host = {
    role, edge, settings: role === 'main', commands: role === 'main', comparing: false,
    style(isDark, outline, locale) {
      dark = isDark
      edge = outline
      language = locale
      return sync()
    },
    listen(fn) {
      listeners.add(fn)
      return () => listeners.delete(fn)
    }
  }
  if (role === 'main') {
    host.preview = () => core.invoke('preview')
    host.saveText = (name, format, text) => core.invoke('save_text', { name, format, text })
  }
  Object.defineProperty(window, 'serein', { value: Object.freeze(host) })
  let resume
  function refresh() {
    clearTimeout(resume)
    if (!innerWidth || !innerHeight || document.hidden) return
    sync()
    // Do not reveal the decorative window ahead of its parent on taskbar restore.
    resume = setTimeout(() => { if (!document.hidden) sync(true) }, 180)
  }
  window.addEventListener('resize', refresh)
  window.addEventListener('focus', refresh)
  document.addEventListener('visibilitychange', refresh)
  document.addEventListener('mousedown', event => {
    if (event.button === 0 && event.target.closest('.title-bar, .brand') && !event.target.closest('button, input, a')) {
      event.preventDefault()
      caption(event.detail === 2 ? 'maximize' : 'drag')
    }
  })
  document.addEventListener('DOMContentLoaded', () => {
    const bar = document.createElement('div')
    bar.id = 'lab-caption'
    for (const action of ['minimize', 'maximize', 'close']) {
      const button = document.createElement('button')
      button.type = 'button'
      button.dataset.action = action
      button.addEventListener('click', () => caption(action))
      buttons.set(action, button)
      bar.append(button)
    }
    document.body.append(bar)
    updateButtons(false)
    function showWhenReady() {
      if (shown) return
      if (!document.querySelector('.shell,.sr-preview-host')) return requestAnimationFrame(showWhenReady)
      shown = true
      requestAnimationFrame(() => caption('ready').then(() => sync(true)))
    }
    requestAnimationFrame(showWhenReady)
  })
})()
