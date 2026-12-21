import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { createRequire } from 'node:module'

const root = resolve(import.meta.dirname, '../../..')
const require = createRequire(join(root, 'apps/atelier/package.json'))
const { PNG } = createRequire(require.resolve('png-to-ico'))('pngjs')
const [electron, tauri] = process.argv.slice(2).map(p=>resolve(p))
const [ref, lab] = [electron, tauri].map(p=>JSON.parse(readFileSync(join(p,'report.json'))))
assert.ok(ref.finished && lab.finished)
const skip = 34 // Native Electron caption buttons live outside the renderer capture.
const result = {}
for (const [name, expected] of Object.entries(ref.images)) {
  const actual = lab.images[name]
  assert.deepEqual(actual.viewport,expected.viewport)
  assert.equal(actual.theme,expected.theme)
  assert.equal(actual.mode,expected.mode)
  assert.equal(actual.accent,expected.accent)
  const [a,b]=[electron,tauri].map(p=>PNG.sync.read(readFileSync(join(p,name+'.png'))))
  assert.deepEqual([a.width,a.height],[b.width,b.height])
  let visible=0, changed=0, sum=0, identical=0
  for (let i=skip*a.width*4;i<a.data.length;i+=4) {
    const delta=Math.max(...[0,1,2,3].map(c=>Math.abs(a.data[i+c]-b.data[i+c])))
    visible++
    if (delta===0) identical++
    if (delta>16) changed++
    sum+=delta
  }
  const round=n=>Math.round(n*1000)/1000
  const diffs=Object.keys(expected.rects).map(k=>expected.rects[k].map((v,i)=>Math.abs(v-actual.rects[k][i]))).flat()
  result[name]={
    size:actual.viewport, rectCount:diffs.length/4,maxShiftPx:round(Math.max(...diffs)),
    exactPercent:round(identical*100/visible),above16Percent:round(changed*100/visible),
    meanMaxDelta:round(sum/visible), radius:actual.frame
  }
}
console.table(result)
writeFileSync(join(tauri,'visual.json'),JSON.stringify(result,null,2)+'\n')

const full={}
for(const mode of ['light','dark']) {
  const [a,b]=[electron,tauri].map(p=>PNG.sync.read(readFileSync(join(p,'desktop-'+mode+'.png'))))
  assert.deepEqual([a.width,a.height,b.width,b.height],[1328,928,1328,928])
  const regions={full:[0,0],caption:[0,0],outer:[0,0],workbench:[0,0]}
  for(let y=0;y<a.height;y++)for(let x=0;x<a.width;x++){
    const ptr=(y*a.width+x)*4
    const delta=Math.max(...[0,1,2].map(c=>Math.abs(a.data[ptr+c]-b.data[ptr+c])))
    const group=x<64||x>=1264||y<64||y>=864?'outer':y<98?'caption':'workbench'
    for(const label of ['full',group]){
      regions[label][0]++
      if (delta>16)regions[label][1]++
    }
  }
  full[mode]=Object.fromEntries(Object.entries(regions).map(([name,[count,changes]])=>[name,
    {pixels:count,over16:changes,percent:Number((100*changes/count).toFixed(3))}]))
}
console.log(JSON.stringify(full))
writeFileSync(join(tauri,'desktop.json'),JSON.stringify(full,null,2)+'\n')
