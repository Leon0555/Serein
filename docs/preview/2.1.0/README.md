# Serein 2.1.0 · 素材库与组件索引

一个素材库页面，四种项目起点。用同一份目录和文件数据，分别体验 React 与 Rust 原生界面。

| 入口 | 用法 |
| --- | --- |
| Serein Atelier | 打开「布局示例 → 素材库」，在「使用示例」中复制 React 或 Rust 代码 |
| Serein Native | 按 `Ctrl+7` 进入素材库。解压包内的 `Examples/Library.exe` 也能单独运行 |
| 通用 Skill | 用 `--layout assets` 创建项目。可选 `desktop`、`tauri`、`react` 或 `native` |

## 用一次筛选体验六个组件

从「资料库 → 设计 → Serein → 品牌」开始。用目录树和面包屑切换位置，分页查看 7 份示例文件。多选 PNG 和 SVG，把「更新不早于」设为 `09:30`。此时只剩落霞、启动画面和托盘三项。用命令面板清除筛选，目录保持不变。素材库使用内置数据，不会扫描本机磁盘。

## 在独立项目中使用

解压通用 Skill，在包含 `serein` 目录的位置运行以下命令。将 `./Gallery` 换成尚未使用的项目目录。

```powershell
node ./serein/scripts/serein.mjs create ./Gallery --target native --layout assets --name Gallery
node ./serein/scripts/serein.mjs components --project ./Gallery
```

组件索引分开标明单个组件和整段示例的可用性。Tauri 的页面使用 React，原生应用使用 egui。已有项目继续按原来的版本运行，升级前可用 `inspect` 核对。详见[组件索引](../../browse.md)和[升级与回退](../../reuse.md#升级回退与交付)。

## 体验改进与验证

- Atelier 在深色模式下切换中英文时保留当前主题。
- Native 的菜单、页面、弹窗、抽屉和侧栏响应动效偏好，并遵从系统的减少动态效果设置。
- 两端目录树默认隐藏辅助线，可显式开启。

[浏览与定位](../2.1.0-alpha.1/README.md)和[筛选与执行](../2.1.0-alpha.2/README.md)记录了预览期的验证。修订预览在 Windows 11 x64 完成 185 项本地检查，并验证从 React 套件 2.0.1 和原生库 2.0.0 升级后可回退。正式版构建记录见 [Windows 检查](https://github.com/Leon0555/Serein/actions/workflows/windows.yml)和 [Native 检查](https://github.com/Leon0555/Serein/actions/workflows/native.yml)。
