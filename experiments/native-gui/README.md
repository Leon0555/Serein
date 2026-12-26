# 拾光 · Serein Native Lab

这是独立的 Windows 11 x64 可行性样例。它用 Rust 直接绘制界面，复用 Serein 1.3 的设计导出，保留系统标题栏。它不会安装服务、替换 Atelier 或修改模板。当前没有正式的原生 GUI 适配包。

## 试用

解压到一个可写的独立目录，运行 `serein-native-lab.exe`。需要支持 OpenGL 的显卡驱动。测试数据存入程序旁的 `profile`，可以用 `--data-dir <目录>` 指定其他位置。请用模拟事项测试，避免两个实例同时编辑同一目录。

- 按 Ctrl+N，输入一条中文事项。第一次回车选词时不应意外保存。确认候选词后，再按回车添加。
- 按 ↓ 进入清单，↑ 和 ↓ 在同一列移动。按 F2 全选名称并改名，按回车保存或按 Esc 返回。通过铅笔按钮也可以编辑。长标题可悬停查看全文。
- 点击事项时，勾号、删除线和顶部进度环同步变化。删除后，在顶部点击「撤销」或按 Ctrl+Z 可恢复最近删除的一条，支持连续撤销。撤销记录只在本次运行中保留。
- 用鼠标点击后不会留下键盘焦点框。用 Tab 和 Shift+Tab 移动时显示焦点框，打开弹窗时在弹窗内循环。编辑中按 Esc 可检查草稿保护，默认保留输入。
- 按 Ctrl+, 打开设置，查看「落日 · 标准」和「海洋 · 紧凑」的颜色与行距预览。选择后，标题栏、窗口图标和清单同步更新，明暗跟随系统。关闭再打开，核对数据和偏好。
- 尝试缩放、贴靠、最小化和从任务栏恢复。窗口保留 Windows 原生标题栏、圆角和阴影。系统开启高对比度时，标题栏沿用系统颜色。
- 将指针移入「添加」再移开，留意按下和松开时的反馈。若 Windows 已关闭动画，勾选和按钮状态会立即切换。

## 同一套组件，两个应用

拾光与配色工具「色笺」共用 `serein-native`。拾光使用复选行、编辑和删除按钮，色笺使用带色块的单选行。两者共用窗口外观、字体、按钮、动效、列表、输入框和对话框。事项存储、快捷键、草稿保护和配色逻辑分别保留在各自应用中。

源码中的 `serein-native/README.md` 提供接入示例，`palette/README.md` 说明如何单独构建色笺。两个程序分别打包，独立运行。Windows CI 会将色笺与组件库复制到独立目录，仅使用色笺自己的锁文件测试和构建。

## 实验边界

主样例使用 egui、eframe、Glow 和 AccessKit。备用 Iced 样例只作为输入与自动化树的比较对象。两者都使用系统字体，不加载 WebView。控件由 Rust 绘制，未承诺与 Astryx 逐像素相同。设计值来自落日和海洋的 Rust 导出，卡片取第一层阴影。

主样例优先使用本机的 Segoe UI 和 Microsoft YaHei UI，缺字时保留系统回退。应用不会分发这两套字体。标题、正文、辅助文字分别使用独立的字号。微交互采用预设的缓动曲线，动画只影响绘制，数据保存和键盘操作无需等待。系统动画偏好只读，具体字体、中文输入候选框和图形表现仍受本机环境影响。

在源仓库中，从根目录运行 `pnpm --filter @serein/browser-check install --frozen-lockfile --ignore-scripts` 和 `node experiments/native-gui/export-design.mjs --check`，验证导出未改动。进入 `experiments/native-gui` 后运行以下命令。

```powershell
cargo test --release --locked
cargo build --release --locked --target x86_64-pc-windows-msvc --bin serein-native-lab
node portable.mjs
cargo run --release --locked --no-default-features --features iced --bin serein-iced-check -- --data-dir target/iced-profile
```

`target/preview` 仅包含主样例及说明和许可。可选的 `--probe` 会额外写入 `progress.json`，用于观察页面、计数和焦点状态，不记录事项内容。性能对比时关闭该选项，预先载入同样的 100 条事项，分别记录完整进程树和分发体积。请将窗口出现与可操作时间分开汇报。
