import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const rows=JSON.parse(readFileSync(process.argv[2], 'utf8'))
const one=n=>Math.round(n*10)/10
const median=xs=>{
  assert(xs.length)
  const s=xs.slice().sort((a,b)=>a-b)
  const i=s.length>>1
  return s.length%2?s[i]:(s[i-1]+s[i])/2
}
const mib=bytes=>one(bytes/2**20)
for(const kind of ['electron','tauri']){
  const runs=rows.filter(r=>r.kind===kind)
  const warm=runs.filter(r=>r.round>1)
  assert.equal(runs.length,4)
  assert(runs.every(r=>r.themeMs>0 && r.regions.join(',')==='3,0,3'))
  const mem=runs.flatMap(r=>r.memory)
  assert(mem.every(m=>m.processes>=3 && (kind==='electron'?m.webview===0:m.webview===m.processes-1)))
  const restores=runs.flatMap(r=>r.restore)
  const valid=restores.filter(r=>r.themeMs>0)
  assert(runs.every(r=>r.shadows[0]!==0 && r.shadows[1]===0 && r.shadows[2]!==0))
  assert(runs.every(r=>r.visibleThemePoints[1]===5))
  if (kind==='tauri') assert(runs.every(r=>r.visibleThemePoints[0]===5),'Tauri preview not visible after first paint')
  assert.equal(valid.length,8)
  assert(valid.every(r=>r.settled===5))
  console.log(JSON.stringify({
    kind,launchMs:runs.map(r=>r.themeMs),warmMedianMs:median(warm.map(r=>r.themeMs)),
    privateMiB:mib(median(mem.map(m=>m.privateWorkingSet))),commitMiB:mib(median(mem.map(m=>m.privateBytes))),
    perRunPrivateMiB:runs.map(r=>mib(median(r.memory.map(m=>m.privateWorkingSet)))),
    stable:runs.map(r=>r.visibleThemePoints),restoredPoints:restores.map(r=>r.settled),
    count:[...new Set(mem.map(m=>m.processes))],webview:[...new Set(mem.map(m=>m.webview))],
    shadows:runs.map(r=>r.shadows.map(x=>x?'shown':'off').join('/')),
    restores:restores.length,observed:valid.length,firstRestoredThemeMs:median(valid.map(m=>m.themeMs)),
    missingThemeSamples:valid.reduce((n,m)=>n+m.unpainted,0)
  }))
}
