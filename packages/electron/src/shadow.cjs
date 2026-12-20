// Paint only the perimeter. The centre is open, so the owner's content and
// antialiased corners stay visible under this non-interactive, renderer-free window.
const PAD = 60
const INSET = 68
const SIZE = PAD + INSET
const STRIDE = 512
// Fractional display scales can round two neighbouring window surfaces in
// opposite directions. Reserve one inner DIP for a fading seam at the rim.
const DEPTH = PAD + 1
// This delay applies only to the decorative pane, never to the owner or input.
const RESTORE_SETTLE_MS = 180

function distance(x, y, radius) {
  const dx = Math.max(0, radius - x)
  const dy = Math.max(0, radius - y)
  return Math.sqrt(dx*dx + dy*dy) - radius
}

// Normal CDF approximation for the penumbra of a blurred edge.
function falloff(distance, sigma) {
  const t = distance / sigma
  return .5 - .5 * Math.tanh(.797885 * t * (1 + .044715 * t*t))
}

function alpha(x, y, radius, dark, bottom, scale, fractional) {
  const edge = distance(x, y, radius)
  const coverage = Math.min(1, fractional ? 1 + edge : .5 + edge * scale)
  if (coverage <= 0) return 0
  const sign = bottom ? 1 : -1
  const ambient = distance(x, y + sign * (dark ? 12 : 10), radius)
  const contact = distance(x, y + sign * 3, radius)
  const soft = falloff(ambient + (dark ? 6 : 5), dark ? 18 : 16) * (dark ? .42 : .19)
  const near = falloff(contact + 2, dark ? 5 : 4.5) * (dark ? .24 : .10)
  const rim = Math.min(1, Math.max(0, 1.5 - edge)) * (dark ? .17 : .045)
  return Math.round(255 * coverage * (1 - (1-soft)*(1-near)*(1-rim)))
}

// Windows nativeImage bitmaps use premultiplied BGRA. Mirror the left corners
// and repeat their straight end pixels to avoid seams between adjacent views.
function paintCorners(radius, dark, scale, fractional = false) {
  const n = SIZE * scale
  const corners = Array.from({length:4}, () => Buffer.alloc(n*n*4))
  const pixels = corners.map(b => new Uint32Array(b.buffer, b.byteOffset, n*n))
  for (let bottom=0; bottom<2; bottom++) {
    for (let row=0; row<n; row++) {
      const y = (row+.5)/scale - PAD
      const start = (bottom ? n-1-row : row) * n
      for (let col=0; col<n; col++) {
        const x = (col+.5)/scale - PAD
        if (x >= radius && y >= radius) break
        const a = alpha(x,y,radius,dark,bottom,scale,fractional)
        if (!a) continue
        const tint = dark ? 0 : (Math.round(a*18/255)<<16) | (Math.round(a*25/255)<<8) | Math.round(a*38/255)
        const pixel = (a<<24) | tint
        pixels[bottom*2][start+col] = pixel
        pixels[bottom*2+1][start+n-1-col] = pixel
      }
    }
  }
  return corners
}

function paintStrips(corners, scale, width, height) {
  const n = SIZE * scale, p = DEPTH * scale
  const strips = []
  for (let bottom=0; bottom<2; bottom++) {
    const buf = Buffer.alloc(width*scale*p*4)
    const corner = corners[2*bottom]
    for (let row=0; row<p; row++) {
      const end = ((bottom ? n-p : 0) + row + 1) * n * 4
      buf.fill(corner.subarray(end-4,end),row*width*scale*4,(row+1)*width*scale*4)
    }
    strips.push(buf)
  }
  for (let side=0; side<2; side++) {
    const start = (n*n - (side ? p : n)) * 4
    const line = corners[side].subarray(start,start+p*4)
    strips.push(Buffer.alloc(height*scale*p*4).fill(line))
  }
  return strips
}

function layout(width, height) {
  const r = width + PAD - INSET, b = height + PAD - INSET
  return [
    [0,0,SIZE,SIZE], [r,0,SIZE,SIZE], [0,b,SIZE,SIZE], [r,b,SIZE,SIZE],
    [SIZE,0,r-SIZE,DEPTH], [SIZE,height+2*PAD-DEPTH,r-SIZE,DEPTH],
    [0,SIZE,DEPTH,b-SIZE], [width+2*PAD-DEPTH,SIZE,DEPTH,b-SIZE],
  ]
}

