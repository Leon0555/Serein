# 素材库 · Rust 原生项目

在 Windows 11 x64 准备 Rust 稳定工具链、Visual Studio C++ 构建工具和 Windows SDK。进入工程执行 `cargo run --locked`。首次编译可能需要联网取得依赖。

## 接入数据

打开「设计 → Serein → 品牌」，翻到第 3 页，再切到「归档 → 品牌」。示例从 `src/library.json` 编译进程序，不会扫描磁盘。修改数据后重新编译。

- 在 `src/assets.rs` 更换目录、记录和初始目录 ID。树中每个节点的 ID 必须全局唯一，文件的 `folder` 指向目录 ID。
- `AssetLibrary` 跨帧持有选中目录与页码。用 `navigate` 跳转，`current` 返回当前目录，`Pagination::new` 设置每页条数。
- `src/main.rs` 负责窗口和明暗模式，`project.json` 指定名称与初始主题。`src/host.rs` 将明暗偏好写入当前用户的本地应用数据目录。

## 筛选与快捷操作

选中 PNG 和 SVG，将「更新不早于」设为 `09:30`，列表剩 3 个文件。时间按同一天的 24 小时制比较，含当前分钟。错误时间会保留输入并暂停显示结果。用 `Ctrl+K` 搜索「清除筛选」可保留当前目录并回到第 1 页。

使用 `library.filters = Some(Default::default())` 启用筛选。由宿主在 `raw_input_hook` 内调用一次 `CommandMenu::prepare_input`，处理输入法组合状态。命令执行后通过 `AssetFilters::request` 跳转到目标控件或清除条件。完整示例见 `src/assets.rs`。

保留 `serein.lock`、`Cargo.lock` 和 `vendor/` 下的版本化源码。用套件的 `inspect`、`upgrade` 和 `rollback` 核对或切换版本。发布前换成自己的品牌，随附 Serein 许可与第三方声明。
