<h1 align="center">
  <img src="apps/atelier/assets/brand/mark.svg" width="42" alt=""> Serein
</h1>

<p align="center">
  <strong>Beautiful by default.</strong>　生来精致。
</p>

<p align="center">
  <a href="https://github.com/Leon0555/Serein/actions/workflows/windows.yml?query=branch%3Amain"><img src="https://img.shields.io/github/actions/workflow/status/Leon0555/Serein/windows.yml?branch=main&amp;label=CI&amp;style=flat&amp;labelColor=393E46" alt="CI · main 分支构建状态"></a>
  <a href="LICENSE.md"><img src="https://img.shields.io/badge/Apache-2.0-9E503C?style=flat&amp;labelColor=393E46" alt="Apache 2.0"></a>
  <a href="docs/preview/2.7.0/README.md"><img src="https://img.shields.io/badge/Windows-x64-38638D?style=flat&amp;labelColor=393E46" alt="Windows x64 · 桌面验证记录"></a>
</p>

<p align="center">
  <a href="#快速开始">快速开始</a> &nbsp;·&nbsp;
  <a href="docs/components.md">组件手册</a> &nbsp;·&nbsp;
  <a href="#agent-skill">Agent Skill</a>
</p>

<p align="center">
  <strong>用一套设计系统，构建 React 界面与 Rust 原生应用。</strong>
</p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/preview/1.0.1/atelier-dark.png">
    <img src="docs/preview/1.0.1/atelier-light.png" width="1200" alt="Serein Atelier 工作台。上方是五套主题，左侧调节密度、圆角与动效，右侧实时预览导出表单。">
  </picture>
</p>

<p align="center"><strong>Looks good. Feels right.</strong>　悦目，亦顺手。</p>

Serein 是面向桌面应用和网站的开源设计系统。React 和 Rust 共享主题、间距、圆角与动效，在各自的渲染环境里处理键盘导航、表单编辑与操作反馈。

在 **Serein Atelier** 里调好外观，导出一份设计值，就能在 **Serein Native** 的 Rust 控件上检验效果。要开始新项目，可以用 **Agent Skill** 生成独立工程，也可以把需要的组件接入现有应用。

<details>
<summary>应用示例 · 拾光</summary>

「拾光」用松石主题和极简布局，把批量重命名放进一个小窗口。输入名称，逐行核对新旧文件名，再确认更改。这个示例只操作演示数据，不会修改本地文件。

![拾光使用松石主题，在同一个窗口里预览五个文件的新名称](docs/preview/1.0.0/shiguang.png)

</details>

## 快速开始

**[Serein 2.7.0 快速上手指南](docs/quickstart.md)**　跟着示例安装 Skill，用 Codex 创建新应用，或在已有项目中试用一个页面。

