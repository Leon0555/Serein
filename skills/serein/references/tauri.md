# 在 Windows 上创建 Tauri + Rust 应用

以下步骤面向 Windows 11 x64 上的 Serein 2.7.0。React 和 Astryx 负责页面，Rust 负责命令、窗口和托盘，系统 WebView2 负责渲染。Atelier 可继续独立使用。

新项目可选 `--layout assets` 创建[素材库](tasks/assets.md)，或用 `--layout monitoring` 创建[监控页面](monitoring.md)。已有项目先运行 `inspect` 确认版本和可选依赖，保留原来的 Rust 命令和窗口设置。

## 建立工程

准备 Node.js 24、pnpm 11.25.0、稳定版 Rust（`x86_64-pc-windows-msvc`）、Visual Studio C++ 桌面构建工具、Windows SDK 和 WebView2。见 [Tauri Windows 环境指南](https://v2.tauri.app/start/prerequisites/#windows)。模板直接调用 Cargo，无需额外安装全局 Tauri CLI。

将 `<tool>` 换为独立套件中 `scripts/serein.mjs` 的路径。目标目录应为空。已经生成了工程时，直接从安装依赖开始。

```powershell
node "<tool>" create ./Lumen --target tauri --id lumen --name "Lumen" --tray
node "<tool>" inspect ./Lumen
Set-Location -LiteralPath ./Lumen
pnpm install --frozen-lockfile
pnpm build
pnpm start
```

- 首次构建要取得 npm 和 crates.io 依赖。生成工程时已附上两份锁文件。`pnpm build:ui` 单独检查 TypeScript 并生成网页资源，完整桌面体验从 EXE 打开。
- 共享工程时保留 `vendor/`、`pnpm-workspace.yaml`、`pnpm-lock.yaml`、`src-tauri/Cargo.lock` 及许可声明，无需携带 Serein 仓库、Atelier 或生成目录。
- 在项目目录执行 `pnpm portable`，把 `release/` 下生成的应用目录交给使用者。保留 EXE、`SEREIN-LICENSE.md`、`THIRD-PARTY.md` 和 `RUST-NOTICES.txt`。运行端使用系统 WebView2，无需 Node、Rust 或 Electron。同名成品目录不会被覆盖，重新打包前请先移走旧版。

## 修改自己的产品

| 位置 | 用途 |
| --- | --- |
| `project.json`、`public/app.png` | 显示名称、起始主题、布局、功能开关和方形应用图标 |
| `src/workspace.tsx` | 替换清单示例，编写业务界面 |
| `src-tauri/src/main.rs` | 应用自己的 Rust 命令和注册入口 |
| `src/platform.ts` | 前端调用 Rust 并接入共用窗口偏好 |
| `src-tauri/tauri.conf.json` | 窗口初始尺寸、原生标题、稳定应用标识和打包资源 |

从 `app_info` 看一条完整调用。Rust 返回应用标识和版本，界面用标识隔离窗口偏好。新增命令时在同一个 `tauri::generate_handler!` 中注册，再由 `@serein/tauri` 导出的 `invoke` 调用。始终在 Rust 端核对参数和访问范围。默认只加载本地资源，不开放通用文件、Shell 或网络插件。

`--id` 用于生成稳定的 `identifier`，不同产品应使用不同标识。改名时同步更新 `project.json`、`package.json`、`index.html` 和原生标题，保留标识可继续使用原偏好。产品版本来自 `package.json`。Rust 包版本由应用自行维护。

## 验证和升级

用 `--tray` 创建后，从「设置 → 窗口」打开托盘，选择「收至托盘」。关闭窗口，再从图标或第二次启动恢复。关闭托盘开关后，关闭主窗口应退出。未使用 `--tray` 时不会显示无效选项。

`inspect` 检查 Serein 套件及其归档，不替代 Rust 编译或本机运行。升级和回退都会沿用原宿主，保留业务命令、Cargo 清单与依赖锁。若原项目使用 Electron，先创建独立 Tauri 工程评估移植工作，不要手动改 `serein.target`。
