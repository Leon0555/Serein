## 接入素材库

打开「设计 → Serein → 品牌」，翻到第 3 页，再切到「归档 → 品牌」。首次数据来自 `src/library.json`。项目不会扫描磁盘。

页面入口在 `src/workspace.tsx`。用 `AssetLibrary` 的 `root` 和 `files` 提供目录树与文件，`current` 和 `onNavigate` 控制位置，`pageSize` 指定页长。保持目录 ID 唯一，文件的 `folder` 引用该 ID。接入业务后可用自己的数据源替换示例。

## 筛选与快捷操作

在「设计 → Serein → 品牌」选择 PNG 和 SVG，将「更新不早于」设为 `09:30`，列表剩 3 个文件。时间使用同一天的 24 小时制，保留两位小时和两位分钟。错误时间会暂停显示结果，修正或清空后恢复。

`useAssetFilters()` 提供受控筛选状态。把返回值传给 `AssetLibrary` 的 `filters`，并将其中的 `commands` 合入页面已有的命令面板。启用命令功能后，Electron 和 Tauri 可按 `Ctrl+K`，网页使用「命令面板」按钮。创建工程时加 `--no-commands` 可以关闭这两个入口。筛选区仍能直接清空条件。
