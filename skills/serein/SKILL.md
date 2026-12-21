---
name: serein
description: 使用本机 Serein 套件创建 Electron + React + Astryx 桌面应用，在已有 React 工程接入 Serein 组件，或检查、升级及回退已锁定的 Serein 版本。用于用户指定 Serein 的项目和已有 Serein 工程。
---

# Serein

先读目标项目的约定与 `package.json`。以下 `$tool` 指本技能所在目录内的 `scripts/serein.mjs`，用实际绝对路径调用。所有命令从目标工作区执行。套件自带模板、组件归档和依赖锁，可在没有原仓库与聊天历史时使用。

## 选择入口

- 新项目先执行 `node "$tool" version`，用空目录创建。已有目录有内容时保留文件，选择新子目录或按接入流程处理。
- 已有 `package.json.serein` 的项目先执行 `node "$tool" inspect "<目录>"`，沿用该项目的版本和品牌。只有用户要求升级或回退才切换。见[版本维护](references/maintenance.md)。
- 已有普通 React 项目按[组件接入](references/react.md)合并需要的包。无需添加 Electron。
- 用户只要求设计讨论时，按实际请求回答，不创建项目。

## 创建项目

```powershell
node "$tool" create "./Lumen" --name "Lumen" --id lumen --layout sidebar --theme sunset
Set-Location -LiteralPath "./Lumen"
pnpm install --frozen-lockfile
pnpm build
pnpm start
```

把示例名称、唯一稳定的英文标识和目录换成目标产品。标识用于偏好和单实例隔离。使用 Node 22.12+ 和 pnpm 11.25.0。选项按需求组合。

| 用途 | 选项 |
| --- | --- |
| 多页应用、列表和详情、小工具、数据看板、对话布局 | `--layout sidebar`、`split`、`compact`、`dashboard`、`conversation` |
| 落日、海洋、松石、鸢尾、夜幕 | `--theme sunset`、`ocean`、`turquoise`、`iris`、`nocturne` |
| 可选能力 | `--no-settings`、`--no-commands`、`--locale en`、`--icon "<方形 PNG>"` |
| 托盘 | 默认无。Windows 的 `--tray` 在设置里开放开关，初始关闭。 |
| 普通网页 | `--target react`，启动用 `pnpm dev` |

新建后把 `src/workspace.tsx` 的本地清单换成用户要做的业务。先看[布局与 API](references/ui.md)。保留现有窗口适配、主题和交互，按需调整 `project.json`。不把开发工具、个人素材或真实用户数据带进产品。

## 交付范围

开发套件的私人商业使用说明位于已安装技能的 `references/private-use.md`。新项目也带有 `SEREIN-LICENSE.md`。保留随成品交付的第三方声明，交付应用时不要附上私有开发套件和用户配置。

## 验收

实际运行后检查用户要求的核心动作、错误恢复、切换明暗和最小尺寸。变更偏好时验证重开。涉及文件操作时先用临时样本，说明预览、确认和实际写入的区别。桌面实例与测试偏好隔离。只在构建成功时交付可运行入口，区分已验证的系统与未验证平台。需要 Windows 便携目录、离线处理或交接说明时读[版本维护](references/maintenance.md)。
