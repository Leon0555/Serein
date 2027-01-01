# 桌面项目

使用 Node 22.12+、pnpm 11.25.0。首次在此目录执行 `pnpm install --frozen-lockfile`、`pnpm build` 和 `pnpm start`。渲染页面有修改时重新构建。首次运行需要准备 Electron 二进制文件。

- 在 `src/workspace.tsx` 接入业务。默认清单的记录只保存在当前应用的本地存储。
- `project.json` 管理名称、布局、默认语言和主题、功能开关。清单模板可选 sidebar、split、compact、dashboard、conversation。创建时选用的 assets 是独立素材库页面。托盘只在 Windows 的设置中按需启用。关闭托盘时随主窗口退出。
- `public/app.png` 控制应用内、窗口与 Windows 便携版 exe 图标。建议使用 256 px 或更大的方形 PNG。同步修改 `package.json` 的 productName 和 HTML 标题。name 决定稳定的用户数据目录，发布应用后保留此值。
- `vendor/` 的本地归档、依赖清单和 pnpm 两份 YAML 一起保留。框架版本记录在 package.json 的 serein 字段，和应用版本分开。升级后需要重新冻结安装、构建和检查。
- Windows x64 运行 `pnpm portable`，将生成的版本目录整体复制到目标电脑即可使用。运行时无需 pnpm 或开发仓库。现有输出目录会受到保护。文件属性采用本项目的 productName、description 和 version。保留第三方声明。便携目录随附 Serein 的许可原文。请为自己的应用更换名称和图标。

## 主进程依赖

主进程的 JavaScript 运行依赖应在 `dependencies` 声明，并在 `electron/` 内用字面量导入，例如 `require('包名')`。便携打包会复制使用到的包、已安装的传递依赖及其数据和许可文件。请在项目外试运行成品，并核对新增依赖的许可和再分发范围。

动态模块名、原生扩展、外部链接和自定义构建请使用专用打包方案。脚本遇到无法安全收集的依赖会中止，避免发出不完整的成品。

主进程从 `electron/main.cjs` 追踪静态引用的脚本和 JSON。通过文件路径读取的额外资源须在 `package.json` 明列，例如 `"sereinRuntimeFiles": ["electron/preload.cjs", "electron/data/labels.json"]`。仅接受 `electron/` 下的具体文件，隐藏文件、链接和通配符均不支持。便携版清单保留应用名、版本、入口、模块类型及 `serein` 的 `target`、`version`、`charts`。其他开发配置不随包分发。升级已定制的主进程时，先核对所需资源，再在工程目录之外试运行。

## Serein 框架许可

随附的 Serein 组件与模板采用 Apache 2.0，见项目根目录 SEREIN-LICENSE.md。你可以为独立业务代码选择其他许可。请在再分发时标明对框架文件的修改并保留适用声明。

维护者政策禁止直接或间接使用 Claude Code 读取、使用或处理 Serein 材料及其衍生部分。该政策不增加 Apache 2.0 的许可条件。
