# Serein Native

**Beautiful by default.**　生来精致。

**2.3.0**　给 Windows 11 x64 的 Rust 应用一套可以直接组合的控件。用普通 Cargo 工程接入，也可以让通用 Skill 创建独立项目。Atelier 的设计值在实际原生控件上预览。

[下载 Windows 稳定版 2.3.0](https://github.com/Leon0555/Serein/releases/download/v2.3.0/Serein-Native-2.3.0-win-x64.zip)　·　[试用指南](gallery/README.md)　·　[接入 Rust 工程](serein-native/README.md)　·　[组件用例](gallery/src/examples.rs)　·　[编辑器源码](gallery/src/editor.rs)　·　[记录管理源码](gallery/src/manager.rs)

## 交给下一个项目

| 从哪里开始 | 入口 |
|---|---|
| 已有 Rust 应用 | [接入库](serein-native/README.md)和[最小窗口](serein-native/examples/minimal.rs)。可只使用设计值，或直接接入 egui 组件 |
| 新建 Rust 原生应用 | [原生 Skill 指南](../skills/serein/references/native.md)。[下载通用 Skill](https://github.com/Leon0555/Serein/releases/download/v2.3.0/Serein-Agent-Skill-2.3.0.zip)，选择 `--target native` |
| 素材库 | 按 `Ctrl + 7` 打开[素材库](../docs/browse.md)，试用目录、路径、分页、可搜索多选和时间选择器。用 `Ctrl + K` 搜索并执行命令 |
| 比较指标与服务 | 按 `Ctrl + 8` 查看[趋势](../docs/chart-trends.md)，按 `Ctrl + 9` 进入[实时监控](../docs/chart-monitoring.md)。新项目可选择 `--layout monitoring` |
| 比较外观 | [设计预览](gallery/README.md#试用设计预览)。在 Atelier 导出设计值 JSON，按 `Ctrl + 6` 在原生控件中检查 |

从仓库根目录试用最小窗口及文件名片。前一个命令读入导出的海洋配色，后一个启动原生模板。

```powershell
cargo run --manifest-path native/Cargo.toml -p serein-native --example minimal --locked -- native/serein-native/tests/atelier.tokens.json
cargo run --manifest-path templates/native/Cargo.toml --locked
```

## 在 Windows 11 x64 运行

使用 Rust 稳定工具链与 Visual Studio C++ 构建工具。在仓库根目录执行下列命令。运行预览无需 Node、浏览器或 WebView。

```powershell
cargo run --locked --manifest-path native/Cargo.toml -p serein-gallery
cargo test --locked --manifest-path native/Cargo.toml --workspace
```

- **设计预览**　按 `Ctrl + 6` 打开。可在同一页对照两种明暗模式，配色和圆角来自设计文件。
- **记录管理**　按 `Ctrl + 5` 打开。按名称、项目、分类或日期筛选 180 条示例记录，调整列宽、查看详情、批量归档和连续撤销。重新打开程序即可恢复样本。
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

## 构建便携版

安装以上构建依赖后执行以下命令，输出在 `native/target/portable/Native`。打包脚本写入应用图标与版本，并收集第三方声明和字体许可。

```powershell
cargo build --locked --release --manifest-path native/Cargo.toml -p serein-gallery
node native/portable.mjs
```

检查独立接入时，先执行 `pnpm kit` 和 `pnpm test:kit`，再运行 `node tests/kit/cargo.mjs --release`。此项使用已缓存的 Rust 依赖，在临时目录分别构建普通工程和移动过的生成工程。传入 `--fresh` 可使用全新编译目录。Windows CI 将独立示例和设计文件放进便携版的 `Examples/`，另行打包通用 Skill。

共享库不包含 Atelier 的品牌图形或业务数据。预览程序单独引用品牌及主题插画，使用时请遵守[品牌说明](../TRADEMARKS.md)。现有 Electron、Tauri 和 Web 项目保持原来的运行方式。
