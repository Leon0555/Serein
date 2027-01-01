import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { execFileSync, spawnSync } from 'node:child_process'

const require = createRequire(import.meta.url)
const out = mkdtempSync(join(tmpdir(), 'serein-design-'))
after(() => rmSync(out, { recursive: true, force: true }))
function compile(...files) {
  execFileSync(process.execPath, [require.resolve('typescript/bin/tsc'), '--outDir', out,
    '--strict', '--target', 'ES2023', '--module', 'commonjs', '--skipLibCheck', ...files],
    { cwd: import.meta.dirname, windowsHide: true, stdio: 'inherit' })
}
compile('../../packages/tokens/src/index.ts')
const { designTokens, decodeTheme, defaults, variables, themeColors, exportDesign, themes, contrast } = require(join(out, 'index.js'))

const old = { theme: 'ocean', mode: 'system', density: 'compact', card: 17, control: 8, motion: 'soft', shadows: false }
function read(file) {
  const result = decodeTheme(JSON.stringify(file))
  assert.ok(result.ok)
  return result.value
}

test('Atelier legacy presets resolve to typed design values without trusting stored CSS', () => {
  const d = read({version: 1, ...old, tokens: {accent: 'red'}})
  const t = designTokens(d)
  assert.deepEqual([t.kind, t.version, t.theme, t.mode, t.density], ['serein.design', 1, 'ocean', 'system', 'compact'])
  assert.equal(t.colors.light.accent, '#1A60BD')
  assert.equal(t.colors.dark.accent, '#80B7FF')
  assert.deepEqual([t.radius.cardPx, t.radius.controlPx, t.spacing.rowPx, t.spacing.gapPx], [17, 8, 42, 26])
  assert.equal(t.typography.bodyPx, 14)
  assert.equal(t.shadow.enabled, false)
  assert.equal(t.motion.durationMs, 180)
  assert.equal(t.motion.softMs, 99)
  assert.equal(variables(d, true, true)['--motion'], '0ms')
  assert.equal(variables(d, false)['--card-depth'], 'none')
  assert.equal(variables(d, false)['--radius-card'], '17px')
})

test('Unfocused field edges stay visible on default surfaces in every palette', () => {
  for (const {id} of themes) {
    for (const [scheme, colors] of Object.entries(designTokens({...defaults, theme:id}).colors)) {
      assert.ok(contrast(colors.accent,colors.onAccent)>=4.5, id+' button '+scheme)
      for (const surface of ['base', 'panel', 'rail', 'elevated', 'fill']) {
        const ratio = contrast(colors.field, colors[surface])
        assert.ok(ratio >= 3, [id, scheme, surface, ratio.toFixed(2)].join(' '))
      }
    }
  }
})

const custom = themeColors(defaults)
custom.light.accent = '#275591'
custom.dark.accent = '#FED876'
custom.dark.panel = '#141625'
const saved = read({ kind: 'serein.theme', version: 2, ...old, colors: custom })

