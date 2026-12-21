import { createRequire } from 'node:module'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { existsSync, mkdirSync, mkdtempSync } from 'node:fs'
import { createServer } from 'node:net'
import { dirname, join, resolve } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import assert from 'node:assert/strict'

const root = resolve(import.meta.dirname, '../../..')
const { _electron, chromium } = createRequire(join(root, 'apps/atelier/package.json'))('playwright')
const [kind, binary, output] = process.argv.slice(2)
assert(['electron', 'tauri'].includes(kind))
const exe = resolve(binary)
assert(existsSync(exe), exe)
const out = resolve(output)
mkdirSync(out, {recursive:true})
const profile = mkdtempSync(join(out, 'profile-'))
const key = 'serein.atelier.workspace.v1'
export const report = {kind, checks: [], images:{}, errors:[]}
const pass = check => {report.checks.push(check); console.log('OK', check)}
const timeout = async (fn, ms=12000) => {
  const until = Date.now()+ms
  while(Date.now()<until) {
    const result=await fn()
    if(result) return result
    await sleep(75)
  }
  throw Error('Condition timed out: '+String(fn).slice(0,160))
}
export async function start(native = false) {
  const cwd = dirname(exe)
  let stop, pages, pid
  if (kind === 'electron' && !native) {
    const app = await _electron.launch({executablePath:exe, cwd, args:['--user-data-dir='+profile], timeout:30000})
    pid = await app.evaluate(() => process.pid)
    pages = () => app.windows()
    stop = () => app.close()
  } else {
    // Debug access is confined to this isolated test child and a temporary loopback port.
    const server = createServer().listen(0,'127.0.0.1')
    await once(server,'listening')
    const {port} = server.address()
    server.close()
    await once(server,'close')
    const args = kind==='electron' ? ['--user-data-dir='+profile,'--remote-debugging-address=127.0.0.1','--remote-debugging-port='+port] : []
    const child = spawn(exe,args,{cwd,windowsHide:!native,stdio:'ignore',env:kind==='electron'?process.env:{...process.env,
      WEBVIEW2_USER_DATA_FOLDER:profile,
      WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS:'--remote-debugging-address=127.0.0.1 --remote-debugging-port='+port}})
    pid = child.pid
    const exited = once(child,'exit')
    let browser
    stop = async () => {
      const main = browser?.contexts()[0]?.pages().find(p=>!p.isClosed())
      if (main && kind==='electron') await main.close().catch(()=>{})
      else if (main) await main.evaluate(()=>window.__TAURI__.core.invoke('caption',{action:'close'})).catch(()=>{})
      await browser?.close().catch(()=>{})
      if(child.exitCode===null) {
        const limit=AbortSignal.timeout(4000)
        await Promise.race([exited,new Promise(done=>limit.addEventListener('abort',done,{once:true}))])
        if (child.exitCode===null) {child.kill(); throw Error('Test child did not close cleanly')}
      }
    }
    try {
      const url = 'http://127.0.0.1:'+port
      const endpoint = await timeout(async()=>{
        if (child.exitCode!==null) throw Error('Host exited with '+child.exitCode)
        return fetch(url+'/json/version',{signal:AbortSignal.timeout(350)}).then(r=>r.json()).then(r=>r.webSocketDebuggerUrl).catch(()=>null)
      })
      browser = await chromium.connectOverCDP(endpoint, {timeout:9000,noDefaults:true})
      pages = () => browser.contexts().flatMap(c=>c.pages())
    } catch (error) {await stop().catch(()=>{});throw error}
  }
  try {
    const page=await timeout(()=>pages().find(p=>!p.isClosed() && /(?:index\.html|tauri\.localhost)/.test(p.url())))
    page.setDefaultTimeout(5500)
    page.on('pageerror', e=>report.errors.push(e.message))
    page.on('request', r=>{if (!/^(file:|data:|blob:|ipc:|https?:\/\/(tauri|ipc)\.localhost\/)/.test(r.url())) report.errors.push('Unexpected origin: '+new URL(r.url()).origin)})
    await page.locator('.shell').waitFor({timeout:12000})
    await page.waitForFunction(k=>!!localStorage.getItem(k),key)
    return {page, pages, stop, pid}
  } catch(e) {
    console.warn('No workbench in the isolated session')
    await stop().catch(()=>{})
    throw e
  }
}
export {kind, profile, key, timeout, pass, out}
