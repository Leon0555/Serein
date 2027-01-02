# 用 Serein 开始下一个项目

[项目首页](../README.md)　·　[快速上手](quickstart.md)　·　[组件用法](components.md)　·　[2.7.0 更新说明](preview/2.7.0/README.md)　·　[使用许可](../LICENSE.md)

## 选一个入口

| 我想做的事 | 最少需要什么 |
| --- | --- |
| 看控件、调整外观、比较两种方案 | 打开 Serein Atelier。可以[导出设计参数](design.md)、复制代码。 |
| 新建 React 桌面或网页项目 | 完整的 Serein 套件、Node.js 和 pnpm。可以使用支持 Agent Skills 的工具，也能直接运行脚本。 |
| 从可筛选的目录页开始 | 用 2.7.0 套件创建[素材库](browse.md)项目。选择 `--layout assets`，在 `src/library.json` 替换示例数据 |
| 创建数据看板 | 选择 `--layout monitoring`，从[监控示例](chart-monitoring.md)开始。已有项目先用 `inspect` 核对是否带有图表依赖 |
| 用 Rust 直接绘制窗口 | 选 [Serein Native](../native/README.md)。新建工程用通用 Skill 的 `--target native`，已有项目可直接依赖 Cargo 本地源码 |
| 新建带 Rust 后端的桌面应用 | 使用 [Tauri 模板](../skills/serein/references/tauri.md)，准备 Windows x64 开发环境。 |
| 在现有 React 页面使用控件 | 参考[三个包的接入示例](../skills/serein/references/react.md)。保留原路由、脚本和依赖，按需添加布局。 |
| 把成品带到另一台 Windows 电脑 | 复制完整程序目录，保留运行时和第三方声明。无需携带技能、仓库凭据和开发环境。 |

### 最快的用法

打开目标工程的新对话，给出名称、用户要完成的动作和关键限制。界面细节可以留给框架。下面是一句可直接使用的请求。

> 用 Serein 做一个「阅读记录」桌面应用。用海洋主题、侧栏布局。能录入书名、按阅读状态筛选，重启后保留记录。先做本地版，保留设置，关闭托盘。

模板提供窗口、主题、布局、偏好和清单示例。后续由开发者或编程助手写入这个应用的业务逻辑。Atelier 不需要一起运行。

## 安装或迁移技能