function createShadow(owner) {
  const { BaseWindow, ImageView, nativeImage } = require('electron')
  let pane, views, pixels, palette, placed, disabled = false
  let across = 0, down = 0
  let suspended = false, reveal
  // DWM may replay the cached surface of an owned popup during restore,
  // before Electron reports a visible owner. hide() alone leaves a hollow rim.
  owner.on('minimize', () => {
    clearTimeout(reveal)
    reveal = undefined
    if (!pane || pane.isDestroyed()) return
    pane.setOpacity(0)
    suspended = true
  })
  function resume() {
    if (!suspended || reveal) return
    reveal = setTimeout(() => {
      reveal = undefined
      if (owner.isDestroyed() || owner.isMinimized() || !pane || pane.isDestroyed()) return
      pane.setOpacity(1)
      suspended = false
    }, RESTORE_SETTLE_MS)
  }
  function dispose() {
    clearTimeout(reveal)
    reveal = undefined
    suspended = false
    if (pane && !pane.isDestroyed()) pane.destroy()
    pane = views = pixels = palette = placed = undefined
    across = down = 0
  }
  function attach(bounds) {
    pane = new BaseWindow({
      ...bounds, parent:owner, frame:false, transparent:true, backgroundColor:'#00000000',
      focusable:false, show:false, skipTaskbar:true, hasShadow:false, thickFrame:false,
      resizable:false, minimizable:false, maximizable:false, roundedCorners:false,
    })
    pane.setIgnoreMouseEvents(true)
    views = Array.from({length:8}, () => {
      const view = new ImageView()
      pane.contentView.addChildView(view)
      return view
    })
  }
  function paint(width,height,radius,dark,scaleFactor) {
    const scale = scaleFactor > 1 ? 2 : 1
    const fractional = !Number.isInteger(scaleFactor)
    const key = [radius,dark,scale,fractional].join('/')
    function image(i,data,w,h) {
      views[i].setImage(nativeImage.createFromBitmap(data, {
        width:w*scale, height:h*scale, scaleFactor:scale,
      }))
    }
    if (key !== palette) {
      pixels = paintCorners(radius,dark,scale,fractional)
      pixels.forEach((data,i)=>image(i,data,SIZE,SIZE))
      palette = key
      across = down = 0
    }
    // ImageView centres and clips an oversized bitmap. Only grow the bitmap
    // when the length exceeds its bucket, never on every resize event.
    if (width-2*INSET > across || height-2*INSET > down) {
      across = Math.ceil((width-2*INSET)/STRIDE) * STRIDE
      down = Math.ceil((height-2*INSET)/STRIDE) * STRIDE
      const strips = paintStrips(pixels,scale,across,down)
      strips.forEach((data,i)=>image(4+i,data,i<2?across:DEPTH,i<2?DEPTH:down))
    }
  }
  function hide() {
    if (pane && !pane.isDestroyed() && pane.isVisible()) pane.hide()
  }
  function update(rect,radius,dark,scale) {
    if (disabled) return false
    try {
      if (!radius || owner.isMinimized() || !owner.isVisible() ||
          rect.width <= 2*INSET || rect.height <= 2*INSET) {
        hide()
        return false
      }
      const {x,y,width,height} = rect
      const bounds = {x:x-PAD, y:y-PAD, width:width+PAD*2, height:height+PAD*2}
      if (!pane || pane.isDestroyed()) {
        dispose()
        attach(bounds)
      }
      const resized = width !== placed?.width || height !== placed?.height
      const restyle = radius !== placed?.radius || dark !== placed?.dark || scale !== placed?.scale
      if (resized || restyle) paint(width,height,radius,dark,scale)
      if (resized || scale !== placed?.scale) {
        layout(width,height).forEach(([x,y,width,height],i)=>views[i].setBounds({x,y,width,height}))
      }
      if (resized || x!==placed?.x || y!==placed?.y || scale!==placed?.scale) pane.setBounds(bounds)
      placed = {x,y,width,height,radius,dark,scale}
      if (!pane.isVisible()) pane.showInactive()
      resume()
      return true
    } catch (error) {
      disabled = true
      dispose()
      console.warn('Window shadow unavailable:',error.message)
      return false
    }
  }
  return { update, hide, dispose }
}

module.exports = { createShadow, paintCorners, paintStrips, layout, PAD, INSET, DEPTH }
