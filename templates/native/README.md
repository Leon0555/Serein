# Rust 原生起步项目

这是一个独立的 Windows 11 x64 Cargo 工程。准备 Rust 稳定工具链、Visual Studio C++ 构建工具与 Windows SDK 后，在工程目录运行以下命令。

```powershell
cargo test --locked
cargo run --locked
```

## 试用文件名片

用 `Ctrl + O` 选择文件。修改显示名称，再用 `Ctrl + Enter` 复制。只有选中「附上完整路径」时才会带上路径。取消选择会保留当前草稿。示例仅使用文件名和路径，文件内容不会被读取。

## 开始你的项目

| 入口 | 作用 |
|---|---|
| `project.json` | 窗口名称和初始主题。经典系列可选 `sunset`、`ocean`、`turquoise`、`iris`、`nocturne`、`mist`。深邃系列可选 `jade`、`vermilion`、`lavender`、`stellar`。已有用户偏好优先。 |
| `public/app.png`、`build.rs` | 将自己的方形 PNG 编译成窗口与 Windows EXE 图标。MSVC 需要 Windows SDK 的 `rc.exe`，GNU 需要 `windres` |
| `src/main.rs` | 窗口、主题、快捷键与可替换的 `Card` 示例 |
| `src/host.rs` | 明暗偏好保存在 `%LOCALAPPDATA%\<Cargo 包名>\mode.json`，文件名和输入内容不会写入偏好 |
| `src/tests.rs` | 取消选择、复制和偏好恢复的可执行示例 |

保留 `Cargo.lock` 和本地库。Skill 生成的工程还需提交 `serein.lock` 与 `vendor/` 下的版本化源码。在套件里用 `brand .` 核对品牌。先用 `upgrade . --dry-run` 或 `rollback . --dry-run` 预览框架变更，确认后去掉 `--dry-run`。应用版本由自己的 `Cargo.toml` 管理。

第一次构建可能需要联网获取第三方 Rust 依赖。缓存准备好后可使用 `cargo build --release --locked --offline`。分发时按产品实际依赖附带 Serein 许可和相关第三方声明，使用自己的品牌。
