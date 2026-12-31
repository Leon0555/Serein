# Serein 2.5.1 · 视觉精修与设计一致性

在工作台切换界面密度时，「紧凑」「标准」「舒适」各占相同的宽度。切到英文后，最长的 Comfortable 也能完整显示。缩窄窗口，整组选项会移到标题下方。

## 在两个应用中试用

| 打开位置 | 观察变化 |
| --- | --- |
| Atelier → 工作台、Serein Native → 外观设置 | 切换明暗模式、密度和动效。同组选项等宽，鼠标选中只改变底色，方向键切换时显示焦点框。 |
| Atelier → 设置 → 界面语言 | 切换到 English，再到 Workbench。拉宽侧栏或缩小窗口，检查 Density 和 Motion 的完整标签。 |
| Atelier → 组件库、布局示例 | 对照表单说明、弹窗标题与正文的起始位置，以及并排监控卡片的标题层级。 |
| 两端的素材库 | 展开深层目录。箭头区域更容易点中，路径较长时优先为当前目录留出空间。 |

## 在项目中复用

- **React、Electron、Tauri**　从 `@serein/ui` 导入 `Segments`。在设置行中把它直接放在 `Row` 内，空间不足时整组换行。[React 使用指南](../../../skills/serein/references/ui.md#桌面视觉与密度)
- **Rust 原生**　用 `serein_native::ui::segments` 创建分段控制器。带行标题的设置项可使用新增的 `segment_row`，按最长标签和图标测量可用空间。[原生使用指南](../../../skills/serein/references/native.md#原生视觉与密度)
- **通用 Skill**　从解压后的 `serein/` 目录运行以下命令。已有项目可以把 `--target` 和目标名换为 `--project "<工程目录>"`，按工程锁定的版本查询。

```sh
node scripts/serein.mjs components "分段控制器" --target react --brief
node scripts/serein.mjs components "分段设置行" --target native --brief
```

[下载 2.5.1](https://github.com/Leon0555/Serein/releases/tag/v2.5.1)　·　[复用与升级](../../reuse.md)　·　[组件索引](../../browse.md)
