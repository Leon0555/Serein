import {start,profile,pass} from './launch.mjs'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { readFileSync } from 'node:fs'
async function realSave() {
  const {page, stop, pid}=await start()
  try {
    for(const ext of ['css','json']){
      const file = join(profile,'probe.'+ext)
      const content = ext==='json' ? '{"theme":"落日"}\n' : ':root { --sample: #c04417; }\n'
      const helper=spawn('pwsh.exe',['-NoProfile','-NonInteractive','-File',join(import.meta.dirname,'save.ps1'),'-OwnerId',String(pid),'-Target',file],
        {windowsHide:true,stdio:'inherit'})
      const done=once(helper,'exit')
      const command=page.evaluate(async([format,text])=>window.serein.saveText('probe',format,text),[ext,content])
      command.catch(()=>{})
      assert.equal((await done)[0],0)
      const result=await Promise.race([command,sleep(4500,'timeout',{ref:false})])
      assert.equal(result,'ok')
      assert.equal(readFileSync(file,'utf8'),content)
      pass('native export .'+ext+' and byte-for-byte readback')
    }
  } finally {await stop()}
}
await realSave()
