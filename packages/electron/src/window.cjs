// Electron accepts a region made of integer rectangles. Merge adjacent rows with
// the same inset so resizing a window does not allocate one rectangle per pixel.
function cornerRegion(width, height, radius) {
  if (!radius || Math.min(width, height) < radius * 2) return []
  const rows = []
  for (let y=0; y<radius; y++) {
    const dx = Math.round(radius - Math.sqrt(radius**2 - (radius-y-.5)**2))
    const last = rows.at(-1)
    if (last && last.x === dx) last.height++
    else rows.push({ x: dx, y, width: width - 2*dx, height: 1 })
  }
  return [
    ...rows, { x:0, y:radius, width, height:height-2*radius },
    ...rows.slice().reverse().map(r=>({...r,y:height-r.y-r.height})),
  ]
}
const presets = {
  standard:[1200,800,900,600], compact:[720,520,560,400],
  workspace:[1440,900,1080,680], conversation:[1280,820,900,600],
}
function fitWindow(saved, displays, primary, preset='standard') {
  const [initialWidth,initialHeight,minW,minH]=Object.hasOwn(presets,preset)?presets[preset]:presets.standard
  const valid = saved && ['x','y','width','height'].every(k=>Number.isSafeInteger(saved[k]))
  const display = valid && displays.find(({workArea:w}) =>
    saved.x + saved.width/2 >= w.x && saved.x + saved.width/2 < w.x+w.width &&
    saved.y + saved.height/2 >= w.y && saved.y + saved.height/2 < w.y+w.height)
  const box = (display || primary).workArea
  const minWidth = Math.min(minW,box.width), minHeight = Math.min(minH,box.height)
  const clamp = (v,low,high)=>Math.max(low,Math.min(high,v))
  const width = clamp(display ? saved.width : initialWidth,minWidth,box.width)
  const height = clamp(display ? saved.height : initialHeight,minHeight,box.height)
  const x = display ? clamp(saved.x,box.x,box.x+box.width-width) : box.x+Math.round((box.width-width)/2)
  const y = display ? clamp(saved.y,box.y,box.y+box.height-height) : box.y+Math.round((box.height-height)/2)
  return { width,height,x,y,minWidth,minHeight }
}
module.exports = {cornerRegion,fitWindow}
