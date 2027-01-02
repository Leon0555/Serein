<h1 align="center">
  <img src="apps/atelier/assets/brand/mark.svg" width="42" alt=""> Serein
</h1>

<p align="center">
  <strong>Beautiful by default.</strong>　生来精致。
</p>

<p align="center">
  为 React 与 Rust 原生应用打造的开源设计系统。<br>
  描述界面需求，AI Agent 帮你匹配组件与示例。
</p>

<p align="center">
  <a href="https://github.com/Leon0555/Serein/actions/workflows/windows.yml?query=branch%3Amain"><img height="18" src="https://img.shields.io/github/actions/workflow/status/Leon0555/Serein/windows.yml?branch=main&amp;label=CI&amp;style=flat&amp;labelColor=393E46" alt="CI · main 分支构建状态"></a>
  <a href="LICENSE.md"><img height="18" src="https://img.shields.io/badge/Apache-2.0-9E503C?style=flat&amp;labelColor=393E46" alt="Apache 2.0"></a>
  <a href="docs/preview/2.7.0/README.md"><img height="18" src="https://img.shields.io/badge/Windows-x64-38638D?style=flat&amp;labelColor=393E46" alt="Windows x64 · 桌面验证记录"></a>
  <a href="docs/components.md"><img height="18" src="https://img.shields.io/badge/React-393E46.svg?logo=react&amp;logoColor=61DAFB" alt="React 组件与接入指南"></a>
  <a href="native/serein-native/README.md"><img height="18" src="https://img.shields.io/badge/Rust-393E46.svg?logo=rust&amp;logoColor=FFB08A" alt="Rust 原生组件与接入指南"></a>
</p>

<p align="center">
  <a href="docs/quickstart.md"><strong>快速上手</strong></a> &nbsp;·&nbsp;
  <a href="#快速开始">下载</a> &nbsp;·&nbsp;
  <a href="#主题与布局">主题</a> &nbsp;·&nbsp;
  <a href="docs/browse.md">组件</a> &nbsp;·&nbsp;
  <a href="#agent-skill">Agent Skill</a>
</p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/preview/2.7.0/atelier-dark.png">
    <img src="docs/preview/2.7.0/atelier-light.png" width="1200" alt="Serein Atelier 2.7.0 工作台，选择主题、调整界面密度与圆角，并实时预览表单">
  </picture>
</p>

<p align="center"><strong>Looks good. Feels right.</strong>　悦目，亦顺手。</p>

Serein 把应用中反复用到的界面和交互做成可复用的组件与页面模板。你可以从一个设置页开始，也可以直接搭建带有目录筛选、批量操作和撤销功能的素材库。

在 **Atelier** 里试用组件、调整外观，导出设计值。React 和 Rust 原生界面共享配色、间距、圆角与动效规则，各自使用熟悉的技术栈。交付的应用可以独立运行。

## 快速开始

**[快速上手指南](docs/quickstart.md)**　安装 Skill，用 Codex 新建应用，或先在已有项目里试用一个页面。

