# 从界面找到组件

**Serein 2.3.0 · 组件库与通用 Skill 盘点**　[后续路线图](../../roadmap-next.md)　·　[公开导出](exports.csv)　·　[现有用途](catalog.csv)　·　[查询结果](queries.csv)

在 Atelier 里看见「手动排序」，把这四个字交给 Skill，结果为空。改成「拖动排序」，就能找到 `ReorderList` 和 `reorder_list`。同样的落差也出现在设置、编辑和反馈场景。

**建议 2.4.0 先把现有能力交到下一个项目手里。** 让人能用界面原词、任务或代码名找到组件，知道自己的项目能用到哪一步。重用现有离线索引、示例和版本检查。本页保留 2.3.0 盘点时的结果。后续改进见[2.4.0 预览记录](../../preview/2.4.0/README.md)。

## 先从用户看到的名字查起

从 [Atelier 组件库](https://github.com/Leon0555/Serein/blob/v2.3.0/apps/atelier/src/library.tsx)、[布局示例](https://github.com/Leon0555/Serein/blob/v2.3.0/apps/atelier/src/examples.tsx)和 [Native 导航](https://github.com/Leon0555/Serein/blob/v2.3.0/native/gallery/src/navigation.rs)提取标题，使用安装包的 `components` 命令逐一查询。三个 React 目标返回一致，表中只计一次。Native 按实际中文标题检查。

| 界面入口 | 原词数 | 直接命中 | 给出相关候选 | 没有结果 |
| --- | ---: | ---: | ---: | ---: |
| Atelier 组件库 · 中文 | 17 | 4 | 3 | **10** |
| Atelier 组件库 · 英文 | 17 | 4 | 2 | **11** |
| Atelier 布局示例 · 中文 | 8 | 1 | 0 | **7** |
| Atelier 布局示例 · 英文 | 8 | 0 | 0 | **8** |
| Native 页面 · 中文 | 9 | 0 | 1 | **8** |
| 合计 | **59** | **9** | **6** | **44** |

59 个标题按界面和语言计数。「素材库」在两端各计一次。页面名常对应一组功能，合理结果可以是一份页面示例、一组候选或带边界的操作指引。直接命中同名组件只是其中一种。每个标题的当前返回与建议去向都在[查询明细](queries.csv)的前 159 行数据中。

- **直接命中**　中文组件组中的「按钮」「文件选择」「树形列表」「分页」都能找到相应入口。
- **有引导但容易选错**　「选择」能找到三种选择方式。「筛选记录」有组合候选。「弹窗」只返回确认相关条目，普通编辑弹窗还要从提示里找。原生 `confirm_discard` 只处理放弃修改。
- **缺少入口**　「表单」「设置卡片」「组合表单」「日期时间」「手动排序」「管理记录」「操作菜单」「确认与撤销」「进度反馈」「页面状态」都没有结果。Native 的「记录管理」与 Atelier 的「管理记录」需要互认。
- **页面与组件要分开**　「仪表盘」可以从 `DashboardLayout` 起步。「监控」则要说明可选图表包。「颜色与排版」应给设计值说明。不能因为用户查询一个标题就引入新依赖。

## 对照公开接口和随包示例

| 公开入口 | 本次统计的名称 | 作为主入口 | 其余名称 |
| --- | ---: | ---: | ---: |
| React · `@serein/ui` | 52 | 16 | 36 |
| React · `@serein/layouts` | 17 | 6 | 11 |
| React · `@serein/charts` | 10 | 7 | 3 |
| Rust · `serein_native::ui` | 96 | 21 | 75 |
| Rust · `serein_charts` | 20 | 7 | 13 |
| 合计 | **195** | **57** | **138** |

这里计的是**公开名称**。React 含运行时值和 Hook，Rust 含函数、结构体、枚举、模块与 trait。每端已有 30 项用途，分别指向 29 个 React、28 个原生主入口。例如输入与搜索共用 `TextInput` 或 `Field`，原生集合选择与上下文菜单共用 `PageSelection`。两端分母不同，不宜用这张表比较组件丰富度。

**138 个其余名称如何处理**　55 个已经在索引指向的示例中有导入或限定引用，含 React 22 个、Rust 33 个。可先把已有代码变得容易找到。按下表给每个名称分配一个主要去向，避免把类型和工具函数全放进搜索首屏。

| 处理建议 | React | Rust | 例子 |
| --- | ---: | ---: | --- |
| 纳入本轮 12 组任务 | 21 | 20 | `SettingsCard`、`DateInput`、`action_menu`、`Split` |
| 关联已有条目、页面或说明 | 24 | 25 | `SidebarLayout`、`AssetLibrary`、`Workspace`、`badge` |
| 跟随所属接口说明 | 5 | 30 | `DrawerHeader`、`TreeNode`、`GridCell`、`Series` |
| 保留为绘制与页面基础能力 | 0 | 13 | `focus_ring`、`color`、`Surface` |

[完整清单](exports.csv)另外列出 173 个名称，包括 99 个 TypeScript 类型、57 个其他运行时导出和 17 个 Rust 根模块或动效入口。合计 368 条，每条保留包、来源行、返回结果、示例与建议。原生 `Autosave` 位于 crate 根，另归入第 11 组。`Field::number` 和 `Field::multiline` 是方法，登记在用途里，未重复计为顶层导出。

### 哪些查询会误导开发者

| 查询 | 2.3.0 实测 | 2.4.0 应有的回答 |
| --- | --- | --- |
| React `Switch`、`SettingsCard` | 无结果，`backup.tsx` 已导入两者 | 返回开关或设置卡片，并指向可直接参考的示例 |
| 原生 `Button` 与 `button` | 都精确命中按钮函数 | 保留按钮用途，区分样式枚举与调用函数 |
| 原生 `Selection` | 精确命中集合选择 `PageSelection` | 说明行选择外观枚举与集合状态的区别 |
| 原生 `dialog` | 关联到放弃修改，普通弹窗只在说明中出现 | 编辑表单优先给 `dialog`，另列关闭保护 |
| `自动保存` | 两端无结果 | React 给 `useAutosave`，原生给 `serein_native::Autosave`，说明存储由宿主负责 |
| `调整分栏宽度` | 两端无结果 | React `SplitLayout` 接受宽度参数。原生 `Split` 支持拖动与键盘调宽。不能承诺两端同样可拖动 |

按裸名查，React 其余 50 个全部无结果。Rust 其余 88 个有 85 个无结果，另 3 个即上表的 `Button`、`Selection`、`dialog`。`exact` 描述匹配行为，不能直接证明推荐的类型或调用方式正确。

### 能直接复用的代码

- [Atelier 的 12 份独立示例](https://github.com/Leon0555/Serein/tree/v2.3.0/apps/atelier/src/recipes)中，Skill 已引用 8 份。先复用 `menu.tsx` 与 `schedule.tsx`。另外两份 `tree.tsx` 和 `paging.tsx` 可以关联已有 `navigation.tsx`，避免重复打包。12 份已有[发布时的 Windows 编译记录](https://github.com/Leon0555/Serein/actions/runs/52606996201/job/162787180144)。
- 已有 30 项用途共用 10 份 TSX 和 4 份 Rust 示例。导入表明代码可定位，仍需核对该示例是否完整演示目标操作。例如 `progress.tsx` 含加载与进度反馈，但当前入口主要指向重试。
- 随包另有 `workspace.tsx`、`assets.rs`、`main.rs`。前两份由[打包脚本](https://github.com/Leon0555/Serein/blob/v2.3.0/tools/kit.mjs)替换示例数据位置后生成。页面用途可以直接指向已有模板，不必把整个页面包装成新控件。
- [React 接入说明](https://github.com/Leon0555/Serein/blob/v2.3.0/skills/serein/references/ui.md)已经介绍了部分查不到的控件。清单单列文档同词，便于区分缺入口与缺说明。同词仅是定位线索。

## 检索与版本基线

| 检查 | 实测结果 | 如何使用 |
| --- | --- | --- |
| 已登记查词 | 1,425 组目标与原词组合，1,269 次直接命中、144 次相关、12 次引导，期望对应全部符合 | 保留原有用途 ID 和可用路径。纠正歧义时逐项记录变化 |
| 界面标题 | 三个 React 目标各 50 项，原生 9 项 | 作为可重复的用户入口检查，逐项记录合理去向 |
| 补充中文词 | 122 个刻意侧重遗漏的词，每个目标均为 8 次直接、6 次相关、1 次引导、107 次无结果 | 发现问题用。包含框架本就没有的能力，不能推算总体成功率 |
| 公开名与带前缀的输入 | 195 个附带包名或模块名的探针均未命中 | Rust 按完整路径测试。React 的 `@serein/ui.Switch` 仅是查询写法，不能当导入语句 |

全部词表按「目标、原始输入」去重，共 **2,859 次不同查询**。相同输入可同时来自已登记词、界面标题和公开名。明细保留每种来源，行数不直接相加。对已登记词，逐项对照用途、名称、别名、符号与引导规则。检查通过只说明已有映射自洽。

| 用 `--project` 检查的随包工程 | 每个目标的组件状态 | 每个目标的整段示例状态 |
| --- | --- | --- |
| 2.3.0 普通 | 23 可用，7 可选 | 23 可用，7 可选 |
| 2.3.0 监控 | 30 可用 | 30 可用 |
| 2.2.1 普通 | 23 可用，7 可选 | 23 需升级，7 可选 |

四个目标共 12 个模板组合。[目录明细](catalog.csv)按每个目标 30 行列出结果。`optional` 说明该工程没带图表包，不能据此承诺旧版安装图表包即可使用。`upgrade-required` 若只出现在示例列，先找现有组件可用的写法，保留原宿主与版本。

## 为什么会漏掉

1. [用途清单](https://github.com/Leon0555/Serein/blob/v2.3.0/templates/assets/components.json)供 Skill 与浏览文档使用。Atelier 组件组、布局和原生导航另有名称表。手册、界面与命令缺少稳定的关联。
2. [检索实现](https://github.com/Leon0555/Serein/blob/v2.3.0/skills/serein/scripts/components.mjs)依赖登记词和忽略大小写的匹配，一个用途在每端主要描述一个符号。原生路径按 UI 模块或图表模块拼接，无法正确表达根模块自动保存、关联方法与部分组合。
3. [目录校验](https://github.com/Leon0555/Serein/blob/v2.3.0/tools/component-index.mjs)会检查登记项与示例中的符号，部分包名由固定用途决定。现有检查发现不了未登记的新增导出、页面改名，或同词命中其他类型。

## 复核口径

基于 [v2.3.0](https://github.com/Leon0555/Serein/tree/v2.3.0) 的文件树和通用 Skill 正式包。本机安装目录逐文件匹配正式 ZIP 中的 299 个文件，已核对随包组件源码和 17 份 TSX、Rust 示例。读取七个前端包的代码导出入口，用 TypeScript 检查器区分值与类型。Rust 统计 Serein 两个 crate 的公开顶层声明及明确再导出，排除第三方透传、方法、私有项和测试代码。未统计 CSS 选择器、Astryx 未经 Serein 导出的全部控件或其他协议的第三方 API。

在解压后的通用 Skill 目录，可用下面的命令抽查。已有项目优先用 `--project`。本次执行了真实离线命令和静态对照，未重新构建桌面端、操作 GUI、运行跨项目开发任务或执行升级。

```sh
node scripts/serein.mjs components "手动排序" --target desktop --json
node scripts/serein.mjs components "拖动排序" --target desktop --json
node scripts/serein.mjs components "Selection" --target native --json
node scripts/serein.mjs components "设置卡片" --target react --json
node scripts/serein.mjs components --project "assets/tauri" --json
```

[查看 2.4.0 的范围与验收](../../roadmap-next.md#scope-240)
