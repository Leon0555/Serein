# 一份主题，多种界面

**Serein 2.7.0 · 主题预设 v2 · 设计值 v1**　[组件手册](components.md)　·　[工作台和模板](reuse.md)　·　[路线图](roadmap.md)

在 Atelier 的「工作台」调整主题、明暗、密度、圆角、阴影与动效，再到「实时预览 → 格式」选择交付文件。要带走自定义配色，先在「主题编辑」保存并应用到工作台。预览、复制和导出都使用当前已应用的设计。

## 选择文件

| 使用场景 | 工作台选项 | 交给项目的内容 |
| --- | --- | --- |
| 留给自己或同事接着调 | 主题预设 JSON | `serein.theme` v2，可回导。支持旧的 v1 预设 |
| 网页或现有样式表 | CSS 变量 | `--serein-*` 变量，支持跟随系统、明确指定明暗和减少动效 |
| 有自己的解析器 | 设计值 JSON | `*.tokens.json`，`serein.design` v1，含两套完整颜色与尺寸 |
| TypeScript 项目 | TypeScript | 独立的 `design`、`SereinDesign` 和 `resolveDesign` |
| Rust 项目 | Rust | 独立的 `DESIGN`、结构体与 `resolve`，无需额外 crate |

预设记录用户选择，设计值保存应用选择后的具体结果。**再次编辑请保留主题预设 JSON。** 设计值文件仅供消费，Atelier 不会把它覆盖到当前主题。选择不同的系统明暗或减少动效偏好不会改写原预设。

## 试一次「海洋」

在工作台选「海洋」和「跟随系统」。同一主题浅色强调色为 `#1A60BD`，深色为 `#80B7FF`。下列三种使用方式都不需要安装 Serein。

### CSS

引入导出的样式表后即可使用。根元素上的 `data-scheme="light"` 或 `data-scheme="dark"` 可以固定明暗，移除该属性后恢复预设的模式。系统要求减少动效时，两种过渡时长都归零。

```css
.settings {
  font: var(--serein-body-size) / var(--serein-line-height) var(--serein-font);
  color: var(--serein-ink);
  background: var(--serein-elevated);
  padding: var(--serein-padding);
  border: 1px solid var(--serein-stroke);
  border-radius: var(--serein-card-radius);
  box-shadow: var(--serein-shadow);
  transition: background-color var(--serein-transition-time) var(--serein-curve);
}
.settings:focus-within { outline: 2px solid var(--serein-accent); }
```

原有 `--serein-card-radius`、`--serein-row-height` 等变量名继续使用。无后缀颜色会随模式变化，旧的 `-dark` 颜色始终取深色值。Serein 自带 UI 仍通过 `SereinProvider` 设置内部变量。

### TypeScript

把文件命名为 `ocean.ts`。以下函数在调用时读取环境偏好。动态跟随系统时，在相应媒体查询的 `change` 事件中重新调用即可。

```ts
import { resolveDesign } from './ocean'

function applyTheme(element: HTMLElement) {
  const dark = matchMedia('(prefers-color-scheme: dark)').matches
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
  const theme = resolveDesign(dark, reduce)
  element.style.color = theme.colors.accent
  element.style.borderRadius = theme.radius.controlPx + 'px'
  element.style.transitionDuration = theme.motion.durationMs + 'ms'
}
```

### Rust

把 `serein_ocean.rs` 放在 `main.rs` 旁边。颜色使用 `0xRRGGBBAA`。宿主传入系统深色和减少动效两个布尔值。固定明暗优先于系统明暗，减少动效优先于主题的动效偏好。

```rust
mod serein_ocean;
use serein_ocean::DESIGN;

fn main() {
    let appearance = DESIGN.resolve(true, false);
    let rgba = appearance.colors.accent.to_be_bytes();
    println!("Accent {rgba:?}, radius {} px", DESIGN.radius.card_px);
}
```

Rust 文件提供渲染所需的设计值。布局、字体回退、系统缩放和绘制由目标界面负责。Tauri 模板仍使用 React 和 WebView2。[Serein Native](../native/gallery/README.md#试用设计预览)可直接打开工作台导出的「设计值 JSON」。在工作台修改设计并覆盖导出后，按 `Ctrl + R` 重新载入。应用也能用 `serein_native::Design::from_json` 解析同样的文件。

## 在代码中生成

```ts
import { decodeTheme, designTokens, exportDesign } from '@serein/tokens'

export function prepare(source: string) {
  const result = decodeTheme(source)
  if (!result.ok) throw new Error(result.issue)
  const d = result.value
  return {
    tokens: designTokens(d),
    css: exportDesign(d, 'css'),
    typescript: exportDesign(d, 'ts'),
    rust: exportDesign(d, 'rs'),
  }
}
```

`exportDesign(d, 'json')` 返回可编辑预设，`exportDesign(d, 'tokens')` 返回已解析的设计值 JSON。以本地文件为输入时，先检查预设不超过 32 KB。导出内容仅来自校验后的设计参数。项目图标、工作台语言、窗口位置、项目品牌覆盖和动效实验室的独立弹簧配方都不会写入。

## 设计值约定

读取设计值 JSON 时先确认 `kind === 'serein.design'` 和 `version === 1`。应用版本与文件版本独立。

| 字段 | 含义 |
| --- | --- |
| `theme`、`mode`、`density` | 主题标识、明暗偏好和密度 |
| `colors.light`、`colors.dark` | 每套 19 种语义色。六位颜色为不透明 sRGB，八位颜色的最后两位为透明度 |
| `typography` | 正文与等宽字体回退顺序、字号、无单位行高和字重 |
| `spacing`、`radius` | 以逻辑像素为单位，字段以 `Px` 结尾。窗口圆角提供设计参考，实际窗口跟随宿主 |
| `shadow` | 卡片开关与明暗两套阴影层，依次记录偏移量、模糊半径、颜色 |
| `motion` | 档位、标准和短过渡时长（毫秒）、三次贝塞尔曲线的四个参数 |

安装仓库依赖后用 `pnpm test:design` 检查旧预设、独立 TypeScript、浏览器与 Rust。Windows CI 强制编译并执行 Rust 消费程序。本地没有 `rustc` 时会明确跳过这一项。
