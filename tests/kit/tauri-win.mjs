// Run only against our generated Lumen sample, never an installed app.
// The debugging endpoint is loopback-only and scoped to this test child.
import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { once } from 'node:events'
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { createServer } from 'node:net'
import { basename, dirname, join, resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'

const root = resolve(import.meta.dirname, '../..')
const { chromium } = createRequire(join(root, 'apps/atelier/package.json'))('playwright')
const exe = resolve(process.argv[2])
assert.equal(basename(exe), 'serein-lumen.exe')
assert.ok(existsSync(exe))
const output = join(root, '.cache', 'lumen-checks')
mkdirSync(output, { recursive:true })
const run = mkdtempSync(join(output, 'sample-'))
const profile = join(run, 'webview')
const log = []
const pass = text => { log.push(text); console.log('OK', text) }

async function until(fn, what, ms = 15000) {
  const end = Date.now() + ms
  while (Date.now() < end) {
    const result = await fn()
    if (result) return result
    await delay(90)
  }
  throw Error('Timeout: ' + what)
}

async function open(check) {
  const server = createServer().listen(0, '127.0.0.1')
  await once(server, 'listening')
  const { port } = server.address()
  server.close()
  await once(server, 'close')
  const env = {
    ...process.env, WEBVIEW2_USER_DATA_FOLDER:profile,
    WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS:'--remote-debugging-address=127.0.0.1 --remote-debugging-port=' + port,
  }
  const child = spawn(exe, [], { cwd:dirname(exe), stdio:'ignore', env })
  let browser
  let page
  let success = false
  const errors = []
  try {
    const endpoint = await until(async () => {
      if (child.exitCode != null) throw Error('App exited during startup with code ' + child.exitCode)
      try {
        const r = await fetch('http://127.0.0.1:' + port + '/json/version', { signal:AbortSignal.timeout(800) })
        return (await r.json()).webSocketDebuggerUrl
      } catch { return false }
    }, 'WebView2 startup')
    browser = await chromium.connectOverCDP(endpoint, { timeout:10000, noDefaults:true })
    page = await until(() => browser.contexts().flatMap(c => c.pages())
      .find(p => /^https?:\/\/tauri\.localhost\//.test(p.url())), 'local content')
    page.on('pageerror', e => errors.push(e.message))
    page.on('request', r => {
      if (!/^(data:|blob:|ipc:|https?:\/\/(tauri|ipc)\.localhost\/)/.test(r.url())) errors.push(new URL(r.url()).origin)
    })
    page.setDefaultTimeout(8000)
    await page.locator('.workspace').waitFor()
    await page.waitForFunction(() => document.documentElement.dataset.outline === 'custom' && !document.hidden)
    const button = name => page.getByRole('button', { name, exact:true })
    const shot = async name => {
      await delay(360)
      await page.screenshot({ path:join(run, name + '.png'), animations:'disabled' })
    }
    await check({ page, child, env, button, shot })
    assert.deepEqual(errors, [])
    success = true
  } catch (error) {
    if (errors.length) console.error(errors)
    if (page && !page.isClosed()) {
      console.log((await page.locator('body').innerText({ timeout:1500 }).catch(() => '')).slice(0,420))
      await page.screenshot({ path:join(run, 'failure.png'), timeout:1800 }).catch(() => {})
    }
    throw error
  } finally {
    if (!success && page && !page.isClosed()) await page.evaluate(async () => {
      const { invoke } = window.__TAURI__.core
      await invoke('tray_preferences', { enabled:false, action:'quit', language:'zh-CN' })
      await invoke('caption', { action:'close' })
    }).catch(() => {})
    if (!success && child.exitCode == null) await until(() => child.exitCode != null, 'cleanup', 3000).catch(() => {})
    if (child.exitCode == null) child.kill()
    await browser?.close().catch(() => {})
  }
}

console.log('Results', run)
const invoke = (page, name, args = {}) => page.evaluate(([command, values]) =>
  window.__TAURI__.core.invoke(command, values), [name, args])
async function quit(button, child, label = '关闭') {
  await button(label).click()
  await until(() => child.exitCode != null, 'app exit')
  assert.equal(child.exitCode, 0)
}
function native(child, action='inspect', points) {
  const command = join(import.meta.dirname,'lumen-window.ps1')
  return JSON.parse(execFileSync('pwsh', ['-NoProfile', '-File', command, '-AppPid', String(child.pid),
    '-Executable', exe, '-Action', action, ...(points ? ['-HitPoints', JSON.stringify(points)] : [])], { windowsHide:true, encoding:'utf8', timeout:15000 }))
}
async function checkCaption(page, child) {
  const points = await page.locator('#sr-native-caption').evaluate(bar => {
    const pixel = value => Math.round(value * window.devicePixelRatio)
    const { left, height, top } = bar.getBoundingClientRect()
    const centers = { title: [pixel(left - 24), pixel(top + height / 2)] }
    for (const button of bar.querySelectorAll('button')) {
      const rect = button.getBoundingClientRect()
      centers[button.dataset.action] = [pixel(rect.x + rect.width / 2), pixel(rect.y + rect.height / 2)]
    }
    return centers
  })
  const HTCLIENT = 1, HTCAPTION = 2
  assert.deepEqual(native(child, 'inspect', points).hits,
    { title:HTCAPTION, minimize:HTCLIENT, maximize:HTCLIENT, close:HTCLIENT },
    'Window controls must receive the pointer while the adjacent title area stays draggable')
}
const tray = page => page.getByRole('switch', { name:'显示托盘图标' })
const choice = (page, name) => page.getByRole('radio', { name, exact:true })
const item = '为周末挑两张照片'
const visibleFrame = child => {
  const state = native(child)
  return state.visible && !state.iconic && state.shadow
}
await open(async ({ page, button, child, env, shot }) => {
  assert.deepEqual(await invoke(page, 'app_info'), { id:'local.serein.serein-lumen', version:'0.1.0' })
  await assert.rejects(invoke(page,'caption',{ action:'unregistered' }), /Unknown window action/)
  await assert.rejects(invoke(page,'frame',{ edge:'99', dark:false, reveal:false }), /Invalid window outline/)
  await until(() => visibleFrame(child), 'first shadow')
  const first = native(child)
  assert.ok(first.visible && first.shadow && !first.maximized && !first.iconic)
  assert.equal(await page.title(), 'Lumen')
  assert.equal(await page.evaluate(() => document.documentElement.dataset.palette), 'sunset')
  assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--window-radius')), '18px')
  await checkCaption(page, child)
  await shot('home')
  pass('Rust identity, rejected invalid requests, visible shadow, rounded window and default theme')

  await button('最大化').click()
  await button('还原').waitFor()
  const max = native(child)
  assert.ok(max.maximized && !max.shadow)
  await checkCaption(page, child)
  await button('还原').click()
  await button('最大化').waitFor()
  await until(() => visibleFrame(child), 'unmaximize')
  native(child, 'resize')
  await page.waitForFunction(() => Math.abs(innerWidth - 1024) <= 2 && Math.abs(innerHeight - 700) <= 2)
  await button('最小化').click()
  const mini = native(child)
  assert.ok(mini.iconic && !mini.shadow)
  native(child, 'restore')
  await until(() => visibleFrame(child), 'taskbar restore')
  const restored = native(child)
  assert.ok(restored.visible && !restored.iconic && restored.shadow)
  await checkCaption(page, child)
  pass('Native caption hit tests, maximize, restore, resize and minimize')

  await button('添加').click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox').fill(item)
  await dialog.getByRole('button', { name:'添加', exact:true }).click()
  await button(item).waitFor()
  await button('设置').click()
  await button('海洋').click()
  await choice(page,'浅色').click()
  await choice(page,'紧凑').click()
  await page.waitForFunction(() => document.documentElement.dataset.scheme === 'light')
  assert.ok(!(await tray(page).isChecked()))
  await tray(page).click()
  await choice(page, '收至托盘').click()
  await until(() => choice(page, '收至托盘').isChecked(), 'tray choice')
  await shot('settings')
  await button('关闭').click()
  const hidden = native(child)
  assert.ok(!hidden.visible && !hidden.shadow && child.exitCode == null)
  const second = spawn(exe, [], { cwd:dirname(exe), stdio:'ignore', env })
  try {
    await until(() => second.exitCode != null, 'single-instance handoff')
    assert.equal(second.exitCode, 0)
  } finally { if (second.exitCode == null) second.kill() }
  await until(() => visibleFrame(child), 'shadow after reopen', 6500)
  assert.ok(await tray(page).isChecked())
  pass('Close to tray, hide the shadow, reopen original window from a second launch')
  await choice(page,'退出').click()
  await until(() => choice(page,'退出').isChecked(), 'exit choice')
  await quit(button, child)
  pass('Quit releases the first process')
})

await open(async ({ page, button, child, shot }) => {
  await button(item).waitFor()
  const applied = await page.evaluate(() => {
    const { palette, scheme, density } = document.documentElement.dataset
    return [palette, scheme, density]
  })
  assert.deepEqual(applied, ['ocean', 'light', 'compact'])
  assert.ok(Math.abs((await page.evaluate(() => innerWidth)) - 1024) <= 2, 'restore normal window size')
  await shot('restored')
  await button('设置').click()
  assert.ok(await tray(page).isChecked())
  assert.ok(await choice(page,'退出').isChecked())
  await tray(page).click()
  await choice(page,'退出').waitFor({ state:'detached' })
  await quit(button, child)
  pass('List, theme, mode, density, tray and close choice survive relaunch, then disabled tray quits')
})
writeFileSync(join(run, 'checks.json'), JSON.stringify(log, null, 2))
