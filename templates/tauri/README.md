# Tauri + Rust 桌面工程

在 Windows 11 x64 运行。准备 Node.js 24、pnpm 11.25.0、Rust 的 x64 MSVC 工具链、Visual Studio C++ 桌面构建工具、Windows SDK 与 WebView2。参阅 [Tauri 开发环境](https://v2.tauri.app/start/prerequisites/#windows)。

```powershell
pnpm install --frozen-lockfile
pnpm build
pnpm start
```

- 用 `pnpm build:ui` 单独检查前端。`pnpm build` 还会通过 Cargo 编译原生程序。首次构建需要联网取得依赖。
- 在 `src/workspace.tsx` 修改业务界面。从 `src/platform.ts` 调用 `src-tauri/src/main.rs` 的 `app_info` 是一个完整示例。自定义命令在同一个 `generate_handler!` 中注册。不要直接修改依赖包。
- 主题和功能开关见 `project.json`。图标使用 `public/app.png`。名称要与 `package.json`、`index.html` 和 `src-tauri/tauri.conf.json` 同步。不同应用使用不同的稳定标识。
- `pnpm portable` 输出到 `release/`。复制完整文件夹，包括第三方声明。目标电脑需有 WebView2。再次打包前移走同名成品目录或提升产品版本。
- 提交项目时保留 `vendor/`、pnpm 工作区配置、pnpm 和 Cargo 锁文件及许可文件，忽略 `target/` 和 `node_modules/`。
