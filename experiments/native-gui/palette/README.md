# 色笺 · Serein Palette

这是一款用于验证 Rust 组件复用的小工具。选择色板中的颜色，在右侧查看文字在该背景下的效果，点击「复制色值」即可复制大写 HEX 值。

## 试用

在 Windows 11 x64 上解压，运行 `serein-palette.exe`。需要支持 OpenGL 的显卡驱动。色板仅在本次运行中保留，关闭窗口后会恢复五种初始颜色。要保留自选色，请在关闭前复制色值。

- 点击「潮汐」，用上下方向键切换颜色。预览、HEX 和 RGB 会同步更新。
- 点击「添加颜色」，输入 `#B96491` 或 `b96491`。按 Enter 添加，再次添加相同的颜色会定位到已有色块。
- 输入不完整的色值，检查错误提示及输入焦点。按 Esc 取消后，焦点回到「添加颜色」。
- 缩小窗口，查看当前选中色块和复制按钮。明暗及减少动效跟随 Windows。

## 独立构建

在装有 Rust 和 Windows MSVC 工具链的开发环境中，将 `palette` 与 `serein-native` 两个目录并排放置。进入 `palette`，运行以下命令。

```powershell
cargo test --locked
cargo run --release --locked
```

首次构建需要下载 Cargo 依赖。源码中的设计参数已经导出，运行程序无需 Node、浏览器、WebView 或拾光的数据文件。应用只声明一项直接依赖 `serein-native`。它自行处理色板数据、HEX 校验、预览与复制。
