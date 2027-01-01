# 把模板接到产品

素材库使用 `--layout assets`，支持 Electron、Tauri 和 Web。由 `src/workspace.tsx` 传入目录、当前 ID、导航回调和文件列表。复用整页从 `@serein/layouts` 引入 `AssetLibrary`，单独使用目录树、面包屑和分页器时从 `@serein/ui` 引入。多选使用 `MultiSelector`，严格的时分筛选使用 `TimePicker` 与 `TimeValue`。将 `useAssetFilters()` 的返回值传给 `AssetLibrary` 的 `filters`，只在当前页注册相应的 `commands`。命令面板 `CommandMenu` 与 `useAppKeys` 从 `@serein/layouts` 导入。Web 使用点击入口并传 `commandShortcut: false`。已有工程先用 `components --project <目录>` 查看实际可用版本。自 2.1 起目录树默认只显示缩进，显示辅助线可用 `<TreeList variant="lineGuides" … />` 或 `<AssetLibrary treeVariant="lineGuides" … />`。

应用入口为 `src/main.tsx`。用 `project.json` 选布局、默认主题、语言和可用功能，业务代码优先替换 `src/workspace.tsx`。没有真实需求时可以移除清单的样式和文案。侧栏导航项目由 `items` 注册，命令面板复用同一组动作。新增业务页时同改 `Page`、导航和内容映射。切页会卸载当前页面，跨页面的草稿存放在上层或业务存储里。

## 外观与窗口

- `project.json.name` 是界面名称。桌面成品还需保持 `package.json.productName` 和 `index.html` 标题一致。`package.json.name` 是应用 ID 的稳定部分，改它会得到新的数据目录。
- 应用默认使用 `public/app.png` 作为窗口和界面的固定图标。换成独立的方形 PNG。原生可执行文件资源另行处理。
- 保留 `SereinProvider` 和两份样式入口。新页面优先使用 `--base`、`--panel`、`--rail-bg`、`--hairline`、`--ink`、`--muted`、`--accent`、`--radius-card` 和 `--radius-control`。外框由宿主维护。设置会写入当前应用的本地存储，改默认值不会覆盖旧用户的选择。
- 用 `useSerein()` 读取 `t(中文, 英文)`、`dark`、`design`、`reduce`、`ms`。以 `ms` 或 `--motion` 控制动效，支持系统减少动态效果。
- 要使用 Atelier 导出的主题，从 `@serein/tokens` 导入 `decodeTheme`，传入 JSON 文本，在 `result.ok` 后把 `result.value` 作为初始设计。单份文件上限 32 KB。动效文件使用 `@serein/motion` 的 `decodeMotion` 和 `motionSettings`。
- 桌面功能通过 `src/platform.tsx` 访问。预加载仅提供有限能力。新增文件操作时，主进程验证窗口、参数及授权的目标。保留渲染器沙箱、上下文隔离和本地内容策略。普通 React 入口为 `src/platform.ts`。

## 复用一份设计

- 接着在 Atelier 编辑时用「主题预设 JSON」。`decodeTheme` 接受旧 v1 和当前 v2。给独立程序读取时可导出「设计值 JSON」，检查 `kind === 'serein.design'` 与 `version === 1`。两种 JSON 不能互换。
- 项目已有 `@serein/tokens` 时可用 `designTokens(design)` 取得两套配色、排版、密度、间距、圆角、阴影和动效。使用 `exportDesign(design, format)` 输出文本。格式为 `json`（预设）、`tokens`（设计值）、`css`、`ts` 或 `rs`。先用 `inspect` 确认项目已使用 1.2.0 或更高的兼容版本。
- CSS 使用 `--serein-accent`、`--serein-card-radius` 等带前缀变量。独立 TypeScript 用 `resolveDesign(systemDark, reduceMotion)`。独立 Rust 模块用 `DESIGN.resolve(system_dark, reduce_motion)`，颜色通过 `.to_be_bytes()` 获得 RGBA，尺寸为逻辑像素。跨端共享设计值不改变现有宿主和渲染方式。

## 选组件

从 `components "设置卡片" --project <路径> --brief` 开始。设置示例在 `assets/library/settings.tsx`，使用 `@serein/ui` 的 `SettingsCard`、`Switch`、`CheckboxInput` 和 `useAutosave`。按需把多组卡片放入 `@serein/layouts` 的 `SettingsCenter`。请替换示例中的内存写入与首次失败，保留明确重试。

`assets/library/inspector.tsx` 使用 `@serein/layouts` 的 `SplitLayout`。窄窗口的上下排列依赖名为 `body-area` 的父容器，示例已包含。引入两个包的 `styles.css`。表单有修改时，让取消和 Esc 共用 `Modal` 子函数给出的关闭请求。切换记录后保持各自数据独立。

在 1.4.0 及以后的项目中，优先复用下面四种组合。升级现有项目先用 `inspect` 核对实际版本。保留现有宿主和业务代码。

