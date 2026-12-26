# 拾光 · Serein Native Lab

这是独立的 Windows 11 x64 可行性样例。它用 Rust 直接绘制界面，复用 Serein 1.3 的设计导出，保留系统标题栏。它不会安装服务、替换 Atelier 或修改模板。当前没有正式的原生 GUI 适配包。

## 试用

解压到一个可写的独立目录，运行 `serein-native-lab.exe`。需要支持 OpenGL 的显卡驱动。测试数据存入程序旁的 `profile`，可以用 `--data-dir <目录>` 指定其他位置。请用模拟事项测试，避免两个实例同时编辑同一目录。

- 按 Ctrl+N，输入一条中文事项。第一次回车选词时不应意外保存。确认候选词后，再按回车添加。
- 按 ↓ 进入清单，↑ 和 ↓ 在同一列移动。按 F2 全选名称并改名，按回车保存或按 Esc 返回。通过铅笔按钮也可以编辑。长标题可悬停查看全文。
- 点击事项切换完成状态。删除后，在顶部点击「撤销」或按 Ctrl+Z 可恢复最近删除的一条，支持连续撤销。撤销记录只在本次运行中保留。
- 用鼠标点击后不会留下键盘焦点框。用 Tab 和 Shift+Tab 移动时显示焦点框，打开弹窗时在弹窗内循环。编辑中按 Esc 可检查草稿保护，默认保留输入。
- 按 Ctrl+, 打开设置，查看「落日 · 标准」和「海洋 · 紧凑」的颜色与行距预览。选择后窗口图标与清单同步更新，明暗跟随系统。关闭再打开，核对数据和偏好。
- 尝试缩放、贴靠、最小化和从任务栏恢复，留意文本和焦点。只用系统窗口外框，未尝试透明窗口模拟 18 px 外圆角。

## 实验边界

主样例使用 egui、eframe、Glow 和 AccessKit。备用 Iced 样例只作为输入与自动化树的比较对象。两者都使用系统字体，不加载 WebView。控件由 Rust 绘制，未承诺与 Astryx 逐像素相同。设计值来自落日和海洋的 Rust 导出，当前取第一层阴影。系统减少动画、中文候选框和不同显卡仍需在具体环境核验。

在源仓库中，从根目录运行 `pnpm --filter @serein/browser-check install --frozen-lockfile --ignore-scripts` 和 `node experiments/native-gui/export-design.mjs --check`，验证导出未改动。进入 `experiments/native-gui` 后运行以下命令。

```powershell
cargo test --release --locked
cargo build --release --locked --target x86_64-pc-windows-msvc --bin serein-native-lab
node portable.mjs
cargo run --release --locked --no-default-features --features iced --bin serein-iced-check -- --data-dir target/iced-profile
```

`target/preview` 仅包含主样例及说明和许可。可选的 `--probe` 会额外写入 `progress.json`，用于观察页面、计数和焦点状态，不记录事项内容。性能对比时关闭该选项，预先载入同样的 100 条事项，分别记录完整进程树和分发体积。请将窗口出现与可操作时间分开汇报。