| 下载 2.7.0 | 适合谁 | 解压后打开 |
| --- | --- | --- |
| [**通用 Agent Skill**](https://github.com/Leon0555/Serein/releases/download/v2.7.0/Serein-Agent-Skill-2.7.0.zip) | 在新项目或已有工程中使用 Serein | 保留完整的 `serein/`，[安装或使用命令行](docs/reuse.md#安装或迁移技能) |
| [**Serein Atelier**](https://github.com/Leon0555/Serein/releases/download/v2.7.0/Serein-Atelier-2.7.0-win-x64.zip) | 试用 React 组件，编辑主题，复制 TSX 示例 | `Atelier/Serein Atelier.exe` |
| [**Serein Native**](https://github.com/Leon0555/Serein/releases/download/v2.7.0/Serein-Native-2.7.0-win-x64.zip) | 体验 Rust 原生控件，预览同一套设计值 | `Native/Serein Native.exe` |

开发项目只需下载 Skill 并准备对应工具链。两个演示应用均可在 Windows 11 x64 上独立运行。[版本说明](docs/preview/2.7.0/README.md) · [全部下载](https://github.com/Leon0555/Serein/releases/tag/v2.7.0)

### 选择技术栈

| 目标 | 界面与运行方式 | 从这里开始 |
| --- | --- | --- |
| Electron | React 桌面应用，自带 Chromium | [创建桌面项目](docs/reuse.md#手动创建桌面项目) |
| Tauri | React 界面、Rust 后端，使用系统 WebView2 | [准备 Windows 环境](skills/serein/references/tauri.md) |
| Web | 浏览器中运行 React，保留已有路由和构建方式 | [接入现有页面](skills/serein/references/react.md) |
| Rust 原生 | egui 与 eframe 直接绘制窗口，无需 WebView | [新建或接入 Cargo 工程](skills/serein/references/native.md) |

<details>
<summary><strong>对照 React 和 Rust 的外观</strong> · 查看 Serein Native 实拍</summary>

在 Atelier 导出「设计值 JSON」，打开 Serein Native，按 `Ctrl + 6` 进入设计预览，再按 `Ctrl + O` 载入文件。[查看原生演示与快捷键](native/gallery/README.md)

![Serein Native 2.7.0 的外观设置，落日主题与深色模式](docs/preview/2.7.0/native.png)

</details>

## 主题与布局

![经典系列：落日、海洋、松石、鸢尾、夜幕、雾影。深邃系列：宝石、橙光、紫霭、星海。](docs/preview/2.7.0/themes.png)

**经典**系列的侧栏随界面切换明暗。**深邃**系列始终保留深色侧栏，内容区仍可选浅色、深色或跟随系统。窗口布局单独设置，换主题时保留原有布局。

| 悬浮侧栏 · 海洋 | 沉浸侧栏 · 雾影 |
| :---: | :---: |
| [![海洋主题下的素材目录与文件筛选](docs/preview/2.7.0/floating.png)](docs/preview/2.7.0/floating.png) | [![雾影深色模式下的指标与趋势](docs/preview/2.7.0/flush.png)](docs/preview/2.7.0/flush.png) |
| **流动凹槽 · 宝石** | **嵌入式内容区 · 紫霭** |
| [![宝石主题下的主题编辑器与配色对照](docs/preview/2.7.0/groove.png)](docs/preview/2.7.0/groove.png) | [![紫霭主题下的组件试用和代码示例](docs/preview/2.7.0/inset.png)](docs/preview/2.7.0/inset.png) |

[主题与参数](docs/preview/2.6.3/README.md)　·　[跨端设计值](docs/design.md)　·　[交互准则](docs/interaction-principles.md)

## Agent Skill

在 Codex 中输入 `$serein`，或在支持 Agent Skills 的工具中选择 Serein。描述用户要完成的任务，Skill 会按项目的技术栈和版本查找可复用的组件、示例与接入说明。

> 用 Serein 给现有项目加一个监控页。可以暂停趋势图、调整刷新间隔和告警阈值，重启后保留设置。先告诉我哪些功能可以复用，哪些需要自己实现。

这个例子里，可以组合趋势图和数值输入控件。采样何时暂停、告警何时触发、设置保存到哪里，由应用决定。也可以用命令行[在本地查询](docs/components.md#从一个任务找到组件)。

[文件批处理](skills/serein/references/tasks/files.md)　·　[本地素材库](skills/serein/references/tasks/assets.md)　·　[实时监控](skills/serein/references/tasks/monitoring.md)　·　[项目升级与回退](docs/reuse.md#升级回退与交付)

## 技术与文档

| 想了解什么 | 文档与源码 |
| --- | --- |
| 组件与布局 | [React 组件手册](docs/components.md) · [Rust 原生组件](native/serein-native/README.md) · [组件索引](docs/browse.md) |
| 图表与数据 | [指标与趋势](docs/chart-trends.md) · [监控模板](docs/chart-monitoring.md) · [React 图表](packages/charts/) · [Rust 图表](native/serein-charts/) |
| 设计与实现 | [架构](docs/architecture.md) · [设计变量](packages/tokens/) · [动效](packages/motion/) · [UI](packages/ui/) · [布局](packages/layouts/) |
| 开发与维护 | [模板](templates/) · [Skill 源码](skills/serein/) · [构建与交付](docs/backup.md) · [路线图](docs/roadmap.md) |

<details>
<summary><strong>从源码构建工作台和示例项目</strong></summary>

### 从源码打开工作台

准备好 **Node.js 24** 和 **pnpm 11.25.0**，在仓库根目录打开 PowerShell。首次运行需要联网下载依赖和 Electron 运行时。

```powershell
pnpm install --frozen-lockfile --ignore-scripts
pnpm build
pnpm start
```

### 创建项目

在仓库根目录生成一次套件。以下命令任选一组，从仓库根目录运行。目标目录须为空或尚未创建。已下载 Skill 的用户可以[直接从解压目录创建项目](docs/reuse.md#选择使用方式)。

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

**Web 应用**　用海洋主题创建一个 React 看板。

在 Serein 仓库根目录执行。网页模板无需 Electron。

```powershell
pnpm serein create ../ReadingWeb --target react --theme ocean --layout dashboard
Set-Location -LiteralPath ../ReadingWeb
pnpm install --frozen-lockfile
pnpm dev
```

四种宿主都能用 `--layout monitoring` 创建[监控页面](docs/chart-monitoring.md)，也能用 `--layout assets` 创建[素材库](docs/browse.md)。普通项目不会引入图表依赖。

Electron、Tauri 和 Web 三个 React 模板默认共用一份清单示例。把 [`src/workspace.tsx`](templates/common/src/workspace.tsx) 换成自己的页面，在 `project.json` 里设置默认外观。生成的项目独立运行，无需启动 Atelier。

已有 React 项目可以[按需接入组件](skills/serein/references/react.md)，保留现有路由和构建方式。

</details>

<details>
<summary><strong>独立应用示例 · 拾光</strong></summary>

用松石主题和极简布局，在一个窗口里预览批量重命名的结果。示例只操作演示数据。

![拾光使用松石主题，预览五个文件的新名称](docs/preview/1.0.0/shiguang.png)

</details>

桌面模板已在 Windows 11 x64 实测。macOS 和 Linux 尚未完成实机验证。

## 致谢

感谢 [Astryx](https://github.com/meta/astryx) 提供 React 组件基础，[egui](https://github.com/emilk/egui) 提供 Rust 原生界面框架，以及 [Apache ECharts](https://github.com/apache/echarts) 和 [egui_plot](https://crates.io/crates/egui_plot) 提供图表能力。完整清单见[第三方声明](THIRD-PARTY.md)。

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