- 记录管理用 `DataGrid` 的 `rowActions` 统一行菜单、右键和 Shift+F10。通过 `filterKey` 重置滚动位置，筛选时同步清除上次的选择。批量操作限当前结果。用 `Drawer` 与 `DrawerHeader` 展示详情，保留列表和搜索词。
- 组合表单用 `FormLayout`、`InputGroup`、`InputGroupText` 关联标签、字段和单位。失败保留原输入，聚焦首个错误。
- 区间筛选用 `DateRangeField` 和 `onInvalidChange`，两端包含在内，允许只填一端。单选搜索用 `Selector` 配 `hasSearch`、`hasClear`，记得提供无匹配结果的文案。
- 有修改时用 `<Modal dirty={changed} close={close}>{cancel => …}</Modal>` 的 `cancel` 处理取消按钮，提交成功才直接关闭。可恢复删除用 `useNotices` 与 `Toast`。撤销回调读取最新数据，失败返回 `false` 供重试。不可恢复操作用 `ConfirmDialog`，成功后再清理与操作相关的撤销记录。

| 从哪里取 | 常用 API |
| --- | --- |
| `@serein/ui` | `Button` 用 `label`、`variant`、`onClick`。输入用 `TextInput`，开关用 `Switch`，受控字段都用 `value`、`onChange(value)`。保持 label 可访问。 |
| `@serein/ui` | 设置组用 `SettingsCard` 的 `title`、`icon`、`action`、内容与 `footer`。数字用 `NumberInput`，多行用 `TextArea`，多选用 `MultiSelector`，单选用 `RadioList` 和 `RadioListItem`。 |
| `@serein/ui` | 选择同页内容用 `TabList` 配 `role="tablist"`、`Tab` 和关联面板。菜单用 `DropdownMenu`，辅助提示用 `Tooltip`、`Kbd`。 |
| `@serein/ui` | 从 1.3.0 起，日期和时间用 `DateInput`、`TimeInput`。按对应 Props 的 `value` 类型保存值，通过 `onEntryErrorChange` 判断当前文本是否有效。 |
| `@serein/ui` | 从 1.3.0 起，选文件用 `FileInput`。多选用 `isMultiple`，数量和单文件字节上限用 `maxFiles`、`maxSize`。在选择前明确告诉用户限制，读取与上传另行处理。 |
| `@serein/ui` | 从 1.3.0 起，分页用 `Pagination`，`page` 从 1 开始，传入 `pageSize`、`totalItems` 和 `onChange`。树形导航用 `TreeList` 配 `TreeListItemData[]`，每项提供稳定的 `id`。 |
| `@serein/ui` | 加载用 `Skeleton` 或 `Spinner`，进度可量化时用 `ProgressBar`。状态用 `Badge`、`StatusDot`，需处理的问题用 `Banner` 给出恢复动作。 |
| `@serein/ui` | `Modal` 用 `title`、`close`、`dirty`、`size`。有未提交输入时让用户决定是否放弃。轻操作用 `notify(内容, 撤销回调)`。错误就近展示。 |
| `@serein/ui` | `DataGrid` 使用稳定的 `id`、`rowKey`、`columns`。列用 `key`、`label`、`width`。普通文本默认 100 行起虚拟化。使用 `render` 的列按常规方式显示。 |
| `@serein/layouts` | `SidebarLayout` 接收导航、品牌和侧栏偏好。2.6.3 起用 `SidebarOptions` 配置窗口布局和侧栏配色，详见 react.md。列表和详情用 `SplitLayout`，摘要和表格用 `DashboardLayout`，小工具用 `CompactLayout`。 |
| `@serein/motion` | `useMatch`、`useModeChange`、`motion`、`slide`。在现有转场上修改，避免叠加多个入场动画。 |

安装后可在项目内读取 `node_modules/@serein/<包名>/src` 的真实类型与实现。例如 `ui/src/controls.tsx`、`ui/src/grid.tsx`、`layouts/src/panels.tsx`。优先按当前项目锁定版本的签名调用。

## 桌面视觉与密度

- 同组标签共用一条起始线。图标整列保留或整组省略。使用 Modal 时让公共容器管理边距，不再给正文嵌一层水平留白。
- 同一设置的几个互斥值使用 `@serein/ui` 的 `Segments`。同组等宽等高，按最长标签连同图标、间距与两侧留白预留空间。选中只改变高亮，保留键盘焦点提示。图标模式也需提供可读标签。
- 空间不足先将整组移到标题下方，保持选项同排，避免缩字、截字或挤压相邻选项。整行仍容不下时考虑选择器。用中英文长短文案、宽侧栏与窄窗检查点击区域和选中前后的位置。操作按钮和页面标签按内容排版。
- 说明和文字操作参考 13/20，短时间戳可保留 12px，错误与禁用语义优先。
- 以 CSS 变量 --row、--scale-pad 和 --button 控制密度。固定窗口比较相邻两行的起点，紧凑、标准、舒适应逐档变宽，常规桌面列表建议每档相差至少 4px。勿靠缩小字体改变密度。
- 并排图卡按所在行选择同级标题尺寸，图例可独立适配。目录箭头保持 16px 图形，建议至少 24px 点击区。路径优先展示当前目录，截断时需支持键盘查看全文。

## 可选监控模板

使用 `--layout monitoring` 创建含图表包的工程。组件查询、示例和数据口径见[时间与图表](monitoring.md)。普通项目的依赖保持不变。
