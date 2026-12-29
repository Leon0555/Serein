import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { _electron } from 'playwright'
import executablePath from 'electron'

const appDir=resolve(fileURLToPath(new URL('../',import.meta.url)))
const stateKey='serein.atelier.workspace.v1'
const eq=assert.equal
const wait=ms=>new Promise(r=>setTimeout(r,ms))
async function until(fn,info='condition') {
  for(let i=0;i<70;i++){
    if(await fn())return
    await wait(90)
  }
  assert.fail('Timed out waiting for '+info)
}
async function start(profile,flags=[]){
  const proc=await _electron.launch({executablePath,args:['--user-data-dir='+profile,...flags,appDir],timeout:28000})
  const errors=[]
  const watch=p=>{
    p.setDefaultTimeout(4100)
    p.on('pageerror',e=>errors.push(e.message))
    p.on('request',r=>{if(!/^(file|blob|data):/.test(r.url()))errors.push('External request')})
  }
  proc.on('window',watch)
  try{
    // Share one startup budget between the window, first render and initial state.
    // Regular interaction checks still have their own 4100 ms timeout.
    const deadline=Date.now()+12500
    const startup=()=>({timeout:Math.max(1,deadline-Date.now())})
    const page=await proc.firstWindow(startup())
    if(!page.listenerCount('pageerror'))watch(page)
    await page.getByRole('heading',{level:1}).waitFor(startup())
    await page.waitForFunction(key=>!!localStorage.getItem(key),stateKey,startup())
    const b=n=>page.getByRole('button',{name:n,exact:true})
    const text=n=>page.getByText(n,{exact:true}).first()
    const box=n=>page.getByRole('textbox',{name:n,exact:true})
    const nav=async n=>{
      await b(n).click()
      await page.getByRole('heading',{name:n,level:1,exact:true}).waitFor()
    }
    const pick=n=>text(n).click()
    const modal=page.getByRole('dialog')
    const toggle=n=>page.getByRole('switch',{name:n,exact:true})
    return {proc,page,nav,pick,b,text,box,toggle,modal,errors}
  }catch(e){await proc.close().catch(()=>{});throw e}
}
async function scenario(name,run,options={}){
  return test(name,{timeout:79000,skip:process.platform!=='win32'},async()=>{
    const profile=await mkdtemp(join(tmpdir(),'Atelier-integration-'))
    let ctx=await start(profile,options.flags)
    const done=async()=>{
      await ctx.proc.close().catch(()=>{})
      assert.deepEqual(ctx.errors,[])
    }
    const restart=async()=>{await done();ctx=await start(profile,options.flags);return ctx}
    try{await run(ctx,restart,profile)}
    finally{await done()}
  })
}

export { scenario, until, eq, wait, stateKey }
