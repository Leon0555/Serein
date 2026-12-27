# 素材库 · Rust 原生项目

在 Windows 11 x64 准备 Rust 稳定工具链、Visual Studio C++ 构建工具和 Windows SDK。进入工程执行 `cargo run --locked`。首次编译可能需要联网取得依赖。

## 接入数据

打开「设计 → Serein → 品牌」，翻到第 3 页，再切到「归档 → 品牌」。示例从 `src/library.json` 编译进程序，不会扫描磁盘。修改数据后重新编译。

- 在 `src/assets.rs` 更换目录、记录和初始目录 ID。树中每个节点的 ID 必须全局唯一，文件的 `folder` 指向目录 ID。
- `AssetLibrary` 跨帧持有选中目录与页码。用 `navigate` 跳转，`current` 返回当前目录，`Pagination::new` 设置每页条数。
- `src/main.rs` 负责窗口和明暗模式，`project.json` 指定名称与初始主题。`src/host.rs` 将明暗偏好写入当前用户的本地应用数据目录。

保留 `serein.lock`、`Cargo.lock` 和 `vendor/` 下的版本化源码。用套件的 `inspect`、`upgrade` 和 `rollback` 核对或切换版本。发布前换成自己的品牌，随附 Serein 许可与第三方声明。
