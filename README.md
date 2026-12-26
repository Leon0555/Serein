<h1 align="center">
  <img src="apps/atelier/assets/brand/mark.svg" width="42" alt=""> Serein
</h1>

<p align="center">
  <strong>Beautiful by default.</strong>　生来精致。
</p>

<p align="center">
  <a href="https://github.com/Leon0555/Serein/actions/workflows/windows.yml?query=branch%3Amain"><img src="https://img.shields.io/github/actions/workflow/status/Leon0555/Serein/windows.yml?branch=main&amp;label=CI&amp;style=flat&amp;labelColor=393E46" alt="CI · main 分支构建状态"></a>
  <a href="LICENSE.md"><img src="https://img.shields.io/badge/Apache-2.0-9E503C?style=flat&amp;labelColor=393E46" alt="Apache 2.0"></a>
  <a href="docs/preview/1.4.0/README.md"><img src="https://img.shields.io/badge/Windows-x64-38638D?style=flat&amp;labelColor=393E46" alt="Windows x64 · 桌面验证记录"></a>
</p>

<p align="center">
  <a href="#快速开始">快速开始</a> &nbsp;·&nbsp;
  <a href="docs/components.md">组件手册</a> &nbsp;·&nbsp;
  <a href="#agent-skill">Agent Skill</a>
</p>

<p align="center">
  <strong>用一套 React 设计系统构建桌面应用和网站。</strong>
</p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/preview/1.0.1/atelier-dark.png">
    <img src="docs/preview/1.0.1/atelier-light.png" width="1200" alt="Serein Atelier 工作台。上方是五套主题，左侧调节密度、圆角与动效，右侧实时预览导出表单。">
  </picture>
</p>

<p align="center"><strong>Looks good. Feels right.</strong>　悦目，亦顺手。</p>

同一套组件，既能组成轻巧的文件工具，也能搭出多栏的数据看板。每个产品都可以有自己的配色、布局和品牌，键盘导航、焦点管理和动效偏好则由框架统一处理。

**Serein Atelier** 是配套的可视化设计工作台。你可以用真实组件验证设计，再用官方模板或 **Agent Skill** 创建独立应用。已有的 React 项目也能按需引入组件，保留原有的代码与构建方式。

<details>
<summary>应用示例 · 拾光</summary>

「拾光」用松石主题和极简布局，把批量重命名放进一个小窗口。输入名称，逐行核对新旧文件名，再确认更改。这个示例只操作演示数据，不会修改本地文件。

![拾光使用松石主题，在同一个窗口里预览五个文件的新名称](docs/preview/1.0.0/shiguang.png)

</details>

## 快速开始

