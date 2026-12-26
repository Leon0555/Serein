# Serein Native

**Beautiful by default.**　生来精致。

用 Rust 构建 Windows 桌面工具。应用管理数据与命令，组件库管理外观和交互。**2.0.0-alpha.2** 开发预览展示两种常用界面。外观设置页让改动即时生效，记录编辑器则在用户确认保存前保留草稿。两种界面共用同一套主题、密度、圆角、动效和阴影。

[试用指南](gallery/README.md)　·　[接入 Rust 工程](serein-native/README.md)　·　[组件用例](gallery/src/examples.rs)　·　[编辑器源码](gallery/src/editor.rs)

## 在 Windows 11 x64 运行

使用 Rust 稳定工具链与 Visual Studio C++ 构建工具。在仓库根目录执行下列命令。运行预览无需 Node、浏览器或 WebView。

```powershell
cargo run --locked --manifest-path native/Cargo.toml -p serein-gallery
cargo test --locked --manifest-path native/Cargo.toml --workspace
```

- **创建与编辑**　按 `Ctrl + 4` 打开。试用列表与详情双栏、搜索选择、中文录入、时长校验、未保存确认与撤销。切到「状态反馈」可体验加载、失败和恢复。
- **外观设置**　改变密度后再切换主题，其他设置应保持原值。单独的偏好文件支持连续编辑、关闭时写入和失败重试。
- **基础组件**　比较按钮和选择控件的普通、聚焦、禁用及加载状态。用 Tab 切换焦点，方向键修改选项。
- **颜色与排版**　查看计算后的颜色与文字样式。点击色块复制当前色号。

## 更新设计值

设计源位于 [packages/tokens](../packages/tokens/src)。Rust 库自带[生成的数据](serein-native/src/catalog.rs)。修改设计源后，在仓库根目录用 Node 24 和项目锁定的 pnpm 重新生成并核对。

```powershell
pnpm install --frozen-lockfile --ignore-scripts
node native/export-design.mjs
node native/export-design.mjs --check
pnpm test:design
```

只检查现有数据时跳过生成命令。Windows CI 用同样的检查发现未同步的设计改动。

## 构建便携预览

安装以上构建依赖后执行以下命令，输出在 `native/target/preview`。打包脚本写入应用图标与版本，并收集第三方声明和字体许可。

```powershell
cargo build --locked --release --manifest-path native/Cargo.toml -p serein-gallery
node native/portable.mjs
```

共享库不包含 Atelier 的品牌图形或业务数据。预览程序单独引用品牌及主题插画，使用时请遵守[品牌说明](../TRADEMARKS.md)。现有 Electron、Tauri 和 Web 项目保持原来的运行方式。
