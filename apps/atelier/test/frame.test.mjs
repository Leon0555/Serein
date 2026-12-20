import test from 'node:test'
import assert from 'node:assert/strict'
import { cornerRegion, fitWindow } from '@serein/electron/geometry'

const primary={workArea:{x:0,y:0,width:1920,height:1040}}
const other={workArea:{x:-1400,y:-120,width:1400,height:900}}

test('First launch and disconnected displays stay inside the current work area',()=>{
  const first=fitWindow(undefined,[primary],primary)
  assert.deepEqual(first,{width:1200,height:800,x:360,y:120,minWidth:900,minHeight:600})
  const restored={width:1060,height:700,x:-1210,y:-40}
  assert.deepEqual(fitWindow(restored,[primary],primary),first)
  assert.deepEqual(fitWindow(restored,[primary,other],primary),{...restored,minWidth:900,minHeight:600})
  const small={workArea:{x:0,y:40,width:832,height:540}}
  assert.deepEqual(fitWindow(undefined,[small],small),{x:0,y:40,width:832,height:540,minWidth:832,minHeight:540})
})

test('The region stays symmetric and has no gap at any tested size',()=>{
  for(const r of [16,18,20])for(const [width,height] of [[916,608],[1216,808],[1703,1034]]){
    const rows=cornerRegion(width,height,r)
    const pixels=[]
    for (const row of rows) {
      assert.equal(row.y,pixels.length)
      assert.equal(2*row.x+row.width,width)
      assert.ok(row.width>0 && row.height>0)
      for(let i=0;i<row.height;i++) pixels.push(row.x)
    }
    assert.equal(pixels.length,height)
    assert.equal(pixels[height/2],0)
    assert.ok(pixels[0]>0)
    assert.deepEqual(pixels,pixels.slice().reverse())
  }
  assert.deepEqual(cornerRegion(1200,800,0),[])
})

test('Window size presets and secondary monitor removal use each role’s own minimum',()=>{
  assert.equal(fitWindow(undefined,[primary],primary,'workspace').width,1440)
  assert.equal(fitWindow(undefined,[primary],primary,'conversation').height,820)
  assert.deepEqual(fitWindow({x:-1200,y:150,width:700,height:400},[primary],primary,'compact'),
    {x:600,y:260,width:720,height:520,minWidth:560,minHeight:400})
})