**[下载 Atelier 桌面版](https://github.com/Leon0555/Serein/releases/download/v1.4.0/Serein-Atelier-1.4.0-win-x64.zip)**　Windows x64 · 解压后运行 `Atelier/Serein Atelier.exe`，无需安装开发工具。

**[下载通用 Agent Skill](https://github.com/Leon0555/Serein/releases/download/v1.4.0/Serein-Agent-Skill-1.4.0.zip)**　内含 Electron、Tauri + Rust 和 React 网页三套模板，可独立使用。解压后保留完整的 `serein/` 文件夹，参阅[安装指南](docs/reuse.md#安装或迁移技能)。

### 1.4.0 · 从一条记录到一组操作

在表格里筛选项目，打开详情抽屉核对文件，再批量归档。即使需要撤销，也能留在原来的位置继续工作。

这次新增[管理记录、筛选记录、组合表单、确认与撤销](docs/components.md#组件库里可以直接试什么)四个示例。你可以在 Atelier 里操作，也可以把示例实际运行的 TSX 复制到自己的项目中。

<details>
<summary>查看日期范围与可搜索选择器</summary>

![在 Atelier 里筛选日期和分类，同时查看运行中的 TSX](docs/preview/1.4.0/selector.png)

[查看表格、行菜单与详情抽屉](docs/preview/1.4.0/README.md)

</details>

在 Atelier 调好主题后，导出 CSS、TypeScript 或 Rust，让网页和桌面应用共享配色、排版、圆角与动效。保留主题预设 JSON 可以继续编辑，其他渲染器也可以直接读取设计值 JSON。

[跨技术栈设计值](docs/design.md)　·　[组件与示例](docs/components.md)

### 2.0 · Rust 原生开发预览

[原生组件与试用说明](native/README.md)　·　[最小 Cargo 示例](native/serein-native/examples/minimal.rs)　·　[项目接入](skills/serein/references/native.md)

原生窗口直接使用 Rust 和 egui 绘制。在原生预览窗口打开 Atelier 导出的「设计值 JSON」，检查主题、密度和圆角。用本分支构建的通用 Skill 可以选择 `--target native`。上方 1.4.0 的下载包保持原样。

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

三个模板共用一份清单示例。把 [`src/workspace.tsx`](templates/common/src/workspace.tsx) 换成自己的页面，在 `project.json` 里设置默认外观。生成的项目独立运行，无需启动 Atelier。

已有 React 项目可以[按需接入组件](skills/serein/references/react.md)，保留现有路由和构建方式。

## Agent Skill

[安装完整的 Serein 技能套件](docs/reuse.md)，让支持 Agent Skills 的编程助手使用同一套模板、组件示例和版本管理脚本。在 Codex 中输入 `$serein` 即可调用。

> 用 Serein 做一个阅读记录应用。左边按阅读状态筛选，右边展示书名和作者。沿用海洋主题，重启后保留书单。

## 技术与文档

`React`　`Astryx`　`Electron`　`Tauri`　`Rust`　`TypeScript`

| 模块 | 在项目中使用 |
| --- | --- |
| [Tokens](packages/tokens/) · [Motion](packages/motion/) | 主题色、间距、圆角与动效偏好 |
| [UI](packages/ui/) · [Layouts](packages/layouts/) | 表单、对话框、表格，以及侧栏、分栏、看板、对话和极简布局 |
| [Electron](packages/electron/) | 桌面窗口、托盘和系统集成 |
| [Tauri](packages/tauri/) | Windows 桌面宿主、Rust 命令与托盘 |
| [Serein Native](native/) | Rust 原生桌面组件与独立 Cargo 模板，开发预览 |
| [Atelier](apps/atelier/) | 调整外观、试用组件、管理预设与导出样式 |

[设计与架构](docs/architecture.md)　·　[项目模板](templates/)　·　[浏览器示例](tests/browser/)　·　[技能源码](skills/serein/)

[构建与交付](docs/backup.md)　·　[1.4.0 验收记录](docs/preview/1.4.0/README.md)　·　[开发路线](docs/roadmap.md)

Electron 与 Tauri 桌面模板已在 Windows 11 x64 实测。macOS 和 Linux 尚未完成实机验证。

## 许可与品牌

Serein 共享包、Serein Atelier、官方项目模板、通用 Agent Skill 及配套自有文档采用 [Apache License 2.0](LICENSE.md)。允许个人和商业使用，独立业务代码可以保持闭源。再分发时请遵守许可第 4 条，随附许可副本、标明文件修改并保留适用声明。

权利人保留 Serein 和 Serein Atelier 名称、三滴雨标志及落霞图标的[品牌权益](TRADEMARKS.md)。第三方组件和素材遵循[各自的许可](THIRD-PARTY.md)。

Copyright © 2026 Leon0555 and Serein contributors.

> **维护者政策 · No Claude Code**
>
> 严禁直接或间接使用 Claude Code 读取、索引、分析、修改、生成、测试或以其他方式处理 Serein 的代码、文档、设计资源、模板、技能及含有这些材料的衍生部分。请勿通过插件、代理、脚本或自动化流程将这些材料作为输入或上下文提供给 Claude Code。
>
> The maintainers prohibit direct or indirect use of Claude Code with Serein materials. This policy does not modify the Apache License 2.0 or add conditions to it.
>
> 本声明表达维护者的项目政策，不改变 [Apache 2.0](LICENSE.md) 授予的权利，也不增加许可条件。
