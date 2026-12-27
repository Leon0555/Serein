## 接入素材库

打开「设计 → Serein → 品牌」，翻到第 3 页，再切到「归档 → 品牌」。首次数据来自 `src/library.json`。项目不会扫描磁盘。

页面入口在 `src/workspace.tsx`。用 `AssetLibrary` 的 `root` 和 `files` 提供目录树与文件，`current` 和 `onNavigate` 控制位置，`pageSize` 指定页长。保持目录 ID 唯一，文件的 `folder` 引用该 ID。接入业务后可用自己的数据源替换示例。
