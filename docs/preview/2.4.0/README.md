# Serein 2.4.0 · 组件发现与 AI 可用性

**[下载 2.4.0](https://github.com/Leon0555/Serein/releases/tag/v2.4.0)**　[组件索引](../../browse.md)　·　[复用指南](../../reuse.md)　·　[建设范围](../../roadmap-next.md#scope-240)　·　[2.3.0 盘点](../../audits/2.3.0-skill/README.md)

在 Atelier 里试过「手动排序」，在另一个项目里输入这四个字，就能找到 React 的 `ReorderList` 或 Rust 原生的 `reorder_list`。如果要做一页能自动保存的设置，查询结果会先指出一份能组合使用的示例，并标明它和当前工程是否兼容。

## 从一个需求开始

在解压后的通用 Skill 的 `serein/` 目录运行。可将 `--target native` 换成 `--target react`、`--target desktop` 或 `--target tauri`。在已有工程里使用 `--project`，保留项目的版本和宿主。

```powershell
node scripts/serein.mjs components "加一页带开关的设置，改动自动保存，失败后能重试" --target native --brief
node scripts/serein.mjs components "记录管理，分栏、空状态与编辑弹窗" --target react --brief --json
node scripts/serein.mjs components "设置卡片" --project "<已有工程的路径>" --brief --json
```

- 有 `starter` 时先看这一个文件。没有时按用途选取候选，再按示例路径去重。用用途 ID 去掉 `--brief` 可看完整说明。
- 代码查询以 `api.path`、`api.kind` 和 `api.status` 为准。例如原生 `Button` 决定按钮外观，`button` 绘制按钮。行选择外观 `Selection` 和集合状态 `PageSelection` 也可分别查询。
- 分别检查 `componentStatus` 和 `exampleStatus`。接口可用时仍可能需要按旧版本写法接入。未核实的版本先查看项目，未安装图表包时保留现状。检索不写入项目。
- 检索依据本地词表、公开名称和任务组合。查询不会发送给外部模型。没有结果时可核对宿主、使用精确名称或查阅[完整索引](../../browse.md)。

## 两条操作路径

| 操作 | 预期结果 | 源码 |
| --- | --- | --- |
| 打开任务提醒，再勾选播放提示音。用键盘激活「重试」 | 第一次写入模拟失败，开关保留开启状态，已写入的值仍为关闭。重试后存入两项，焦点回到设置组或开关。再取消提示音，已写入的值变为仅提醒 | [React 设置](../../../templates/assets/settings.tsx) · [Rust 设置](../../../templates/assets/settings.rs) |
| 编辑「湖畔手册」的备注，取消后先继续编辑，再放弃修改 | 原草稿可恢复，确认放弃后原记录不变，焦点回到「编辑备注」。重新编辑并保存后，另一份文稿的内容独立 | [React 文稿](../../../templates/assets/inspector.tsx) · [Rust 文稿](../../../templates/assets/inspector.rs) |

示例只写入内存。真实应用负责持久化和权限管理。React 用 `SplitLayout` 指定列表宽度，在窄容器里上下排列。Rust 的 `Split` 另支持拖动调整列表宽度。Tauri 使用 React 组件。

## 检索对照

| 口径 | 2.3.0 | 2.4.0 |
| --- | --- | --- |
| 用途 | 23 个常规用途和 7 个可选图表用途 | 35 个常规用途和 7 个可选图表用途。新增 12 组索引，复用原组件 |
| 59 个中英文界面标题 | 直接命中 9，相关 6，未找到 44 | 直接命中 22，相关 27，操作指引 10，未找到 0 |
| 公开名称 | [盘点清单](../../audits/2.3.0-skill/exports.csv)含 368 条具名导出 | 368 条具名导出与另外 3 个关联方法均可用完整路径定位。类型、辅助接口和组件分别标注 |

2,859 组离线查询中，1,606 组直接命中，668 组返回候选，527 组给出指引。58 组没有结果，其中 27 组是跨宿主查询，31 组是不同宿主下未收录的任务，例如多文档标签和密码输入框。查询组数含不同宿主和别名，不能当作独立组件数量。

原 1,425 组登记查询中，1,407 组保留原来的匹配类型和用途 ID。以下是其余 18 组的全部变化。

| 查询 | 目标 | 数量 | 变化 |
| --- | --- | ---: | --- |
| 弹窗、对话框、modal dialog | 四种目标 | 12 | 同时指出普通编辑与确认操作 |
| dialog | 三种 React 宿主 | 3 | 同时指出编辑弹窗和确认框 |
| dialog | Rust 原生 | 1 | 直接定位公开函数，放弃草稿另用确认控件 |
| Button | Rust 原生 | 1 | 精确显示枚举，关联绘制函数 |
| status_panel | Rust 原生 | 1 | 保留重试，同时列出页面状态 |

## 接入与验证记录

复用示例时先读 [Skill 入口](../../../skills/serein/SKILL.md)和查询摘要。两个需求分别只需打开套件的 `assets/library/settings.*` 和 `assets/library/inspector.*`。React 在测试项目内添加渲染入口与样式导入，Rust 放进独立的 `src/bin/`。示例源码直接复制。原项目的业务主入口、宿主和依赖锁均保持不变。

- **目录与版本**　`pnpm kit` 核对标题、公开出口和示例。34 项套件检查通过。四种宿主的 2.1.0 样板均完成只读查询、升级和回退。2.3.0 的普通与监控模板共 8 种组合已检查可选图表状态。
- **真实操作**　独立 2.3.0 与 2.4.0 工程分别在 Edge 和 Windows 原生窗口完成上述两条路径。React 另查明暗模式、窄屏堆叠和附件空状态。原生界面通过 Windows 辅助功能接口读回控件、焦点和最后写入值。
- **模板**　Web、Electron 与 Tauri 前端已构建。Electron 实际启动并检查快捷键，Tauri 用模拟窗口接口检查。普通 Cargo 项目及独立原生模板均可编译，未重新运行完整 Tauri 宿主。
- **边界**　验证使用独立工程、可移植套件和全新命令行进程。未让另一个无历史聊天的智能体独立选型。