[维护者声明 · No Anthropic](../README.md#维护者声明--no-anthropic)　维护者禁止一切与 Anthropic 相关的使用。该声明不改变 [Apache 2.0](../LICENSE.md) 授予的权利，也不增加许可条件。

### 取得完整套件

**[下载通用 Agent Skill 2.7.0](https://github.com/Leon0555/Serein/releases/download/v2.7.0/Serein-Agent-Skill-2.7.0.zip)**　内含独立脚本、Electron、Tauri、React 网页和 Rust 原生四套模板，以及本地组件归档和原生库源码。无需安装 Atelier。

建议使用 Node.js 24 和 pnpm 11.25.0。完整解压后，在能看到 `serein/` 文件夹的位置运行 `node ./serein/scripts/serein.mjs version`，应显示 `2.7.0`。要构建 Tauri 应用，请先准备 [Rust 与 Windows 构建工具](../skills/serein/references/tauri.md)。

**从源码构建**　在 Serein 仓库根目录运行 `pnpm kit`。从下列命令输出的路径取得整个 `serein/` 文件夹。

~~~sh
node -p "require('node:path').resolve(require('./.cache/serein-kit.json').folder)"
~~~

请保留 `SKILL.md`、`scripts/`、`assets/`、`references/`、许可和品牌说明。源码目录 `skills/serein/` 本身没有打包后的模板和组件。安装前检查是否已有同名技能，保留本地改动，不要覆盖旧套件。

### 选择使用方式

| 入口 | 如何开始 |
| --- | --- |
| 支持 [Agent Skills](https://agentskills.io/specification) 的工具 | 按工具文档导入整个 `serein/`，或放进其技能搜索目录。选择 `serein`，用自然语言说明目标。工具须能读取本地资源并调用 Node.js 才能直接创建项目。 |
| [Codex](https://developers.openai.com/codex/skills/) | 个人安装可用 `$HOME/.agents/skills/serein/`，项目安装可用 `.agents/skills/serein/`。输入 `$serein` 调用。已有安装能用就保留原路径，避免重复注册。 |
| 只用命令行 | 使用绝对路径执行 `node "<套件目录>/scripts/serein.mjs" version`。不需要安装任何 AI 工具。 |

`agents/openai.yaml` 仅提供 Codex 的显示名称、简述与示例提示。公共流程不依赖它。其他工具如何发现和调用技能，以各自的说明为准。

在 PowerShell 中，下面的 `$tool` 指向套件内的命令行入口。将第一行换成实际路径，再切换到新产品的父目录。

~~~powershell
$kit = '<完整 serein 目录的绝对路径>'
$tool = (Resolve-Path (Join-Path $kit 'scripts/serein.mjs')).Path
node "$tool" version
~~~

选择稳定的小写英文标识，后续可以更改展示名称。桌面模板按标识分隔偏好和单实例。两个独立产品应使用不同标识。

## 在已有项目里找组件

使用 2.7.0 套件时，先查询当前工程。以下命令只读取工程信息。2.3.0 套件沿用原来的参数。

```powershell
node "$tool" components "加一页带开关的设置，改动自动保存，失败后能重试" --project . --brief
node "$tool" components "记录管理" --project . --brief
node "$tool" components "分栏" --project . --json
```

确认目标与版本后，核对组件和示例各自的可用状态。开关、设置卡片与自动保存可用同一份设置示例。后续查询只需读一次文件。示例将第一次写入模拟为失败，保存结果只存在当前窗口。详情见[组件索引](browse.md)。

## 手动创建桌面项目

命令未指定宿主时使用 Electron。需要 Rust 后端时用 `--target tauri`，参阅 [Tauri 环境和调用示例](../skills/serein/references/tauri.md)。以下是 Electron 的步骤。

已验证 Node.js 24、pnpm 11.25.0。首次构建通常需要联网下载公共依赖与 Electron 运行时。从个人开发目录运行，避开其他应用的工作区。指定不存在或空的目标目录。

~~~powershell
node "$tool" create "./Reading" --name "阅读记录" --id reading-list --theme ocean --layout sidebar
Set-Location -LiteralPath "./Reading"
pnpm install --frozen-lockfile
pnpm build
pnpm start
~~~

| 位置 | 何时修改 |
| --- | --- |
| `project.json` | 改默认主题、语言、布局和功能开关。已保存的用户偏好仍然优先。 |
| `src/workspace.tsx` | 将清单示例换成产品自己的页面、操作和数据。 |
| `public/app.png` | 替换窗口与应用图标。创建时也可以通过 `--icon` 指定方形 PNG。 |
| `vendor/`、`package.json`、两个 pnpm YAML 文件 | 一起保留。锁定的本地归档使使用者能脱离框架仓库安装。 |

用 `--target react` 生成普通网页项目，构建后使用 `pnpm dev`。主题、布局、托盘等选择详见[模板选项](../skills/serein/SKILL.md)与[布局接口](../skills/serein/references/ui.md)。

## 原生 Rust 工程

安装 [Rust 与 Windows 构建工具](../skills/serein/references/native.md)。`$tool` 指向解压后的 `serein/scripts/serein.mjs`。执行 `node "$tool" version --target native` 可核对原生组件库版本。

```powershell
node "$tool" create "./LumenNative" --target native --name "Lumen" --id lumen-native --theme ocean
node "$tool" inspect "./LumenNative"
cargo run --locked --manifest-path ./LumenNative/Cargo.toml
```

生成工程内有版本化 Rust 源码和独立 `Cargo.lock`。应用的构建与运行无需工作台或 JS 环境。既有工程接入、兼容升级和回退见[原生说明](../skills/serein/references/native.md)。

## 检查品牌和预览变更

以下命令从 **2.6.0** 起提供。把 `$tool` 指向解压后的 `serein/scripts/serein.mjs`。进入现有模板工程后按需运行。

~~~powershell
node "$tool" brand .
node "$tool" brand . --name "清川" --theme ocean --icon "./logo.png" --dry-run
node "$tool" upgrade . --dry-run
node "$tool" rollback . --dry-run
~~~

`brand .` 检查显示名、默认主题和图标。提供要改的参数并确认文件范围后，去掉 `--dry-run` 才会写入。应用 ID 和已保存的用户偏好保持原值。四种新工程都能在创建时用 `--icon` 指定方形 PNG。旧版 Rust 工程需要[合并图标入口](../skills/serein/references/native.md#窗口与应用图标)。

升级前看版本、依赖、改动文件和回退记录。查看结构化结果时附加 `--json`。出现冲突请保留定制，按[维护说明](../skills/serein/references/maintenance.md)逐项处理。示例与检查点见[2.6.0 使用示例](preview/2.6.0/README.md)。

## 升级、回退与交付

以下命令适用于三类 React 工程。Rust 原生工程使用 [Cargo 版本维护流程](../skills/serein/references/native.md#升级和回退)。

安装新技能不会改变已有项目。进入由模板生成的项目，先运行 `node "$tool" inspect .`，核对框架版本和工作区修改，再决定是否更新。保留源代码快照。下列命令只用于主动升级。

~~~powershell
node "$tool" upgrade .
pnpm install --frozen-lockfile
pnpm build
~~~

重新打开应用，检查数据、偏好与关键操作。需要回到上次切换前的依赖时执行 `node "$tool" rollback .`，再执行上面的安装和构建两行。保留 `.serein/` 中的还原点和旧归档。1.0.0 的原版构建脚本随升级更新，定制文件保留并提示手动合并。回退不撤销业务代码，也不能恢复业务数据。定制的工作区配置、本地路径依赖和手动接入的页面请按[维护指南](../skills/serein/references/maintenance.md)单独处理。

Windows x64 桌面工程用 `pnpm portable` 生成 `release/` 下的版本目录。同名输出不会被覆盖。整个目录需一起携带。从 1.0.1 起，Electron 模板把 `public/app.png` 写入 exe。产品名、应用版本和说明分别取自 `productName`、`version` 和 `description`，程序未签名。Tauri 模板使用系统 WebView2，产品名取自 `tauri.conf.json`，产品版本取自 `package.json`。通用模板默认使用 Windows 用户目录保存偏好。「拾光」为了随身携带，单独改用程序旁边的 `profile/`，请放在可写目录。自己用过的配置、测试数据与浏览缓存不随软件分发。

## 维护框架

在 Serein 仓库中运行 `pnpm kit`，从 `.cache/serein-kit.json` 的 `folder` 取得可独立安装的目录。更新共享包后，核对版本及内容，再用 `pnpm kit --refresh-locks` 重新锁定模板依赖。日常构建用原锁文件。校验运行 `pnpm test:kit`。独立交付前再检查现有产品约定、第三方声明、素材、代码和分发授权。