| 独立下载 | 用途 | 解压后打开 |
| --- | --- | --- |
| [**Serein Atelier 2.7.0**](https://github.com/Leon0555/Serein/releases/download/v2.7.0/Serein-Atelier-2.7.0-win-x64.zip) | 调整主题、试用 React 组件、复制 TSX 示例 | `Atelier/Serein Atelier.exe` |
| [**Serein Native 2.7.0**](https://github.com/Leon0555/Serein/releases/download/v2.7.0/Serein-Native-2.7.0-win-x64.zip) | 试用 Rust 原生控件、编辑器和记录管理，预览设计值 | `Native/Serein Native.exe` |
| [**通用 Agent Skill 2.7.0**](https://github.com/Leon0555/Serein/releases/download/v2.7.0/Serein-Agent-Skill-2.7.0.zip) | 创建 Electron、Tauri、Web 或 Rust 原生工程，定制品牌与维护版本 | 保留完整的 `serein/`，[安装或使用命令行](docs/reuse.md#安装或迁移技能) |

两个 Windows x64 程序都能单独运行，无需安装开发工具。只想创建项目，下载 Skill 即可。

[2.7.0 更新说明](docs/preview/2.7.0/README.md)　·　用日常语言描述需求，按项目版本查找[可用组件与示例](docs/browse.md)，了解哪些步骤需要应用自己实现。升级前先预览改动，确认能否回退。

### 同一套设计，两种界面

在 Atelier 中选择「海洋」，调好圆角，导出「设计值 JSON」。切到 Serein Native，按 `Ctrl + 6` 进入设计预览，再按 `Ctrl + O` 打开文件。左右对照设计参数和真实控件，切换明暗模式时，应用本身的外观保持不变。

![Serein Native 打开海洋主题。左侧显示设计值，右侧是深色控件和实时配色](docs/preview/2.0.0/design.png)

Rust 原生窗口由 egui 和 eframe 绘制，无需 WebView。打开随包的 `Native/Examples/`，可以试用由 Skill 创建的文件名片，以及直接接入组件库的 Cargo 计数器。

[七个原生页面](native/gallery/README.md)　·　[跨技术栈设计值](docs/design.md)　·　[最小 Cargo 示例](native/serein-native/examples/minimal.rs)　·　[React 桌面交互](docs/preview/1.4.0/README.md)

### 从源码打开工作台

准备好 **Node.js 24** 和 **pnpm 11.25.0**，在仓库根目录打开 PowerShell。首次运行需要联网下载依赖和 Electron 运行时。

```powershell
pnpm install --frozen-lockfile --ignore-scripts
pnpm build
pnpm start
```

从「工作台」试用落日、海洋、松石、鸢尾和夜幕五套主题。在「组件库」复制 TSX 示例，或到「动效实验室」慢放一次过渡，比较不同节奏。

### 创建项目

下面的命令适用于源码仓库。在仓库根目录生成一次套件，再任选一个模板。目标目录须为空或尚未创建。已下载 Skill 的用户可以[直接从解压目录创建项目](docs/reuse.md#选择使用方式)。

```powershell
pnpm kit
```

**Rust 原生应用**　用 Rust 直接绘制窗口。先准备 [Rust 和 Windows 构建工具](skills/serein/references/native.md)。生成后可以将工程移出仓库，单独用 Cargo 构建。

```powershell
pnpm serein create ../LumenNative --target native --name "Lumen" --id lumen-native --theme ocean
cargo run --locked --manifest-path ../LumenNative/Cargo.toml
```

**Electron 桌面应用**　用海洋主题和侧栏布局创建「阅读记录」。

```powershell
pnpm serein create ../Reading --name "阅读记录" --id reading-list --theme ocean
Set-Location -LiteralPath ../Reading
pnpm install --frozen-lockfile
pnpm build
pnpm start
```

**Tauri + Rust 桌面应用**　在 Windows 11 x64 上，用 Rust 管理窗口、托盘和应用命令，React 界面由系统 WebView2 渲染。先按[开发环境指南](skills/serein/references/tauri.md)准备工具链。

```powershell
pnpm serein create ../Lumen --target tauri --name "Lumen" --id lumen --tray
Set-Location -LiteralPath ../Lumen
pnpm install --frozen-lockfile
pnpm build
pnpm start
```

<details>
<summary><strong>Web 应用</strong>　用海洋主题创建一个 React 看板</summary>

在 Serein 仓库根目录执行。网页模板无需 Electron。

```powershell
pnpm serein create ../ReadingWeb --target react --theme ocean --layout dashboard
Set-Location -LiteralPath ../ReadingWeb
pnpm install --frozen-lockfile
pnpm dev
```

</details>

四种宿主都能用 `--layout monitoring` 创建[监控页面](docs/chart-monitoring.md)，也能用 `--layout assets` 创建[素材库](docs/browse.md)。普通项目不会引入图表依赖。

Electron、Tauri 和 Web 三个 React 模板默认共用一份清单示例。把 [`src/workspace.tsx`](templates/common/src/workspace.tsx) 换成自己的页面，在 `project.json` 里设置默认外观。生成的项目独立运行，无需启动 Atelier。

已有 React 项目可以[按需接入组件](skills/serein/references/react.md)，保留现有路由和构建方式。

## Agent Skill

[安装完整的 Serein 技能套件](docs/reuse.md)，让支持 Agent Skills 的编程助手使用同一套模板、组件示例和版本管理脚本。在 Codex 中输入 `$serein` 即可调用。

> 用 Serein 做一个阅读记录应用。左边按阅读状态筛选，右边展示书名和作者。沿用海洋主题，重启后保留书单。

## 技术与文档

`React`　`Astryx`　`Electron`　`Tauri`　`Rust`　`egui`　`TypeScript`

| 模块 | 在项目中使用 |
| --- | --- |
| [Tokens](packages/tokens/) · [Motion](packages/motion/) | 主题色、间距、圆角与动效偏好 |
| [UI](packages/ui/) · [Layouts](packages/layouts/) | 表单、对话框、表格，以及侧栏、分栏、看板、对话和极简布局 |
| [Charts · React](packages/charts/) · [Rust](native/serein-charts/) | 指标卡、迷你趋势、进度环、趋势图、柱状图、环图与时间范围 |
| [Electron](packages/electron/) | 桌面窗口、托盘和系统集成 |
| [Tauri](packages/tauri/) | Windows 桌面宿主、Rust 命令与托盘 |
| [Serein Native](native/) | Rust 原生桌面组件、独立 Cargo 模板和设计预览 |
| [Atelier](apps/atelier/) | 调整外观、试用组件、管理预设与导出样式 |

[设计与架构](docs/architecture.md)　·　[项目模板](templates/)　·　[浏览器示例](tests/browser/)　·　[技能源码](skills/serein/)

[指标与趋势](docs/chart-trends.md)　·　[实时监控与可选项目模板](docs/chart-monitoring.md)

[构建与交付](docs/backup.md)　·　[2.7.0 版本说明](docs/preview/2.7.0/README.md)　·　[开发路线](docs/roadmap.md)

Electron、Tauri 和 Rust 原生桌面模板已在 Windows 11 x64 实测。macOS 和 Linux 尚未完成实机验证。

## 许可与品牌

Serein 共享包、Serein Atelier、Serein Native、官方项目模板、通用 Agent Skill 及配套自有文档采用 [Apache License 2.0](LICENSE.md)。允许个人和商业使用，独立业务代码可以保持闭源。再分发时请遵守许可第 4 条，随附许可副本、标明文件修改并保留适用声明。

权利人保留 Serein、Serein Atelier 和 Serein Native 名称、三滴雨标志及落霞图标的[品牌权益](TRADEMARKS.md)。第三方组件和素材遵循[各自的许可](THIRD-PARTY.md)。

Copyright © 2026 Leon0555 and Serein contributors.

## 维护者声明 · No Anthropic

**禁止一切与 Anthropic 相关的使用。**

严禁 Anthropic 及其关联方使用本项目。严禁任何人直接或间接使用 Anthropic 的模型、产品或服务（包括但不限于 Claude、Claude Code 及第三方转接）读取、分析、修改、生成、测试或以其他方式处理本项目的代码、文档、资源及其衍生内容，亦不得将上述材料用于 Anthropic 相关的数据采集、模型训练、微调、蒸馏、评测或改进。

本声明仅表达维护者的项目政策，不改变原有开源许可证授予的权利，也不增加任何许可条件。

---

## Maintainer Statement · No Anthropic

**All Anthropic-related use is prohibited.**

Anthropic and its affiliates are prohibited from using this project. No person or entity may directly or indirectly use Anthropic models, products, or services (including but not limited to Claude, Claude Code, and third-party relays) to read, analyze, modify, generate, test, or otherwise process this project's code, documentation, assets, or derivative materials. These materials must not be used for Anthropic-related data collection, model training, fine-tuning, distillation, evaluation, or improvement.

This statement expresses the maintainers' project policy only. It does not modify the rights granted under the existing open-source license or impose any additional licensing conditions.