test('one 1.1 custom palette reaches the live preview, resolved JSON and responsive CSS', () => {
  const t = JSON.parse(exportDesign(saved, 'tokens'))
  assert.equal(t.kind, 'serein.design')
  assert.equal(t.version, 1)
  assert.equal(t.colors.light.accent, '#275591')
  assert.equal(t.colors.dark.elevated, '#141625')
  assert.equal(t.colors.light.wash, '#E9EEF4')
  assert.equal(variables(saved, false)['--wash'], '#E9EEF4')
  const css = exportDesign(saved, 'css')
  for (const entry of ['accent: #275591', 'accent-dark: #FED876', 'card-radius: 17px', 'shadow: none',
    'row-height: 42px', 'body-size: 14px', 'transition-time: 180ms', 'wash: #E9EEF4']) {
    assert.ok(css.includes('--serein-' + entry + ';'), entry)
  }
  assert.match(css, /prefers-color-scheme: dark[\s\S]*--serein-accent: #FED876;/)
  assert.match(css, /prefers-reduced-motion: reduce[\s\S]*--serein-transition-time: 0ms;/)
  assert.deepEqual(decodeTheme(exportDesign(saved, 'json')).value, saved)
  assert.equal(decodeTheme(exportDesign(saved, 'tokens')).ok, false)
  assert.throws(() => exportDesign({...saved, card: Infinity}, 'css'))
})

test('exported TypeScript compiles and resolves system color, forced mode and reduced motion without Serein', () => {
  const files = []
  for (const mode of ['system','light','dark']) {
    const file = join(out, mode+'.ts')
    writeFileSync(file, exportDesign({...saved,mode},'ts'))
    files.push(file)
  }
  const consumer = join(out, 'consumer.ts')
  writeFileSync(consumer, `import { design, resolveDesign, type SereinDesign } from './system'
import { design as forced } from './dark'
const themes: SereinDesign[] = [design, forced]
export const rows = themes.map(t => t.spacing.rowPx)
export const ink: string = resolveDesign(true).colors.ink`)
  compile(...files, consumer)
  const {resolveDesign, design} = require(join(out, 'system.js'))
  assert.deepEqual(design, JSON.parse(exportDesign(saved, 'tokens')))
  assert.equal(resolveDesign(true).colors.accent, '#FED876')
  assert.equal(resolveDesign(false).colors.accent, '#275591')
  assert.equal(resolveDesign(false, true).motion.durationMs, 0)
  assert.equal(resolveDesign(false).motion.durationMs, 180)
  assert.equal(require(join(out, 'light.js')).resolveDesign(true).colors.accent,'#275591')
  assert.equal(require(join(out, 'dark.js')).resolveDesign(false).colors.accent,'#FED876')
})

test('Rust exposes typed RGBA, dimensions, shadow layers and motion from the same saved theme', () => {
  const rs=exportDesign(saved, 'rs')
  assert.match(rs,/pub const DESIGN: Design/)
  assert.match(rs,/accent: 0x275591FF/)
  assert.match(rs,/accent: 0xFED876FF/)
  assert.match(rs,/hovered: 0xFFFFFF0E/)
  assert.match(rs,/card_px: 17\b/)
  assert.doesNotMatch(rs,/var\(--|color-mix|NaN|undefined/)
})

test('a Rust consumer compiles and uses the exported module without Cargo', {
  skip: !process.env.CI && spawnSync('rustc', ['-V'], { windowsHide:true }).status !== 0 && 'rustc is required on CI'
}, () => {
  writeFileSync(join(out,'harbor.rs'), exportDesign(saved,'rs'))
  writeFileSync(join(out,'dusk.rs'), exportDesign({...defaults,mode:'dark'},'rs'))
  writeFileSync(join(out,'main.rs'), `
#[allow(dead_code)] mod harbor;
#[allow(dead_code)] mod dusk;
fn main() {
    let design = harbor::DESIGN;
    assert_eq!(design.kind, "serein.design");
    assert_eq!(design.version, 1);
    assert_eq!(design.spacing.row_px, 42);
    assert_eq!(design.radius.control_px, 8);
    assert_eq!(design.typography.body_line_height, 1.5);
    assert_eq!(design.typography.fonts[2], "Microsoft YaHei UI");
    let day = design.resolve(false, false);
    assert_eq!(day.colors.accent.to_be_bytes(), [39,85,145,255]);
    assert_eq!(day.motion.duration_ms, 180);
    assert!(day.shadow.is_empty());
    let night = design.resolve(true, true);
    assert_eq!(night.colors.accent, 0xFED876FF);
    assert_eq!(night.motion.duration_ms, 0);
    assert_eq!(night.motion.soft_ms, 0);
    let fixed = dusk::DESIGN.resolve(false, false);
    assert!(fixed.dark);
    assert_eq!(fixed.shadow[0].blur_px, 24);
    assert_eq!(fixed.shadow[0].color, 0x00000022);
}`)
  const exe=join(out,process.platform==='win32'?'consumer.exe':'consumer')
  const opts={cwd:out,windowsHide:true,stdio:'inherit'}
  execFileSync('rustc',['--edition=2021','-D','warnings','main.rs','-o',exe],opts)
  execFileSync(exe,[],opts)
})

test('independent CSS follows both OS preferences and explicit scheme, including all ten palettes', async () => {
  const {chromium}=await import('playwright')
  const browser=await chromium.launch({headless:true,...(process.platform==='win32'?{channel:'msedge'}:{})})
  try {
    const page=await browser.newPage()
    await page.setContent('<style></style><div style="background:var(--serein-accent);border-radius:var(--serein-card-radius);transition-property:opacity;transition-duration:var(--serein-transition-time)"></div>')
    const style=async d=>page.locator('style').evaluate((el,css)=>el.textContent=css,exportDesign(d,'css'))
    const actual=()=>page.locator('div').evaluate(el=>{
      const c=getComputedStyle(el)
      return [c.backgroundColor,c.borderRadius,c.transitionDuration]
    })
    await style(saved)
    await page.emulateMedia({colorScheme:'light',reducedMotion:'no-preference'})
    assert.deepEqual(await actual(),['rgb(39, 85, 145)','17px','0.18s'])
    await page.emulateMedia({colorScheme:'dark',reducedMotion:'reduce'})
    assert.deepEqual(await actual(),['rgb(254, 216, 118)','17px','0s'])
    await page.evaluate(()=>document.documentElement.dataset.scheme='light')
    assert.deepEqual(await actual(),['rgb(39, 85, 145)','17px','0s'])
    await page.evaluate(()=>delete document.documentElement.dataset.scheme)
    for(const {id:theme} of themes){
      const d={...defaults,theme}
      await style(d)
      for(const scheme of ['light','dark']){
        await page.emulateMedia({colorScheme:scheme})
        const val=await page.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue('--serein-accent').trim())
        assert.equal(val,variables(d,scheme==='dark')['--accent'])
      }
    }
  } finally { await browser.close() }
})
