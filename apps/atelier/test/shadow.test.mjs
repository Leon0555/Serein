import test from 'node:test'
import assert from 'node:assert/strict'
import { layout, paintCorners, paintStrips, PAD, INSET, DEPTH } from '@serein/electron/shadow'

test('The eight shadow views cover the perimeter without overlapping the workbench',()=>{
  for (const [w,h] of [[900,600],[1001,735],[1200,800],[2105,1279]]) {
    const parts=layout(w,h)
    assert.equal(parts.length,8)
    let area=0
    for (const [i,[x,y,width,height]] of parts.entries()) {
      const right=x+width, bottom=y+height
      assert.ok(x>=0 && y>=0 && width>0 && height>0)
      assert.ok(right<=w+2*PAD && bottom<=h+2*PAD)
      assert.ok(right<=PAD+INSET || bottom<=PAD+INSET || x>=w+PAD-INSET || y>=h+PAD-INSET)
      area+=width*height
      for(const [u,v,a,b] of parts.slice(0,i)){
        assert.ok(right<=u || bottom<=v || x>=u+a || y>=v+b)
      }
    }
    assert.equal(area,(w+2*PAD)*(h+2*PAD) - w*h + 4*INSET*INSET + 2*(DEPTH-PAD)*(w+h-4*INSET))
  }
})

test('Corners match their strips at both pixel densities and clear the interior',()=>{
  for (const [scale,fractional] of [[1,false],[2,false],[2,true]]) for(const radius of [16,18,20]) for(const dark of [false,true]) {
    const corners=paintCorners(radius,dark,scale,fractional)
    const [top,bottom,left,right]=paintStrips(corners,scale,64,64)
    const pad=DEPTH*scale, n=(PAD+INSET)*scale, length=64*scale
    const pixel=(image,x,y,w=n)=>image.readUInt32LE((y*w+x)*4)
    assert.ok(pixel(bottom,0,(DEPTH-PAD)*scale,length)>0)
    assert.equal(pixel(bottom,0,0,length)>0,fractional)
    assert.ok(pixel(top,0,PAD*scale-1,length)>0)
    assert.equal(pixel(corners[0],0,0),0)
    assert.equal(pixel(corners[0],pad,pad+radius*scale+1),0)
    assert.ok(pixel(corners[0],pad,pad)>0)
    for(let i=0;i<pad;i++){
      assert.equal(pixel(top,0,i,length),pixel(corners[0],n-1,i))
      assert.equal(pixel(top,length-1,i,length),pixel(corners[1],0,i))
      assert.equal(pixel(bottom,0,i,length),pixel(corners[2],n-1,n-pad+i))
      assert.equal(pixel(bottom,length-1,i,length),pixel(corners[3],0,n-pad+i))
      assert.equal(pixel(left,i,0,pad),pixel(corners[0],i,n-1))
      assert.equal(pixel(left,i,length-1,pad),pixel(corners[2],i,0))
      assert.equal(pixel(right,i,0,pad),pixel(corners[1],n-pad+i,n-1))
      assert.equal(pixel(right,i,length-1,pad),pixel(corners[3],n-pad+i,0))
    }
  }
})
