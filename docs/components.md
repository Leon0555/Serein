# 在 React 项目中复用 Serein

**Serein 2.7.0　·　React 组件与工作区接入**　[组件索引与两端示例](browse.md)　[跨技术栈设计值](design.md)　·　[Rust 原生组件](../native/serein-native/README.md)

新项目先看[复用指南](reuse.md)。已有 React 工程可按[已有页面接入](../skills/serein/references/react.md)只使用需要的包。下面的示例路径指向框架工作区。

### 从一个任务找到组件

想在监控页加入暂停采样、修改阈值和保存设置的功能，可以先让 Skill 根据项目依赖查找可用组件。将下方 `<tool>` 替换为[套件脚本路径](reuse.md#选择使用方式)，在项目根目录运行。

```powershell
node "<tool>" components "监控趋势，能暂停恢复，调整刷新间隔和阈值，保存设置" --project . --brief --json
```

- **先读任务。** 有 `plan` 时，逐项查看 `steps`。趋势图可组合现成组件，暂停时怎样冻结采样、何时触发告警、把设置存到哪里由应用决定。
- **再查版本。** 分别检查组件和示例的可用性。已有工程缺少图表依赖时，先核对[可选图表包](chart-monitoring.md)，保留现有页面和路由。
- **最后选示例。** 优先阅读 `guide` 或 `starter` 指向的文件。没有工程时，将 `--project .` 换成 `--target react`、`--target desktop` 或 `--target tauri`。另见[检索结果说明](preview/2.7.0/README.md)。

### 接入 React 页面

先看 [最小 React 应用](../tests/browser/src/main.tsx)。它和 [Atelier](../apps/atelier/src/main.tsx) 共用控件、布局和动效。前者在普通浏览器运行，后者多了一层 Electron 桌面能力。

| 需要 | 入口 | 由项目决定 |
| --- | --- | --- |
| 颜色、圆角与密度 | [@serein/tokens](../packages/tokens/src/index.ts) | 开放的主题、品牌色与默认值 |
| 动效、系统偏好 | [@serein/motion](../packages/motion/src/index.ts) | 切换时机与业务反馈 |
| 控件、表格与反馈 | [@serein/ui](../packages/ui/src/index.ts) | 组成表单、校验输入、写入数据 |
| 图表与时间范围 | [@serein/charts](../packages/charts/src/index.tsx) | [指标与趋势](chart-trends.md)、[数据源与监控窗口](chart-monitoring.md) |
| 页面结构 | [@serein/layouts](../packages/layouts/src/index.ts) | 品牌、导航、内容、操作和快捷键 |
| Electron 桌面宿主 | [@serein/electron](../packages/electron/src/index.cjs) | 应用标识、图标、入口、可用功能 |
| Tauri 桌面宿主 | [@serein/tauri](../packages/tauri/src/index.ts) | Rust 命令、窗口、托盘与[原生入口](../templates/tauri/src-tauri/src/main.rs) |

## 先跑通一个页面

当前包通过 pnpm 工作区引用，直接提供 TypeScript 源码。使用 React 自动 JSX 转换。在项目的 `package.json` 中按需声明 `workspace:*` 依赖，示例见 [浏览器项目清单](../tests/browser/package.json)。不要在普通页面导入 Electron 主进程。

~~~tsx
import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import { defaults } from '@serein/tokens'
import { Button, SereinProvider, TextInput } from '@serein/ui'
import { CompactLayout } from '@serein/layouts'
import '@serein/ui/styles.css'
import '@serein/layouts/styles.css'

function RenamePreview() {
  const [prefix, edit] = useState('Summer')
  return <CompactLayout label="文件名预览" actions={
    <Button label="重置" onClick={() => edit('Summer')} />
  }>
    <TextInput label="文件名前缀" value={prefix} onChange={edit} />
    <output>{prefix.trim() || 'Untitled'}-01.jpg</output>
  </CompactLayout>
}

createRoot(document.getElementById('root')!).render(
  <SereinProvider design={{ ...defaults, theme: 'ocean' }} locale="zh-CN">
    <RenamePreview />
  </SereinProvider>
)
~~~

每个文档挂一个 `SereinProvider`。它把主题变量、明暗模式与减少动态效果偏好同步到文档根节点，弹窗使用同一份外观。UI 样式包含 Astryx 的基础样式和重置。采用全屏窗口时，由自己的入口决定滚动边界、背景和标题区。

`design` 控制页面，`brand` 可覆盖浅深模式的强调色与前景色。标志资源由应用独立提供。`useSerein().t(中文, 英文)` 根据 `locale` 选择内置文案，项目可用 `labels` 按英文原文补充翻译。桌面菜单和内置语言目前覆盖简体中文和英文。

## 组件库里可以直接试什么

[1.4.0 新增四个桌面交互示例](preview/1.4.0/README.md)，涵盖管理记录、筛选记录、组合表单和确认与撤销。升级套件会保留已有应用的业务代码。

进入「组件库」，用左右方向键切换标签，按 Home 或 End 到首尾。表中带链接的示例直接展示运行中的 TSX 源文件。在页面根部挂载 `SereinProvider` 并引入样式后，复制到独立的 `.tsx` 文件即可。示例用 `lucide-react` 提供图标，默认模板已包含该依赖。

| 示例 | 可以亲自试的操作 | 主要组件 |
| --- | --- | --- |
| 按钮 | 调整尺寸、语义、载入、禁用，对照明暗或两种主题 | `Button`、`DesignPreview` |
| 表单 | 编辑名称、选择位置、收藏、键盘调节数值 | `TextInput`、`Selector`、`Switch`、`Range` |
| [设置卡片](../apps/atelier/src/recipes/backup.tsx) | 暂停后恢复输入，检查空白名称，再预览计划 | `SettingsCard`、`NumberInput` |
| [选择](../apps/atelier/src/recipes/sync.tsx) | 多选目录，单选同步时机，填写备注 | `MultiSelector`、`RadioList`、`RadioListItem`、`TextArea` |
| [日期时间](../apps/atelier/src/recipes/schedule.tsx) | 从日历选日期或手动输入，检查闰日和 24 小时制时间 | `DateInput`、`TimeInput` |
| [文件选择](../apps/atelier/src/recipes/attachments.tsx) | 点选或拖入图片，查看类型错误、数量和总大小，清空重选 | `FileInput` |
| [进度反馈](../apps/atelier/src/recipes/progress.tsx) | 预览载入、进度、失败和重试 | `Badge`、`ProgressBar`、`Spinner`、`Skeleton`、`Banner` |
| [操作菜单](../apps/atelier/src/recipes/menu.tsx) | 用键盘打开菜单、标为完成，按 Esc 返回 | `DropdownMenu`、`StatusDot`、`Tooltip`、`Kbd` |
| [分页](../apps/atelier/src/recipes/paging.tsx) | 用页码或箭头翻阅最近文件，在首尾页检查按钮边界 | `Pagination` |
| [树形列表](../apps/atelier/src/recipes/tree.tsx) | 用方向键展开、收起和移动，按 Enter 选中文件并查看路径 | `TreeList` |
| [组合表单](../apps/atelier/src/recipes/fields.tsx) | 输入归档名称和保留天数，尝试错误、禁用和失败重试 | `FormLayout`、`InputGroup`、`InputGroupText` |
| [筛选记录](../apps/atelier/src/recipes/filters.tsx) | 试闰日、单边区间、倒序日期，搜索分类并清除 | `DateRangeField`、`Selector` |
| [管理记录](../apps/atelier/src/recipes/records.tsx) | 右键或 Shift+F10 打开行菜单，查看详情，批量归档和撤销 | `DataGrid`、`Drawer`、`DrawerHeader` |
| [确认与撤销](../apps/atelier/src/recipes/decisions.tsx) | 连续移入回收站，逐项撤销。清空前先确认，失败可以重试 | `ConfirmDialog`、`Toast`、`useNotices` |
| 弹窗 | 关闭并回到触发按钮。在布局示例中试用草稿保护 | `Modal` |
| 页面状态 | 切换八种状态，尝试从错误中恢复 | `StatusPanel` |

四个新增场景和原有示例都从 `@serein/ui` 导入。项目仍使用旧版本时，请先[核对版本并升级](reuse.md#升级回退与交付)。

- 日期时间按本地日历与时钟展示。输入无效时收起上一次的结果，修正后恢复预览。示例不会安排系统提醒。
- 文件选择支持 PNG、JPG 和 WebP，每次最多 3 张，每张最多 5 MB。示例只显示文件名、数量和大小，不读取或上传图片内容。
- 分页与树形列表使用示例数据。接入业务时由项目提供数据和稳定的条目标识。树形列表不会扫描本机目录。

组件页本身复用 `TabList` 与 `Tab`。同页切换要指定 `role="tablist"`，通过 `panelId` 将每一项关联到对应的 `role="tabpanel"`。这些组件都从 `@serein/ui` 导入。

`SettingsCard` 提供标题、可选说明、图标、操作区、内容与底栏。用 `action` 放总开关，在应用层将 `isDisabled` 传给需要停用的字段。这样键盘仍可操作总开关，填写到一半的内容也可以保留。示例只操作页面状态，实际保存与错误恢复由项目负责。

## 组合布局

先分清两种选择。创建项目时的 `--layout` 决定页面从哪种业务示例开始。[窗口外观](../skills/serein/references/react.md#主题与窗口布局--263-起)决定侧栏如何与内容区衔接。切换窗口外观时，保留页面数据和导航状态。

| 布局 | 常用方式 | 可运行参考 |
| --- | --- | --- |
| `SidebarLayout` | 提供导航项目、当前页、品牌、侧栏宽度和折叠偏好。窄屏自动收起。`desktop` 开启标题区，`embedded` 允许嵌入其他页面。 | [Atelier](../apps/atelier/src/main.tsx) 和 [文件列表](../apps/atelier/src/examples.tsx) |
| `SplitLayout` | `list` 放搜索与选择，子节点放详情。列表和详情各有可访问名称。 | [模拟线路](../apps/atelier/src/routes.tsx) |
| `DashboardLayout` | `metrics` 放摘要，子节点承载表格或图表。 | [模拟事件](../apps/atelier/src/monitor.tsx) |
| `ConversationLayout` | `history` 放话题，`composer` 放输入操作，子节点是消息内容。 | [本地留言](../apps/atelier/src/examples.tsx) |
| `CompactLayout` | 标题、表单与一组主次操作。 | [独立预览](../apps/atelier/src/preview.tsx) |

`SettingsCenter` 只显示已启用且有内容的分组。`useAppKeys` 接收可选的设置、侧栏和命令面板动作。`CommandMenu` 的每一项都绑定项目实际提供的操作。关闭能力时同步移除入口与快捷键。网页可传 `commandShortcut: false` 保留浏览器的 `Ctrl + K`，并提供按钮打开命令面板。

在[素材库模板](browse.md)里，`useAssetFilters()` 同时管理多选值、时间草稿和可用命令。`TimePicker` 可手动输入或从面板选择时分。收到 `invalid` 时暂停筛选结果，修正后使用 `committed`。只需要基本时间输入时可以继续使用 `TimeInput`。

## 交互约定

- **编辑**　每条记录使用独立的 `key` 和 [useAutosave](../packages/ui/src/save.ts)。`edit(value)` 默认等待 500 ms，`edit(value, 'now')` 用于开关，`edit(value, 'hold')` 暂停提交不完整输入。输入法组词结束后再提交有效值。`flush()` 适合失焦或回车，`retry()` 供失败后手动重试。
- **保存**　同一编辑器一次只执行一个写入。较早的请求完成时不会把新草稿标成已保存。写入函数失败时要拒绝 Promise。`dirty` 为真时由业务决定留在原页、等待或放弃。组件卸载会取消未发出的计时任务，不会替业务保存草稿。
- **应用**　如果软件运行中需要额外确认，已保存的值和运行中的快照分别持有。停止操作独立于编辑校验。[示例](../apps/atelier/src/routes.tsx) 只操作内存。
- **结果反馈**　2.2.1 的 `useNotices()` 支持为一次操作分配独立对象 `owner`。用 `notify(message, undefined, owner)` 显示提示，重试成功、放弃或离开该操作时调用 `withdraw(owner)`。其他操作的撤销按钮会保留。详见[多栏工作区](../apps/atelier/src/routes.tsx)。
- **弹窗**　`Modal` 有 sm、md、lg、xl 四档宽度。传入 `dirty` 后，按 Esc 或点击关闭图标会先确认放弃。主动取消按钮是否保留输入由调用方决定。`Toast` 支持撤销，持续错误留在对应字段附近。
- **页面状态**　[StatusPanel](../apps/atelier/src/states.tsx) 支持首次、载入、正常、空数据、无结果、错误、离线和禁用。正常时直接显示内容。其他状态的按钮由调用方绑定实际恢复动作。

## 让另一个项目还原设计

1. 在「主题编辑」导出 JSON。使用 [`decodeTheme`](../packages/tokens/src/codec.ts) 检查文件。仅在 `result.ok` 时将 `result.value` 传给 `SereinProvider`。若只需对照局部效果，在已有根提供器中使用 `DesignPreview`，传入 `design` 和 `scheme`。新主题文件带有 `serein.theme` 标识和格式版本 2。旧版本 1 文件会从主题标识与尺寸重建，忽略冗余的 CSS 变量表。
2. 在「组件库」调整控件并复制示例。复制内容是带导入的 TSX 函数组件。按钮示例带当前预览用的配色和参数，已有全局主题的页面可直接复用其中的 `Button`。表单会带上示例输入值。接入业务时把演示回调替换成真实动作。
3. 从「动效实验室」导出版本 1 的 `serein.motion`。使用 [`decodeMotion` 和 `motionSettings`](../packages/motion/src/recipe.ts) 生成适用于 Motion 的过渡、初始缩放和位移比例。传入系统减弱动态效果或项目关闭动效的状态。灵动模式按基准时长和速度同时调节刚度与阻尼，实际稳定时间受二者影响。轻盈模式使用缓动，位移与缩放变化减半。
4. 两类文件上限均为 32 KB。选取文件后先检查字节数，校验成功再替换当前参数。读取失败时保留旧数据。工作台可导出 CSS、TypeScript、Rust 和设计值 JSON。再次调色时选择原来的主题预设 JSON。

[独立使用示例](../tests/browser/src/main.tsx) 的 **Load design** 可以依次载入主题、动效，再点 **Replay**。示例对笔记应用自己的图标与文字执行同一套参数，未打包 Atelier 的图片或调校页面。

## 使用大表格

[DataGrid](../packages/ui/src/grid.tsx) 基于 Astryx Table。`id` 决定列偏好的存储键，`rowKey` 使用稳定记录标识，不能用当前排序后的下标。列名可随语言变更，列 `key` 保持稳定。首列保留，最后一列使用剩余宽度。可调整列宽、显隐、排序和多选，按需固定首列。

1.4.0 的 `rowActions` 只需提供可读的 `describe(row)` 和 `items(row)`。行尾按钮、右键与 Shift+F10 共用这组操作。选中文字时保留系统菜单。查看详情只保存记录 ID，使抽屉始终从当前数据读取。批量处理用当前筛选结果和选择集的交集，筛选范围改变时清空旧选择。详见[管理记录](../apps/atelier/src/recipes/records.tsx)。

普通文本表格默认从 100 行启用虚拟滚动。用 `cellClass` 着色，使用 `compare` 为带单位的显示值提供数值排序。包含 `render` 的自定义列使用常规渲染。超大数据若必须使用自定义内容，先分批提供数据。

仅在用户改变筛选条件时更新 `filterKey`。主动排序和筛选会回到首条结果。数据源持续刷新时保持键值不变，保留可见位置。列设置存于 `serein.grid.v1.<id>`，不在该键保存业务内容。

## 需要桌面窗口时

参考 [主进程入口](../apps/atelier/electron/main.cjs)、[桥接类型](../packages/electron/src/bridge.d.ts) 和 [窗口适配](../apps/atelier/src/frame.ts)。`createDesktop` 接收应用标识、本地入口、图标及显式能力开关。`size` 可选 `standard`、`compact`、`workspace`、`conversation`。

- `features` 下的 `settings`、`commands`、`tray`、`preview` 可独立关闭。托盘还需配置两个图标，实际是否显示由用户偏好决定。主窗口默认关闭即退出。
- 2.2.1 的 `features.recovery` 默认关闭。启用后主窗口可用 `window.serein.recovery.read()` 和 `write(text)` 交接一份临时字符串。收至托盘或重建主窗口时，内容留在进程内存中。预览窗口没有此接口。退出应用后清空。Atelier 用它保留可撤销的预设，长期数据仍需单独保存。
- `preview` 复用一个附属窗口，限制桌面操作。Atelier 使用同源存储同步已保存的外观和语言。新项目自行决定共享哪些数据。
- `formats` 限制主窗口可请求的文本导出格式。系统对话框由主进程打开。预览窗口不开放导出、托盘或创建新窗口。
- Windows 18 px 自定义轮廓会配合独立阴影窗口。切换原生外框涉及重新创建窗口。收至托盘会释放页面。需要跨关窗保留的业务数据，应由应用持续保存。

## 如何检查

在仓库根目录执行 `pnpm kit` 后，`pnpm test:examples` 会将这些 TSX 示例放入独立生成的项目，检查公开类型和实际页面。运行以下回归前先执行 `pnpm build`。`pnpm test:browser` 检查普通页面及独立构建，`pnpm test:desktop` 检查桌面交互和窗口。浏览器示例的构建过程会拒绝引入 Atelier 或 Electron 的运行时代码。

独立模板、既有页面与版本切换的检查见 [1.0.0 实测](preview/1.0.0/README.md)。
