import {start,pass,out} from './launch.mjs'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'

const {page,stop,pid}=await start(true)
try {
  for (const [mode,label] of [['light','浅色'], ['dark','深色']]) {
    await page.getByText(label,{exact:true}).first().click()
    await page.waitForFunction(s=>document.documentElement.dataset.scheme===s,mode)
    await page.mouse.move(310,30)
    await sleep(540)
    const ps=spawn('pwsh.exe',['-NoProfile','-NonInteractive','-File',join(import.meta.dirname,'capture.ps1'),
      '-OwnerId',String(pid),'-Target',join(out,'desktop-'+mode+'.png')],{windowsHide:true,stdio:'inherit'})
    assert.equal((await once(ps,'exit'))[0],0)
    pass(mode+' Windows frame')
  }
} finally {await stop()}
