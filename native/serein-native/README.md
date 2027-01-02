# Serein Native

**Beautiful by default.**　生来精致。

`serein-native` 是面向 Windows 11 x64 的 Rust 桌面组件库。通过 Cargo 本地依赖提供源码，随仓库和通用 Skill 交付。可先在[原生预览](../README.md)里试用，再从下方的最小窗口开始。

[素材库组件示例](../../docs/browse.md)同时演示 `TreeList`、`breadcrumbs`、`Pagination`、`MultiSelector`、`TimeInput` 与 `CommandMenu`。复用整个管理页时，使用 `ui::AssetLibrary` 或在套件创建命令中加 `--layout assets`。

需要指标与图表时，可按需接入同版本的 [`serein-charts`](../serein-charts/)，或在套件创建命令中加 `--layout monitoring`，参见[实时监控模板](../../docs/chart-monitoring.md)。

2.2.1 的 `ui::busy_button` 在任务执行时保持原尺寸并阻止重复操作。宽度足够时显示进度环和「处理中」，短按钮保留进度环。关闭动效后进度环静止。辅助技术可读到原操作名称和处理状态。

素材库里单击文件会替换选择，Ctrl 增减，Shift 连选。空格和 Windows 自动化的 Toggle 都只切换目标文件。宿主可通过 `PageSelection::ids()` 读取操作对象。单选状态使用 SelectionItem 读取，焦点与选中分别判断。

Windows 原生界面使用 eframe 的 wgpu 后端和 Direct3D 12。使用默认 NativeOptions 即可。仅使用设计值时可关闭默认特性，不引入渲染依赖。

## 在另一个项目里使用

把 `serein-native` 目录放在应用目录旁，保留 `src/catalog.rs` 设计数据以及原项目的许可与品牌说明。应用只需在自己的 `Cargo.toml` 中增加一项依赖。

```toml
[dependencies]
serein-native = { version = "=2.3.0", path = "../serein-native" }
```

以下是一个完整窗口。新建 Rust 2024 二进制项目时，可以直接将它用作 `src/main.rs`。

```rust
use serein_native::{Preset, eframe, egui, ui};

#[derive(Default)]
struct Demo {
    surface: ui::Surface,
    count: usize,
}

impl eframe::App for Demo {
    fn ui(&mut self, root: &mut egui::Ui, frame: &mut eframe::Frame) {
        self.surface.sync(root, frame, Preset::Sunset);
        let a = self.surface.appearance(root, Preset::Sunset);
        ui::page(root, a, false, |panel| {
            ui::header(panel, a, "计数", |bar| {
                let add = ui::button(bar, a, "增加", ui::Button::Primary, Some(ui::Icon::Plus));
                ui::focus_ring(bar, a, &add);
                if add.clicked() {
                    self.count += 1;
                }
            });
            ui::card(a).show(panel, |card| {
                ui::title(card, a, &format!("当前数值  {}", self.count));
            });
        });
    }
}

fn main() -> eframe::Result {
    eframe::run_native("Demo", Default::default(), Box::new(|cc| {
        let app = Demo::default();
        app.surface.install(&cc.egui_ctx, Preset::Sunset);
        Ok(Box::new(app))
    }))
}
```

## 复用 Atelier 设计

查看可单独构建的[计数器](examples/minimal.rs)。它接受内置主题或一个设计值 JSON 文件。Atelier 的 `serein.design` v1 文件可通过 `Design::from_json` 解码，保留两套语义色。把 `Design`、`Preferences` 或 `Preset` 交给 `Surface`，字体、明暗模式、圆角、阴影与动效使用相同的解析过程。只需一次性预览时，可用 `ui::design_preview` 隔离视图样式。不要仅提取 `design.preferences()` 后丢掉自定义配色。

```rust
use serein_native::Design;

let design = Design::from_json(include_bytes!("../my.tokens.json"))?;
let appearance = design.resolve(system_dark, reduce_motion);
```

宿主可选用 `ui::FilePicker`。Windows 入口用 `eframe::Frame` 打开受当前窗口管理的文件选择器。传入 `None` 时，`ui::file_input` 自动禁用。只有 `Ok(Some(path))` 才更新已有选择，读取和写入由应用决定。[原生起步项目](../../templates/native/src/main.rs)展示普通输入、中文选词保护、快捷键和复制。

## 页面切换与动效

侧栏用 `ui::navigation_item` 绘制。每组导航使用独立的 UI 作用域，遍历开始时记住当前选中项。用 `ui::motion::page` 包住右侧页面的标题与正文，把侧栏和弹窗放在外面。页面标识应稳定，切换语言或刷新数据时保持不变。

```rust
let a = self.surface.appearance(root, self.prefs);
let mut window = ui::Workspace::new(root, a, Some(self.collapsed));
// 先处理导航，再绘制选中的页面。这里用实现 Hash 的枚举标识页面。
ui::motion::page(&mut window.content, a, self.page, |content| {
    self.render_page(content, a);
});
```

「灵动」会滑动选中底色，页面略微上移并淡入。「轻盈」切换页面时只做短淡入。「关闭」或系统要求减少动态效果时，直接显示目标状态。菜单、对话框与详情抽屉自动使用当前动效。宿主只需在每帧调用 `Surface::sync`，无需自行计时。

## 哪些行为由组件提供

| 入口 | 组件负责 | 应用负责 |
| --- | --- | --- |
| `Surface`、`Preferences` | 按[十套主题](../../docs/design.md)、明暗模式、密度、圆角、动效与阴影计算外观，读取系统偏好并设置标题栏和字体 | 持有偏好，选择窗口尺寸和图标 |
| `page`、`header`、`card`、`panel` | 页边距、标题和操作区对齐、圆角卡片、双栏内的纵向布局 | 页面结构、内容和尺寸 |
| `Workspace`、`navigation_item`、`tooltip`、`shortcut` | 可收起的侧栏、窄窗自动收纳、当前项、键盘与悬停提示、快捷键标记 | 页面、导航命令与快捷键绑定 |
| `setting_row`、`settings_card` | 设置行对齐，空间不足时上下排列 | 标签、当前值和变化后的操作 |
| `checkbox`、`switch`、`range`、`segments`、`radios` | 键盘与指针操作、选项互斥、可访问名称和状态 | 选项、取值范围和禁用条件 |
| `Autosave<T>` | 编辑合并、写入顺序、失败与重试状态 | 选择存储位置、执行写入和退出保护 |
| `button`、`busy_button`、`icon_button`、`focus_ring` | 按钮层级、图标、悬停、按压反馈和焦点框 | 命令含义、快捷键和执行结果 |
| `list`、`Row`、`Selection` | 整行滚动视口、勾选或单选、文本省略、尾部按钮、辅助技术语义 | 稳定的行标识、选中状态、数据修改与恢复 |
| `DateInput`、`DateRangeField` | 日期草稿、可选月历、闰年校验、开放端点与闭区间 | 选定默认显示月份，决定有效范围及错误处理 |
| `DataGrid<K>`、`GridRow` | 固定表头、排序、调列宽、按可见行绘制、受控勾选、行菜单 | 唯一键、列、筛选、选择集合和行命令 |
| `badge`、`status_dot`、`Tone` | 与主题相配的标签、带文字的状态点 | 可读的标签及状态含义 |
| `Drawer<K>` | 右侧详情、遮罩、滚动、关闭和回焦 | 按键值提供内容、禁用背景、决定动作结果 |
| `tabs`、`Split` | 标签页、键盘导航、双栏宽度调整、窄窗上下排列 | 当前页、列表与详情、偏好宽度 |
| `dialog_width`、`form_body`、`footer` | 遮罩、可访问名称、滚动字段区与固定操作区 | 内容、目标宽度、可恢复错误 |
| `Field`、`Quantity` | 单行、多行、带单位的整数、步进与错误提示 | 输入缓冲区、范围、业务校验 |
| `Selector` | 普通或可搜索单选、候选导航、无匹配提示 | 稳定选项值、显示名称、当前选择 |
| `EditSession<T>`、`confirm_discard` | 独立草稿、比较修改、区分取消与退出、记录和恢复焦点 | 何时验证、保存、关闭和清除输入历史 |
| `action_menu`、`MenuTrigger` | 共用命令的弹出菜单和右键菜单，跳过禁用项 | 菜单命令、适用对象与执行结果 |
| `Notice`、`banner` | 带可选动作的浮动提示、常驻错误提示 | 撤销数据和重试行为 |
| `status_panel`、`spinner`、`progress` | 状态页、忙碌提示、确定与不确定进度 | 数据来源、当前状态和恢复方式 |
| `guard_ime`、`motion` | 区分输入法选词和提交按键，平滑过渡与减少动效 | 决定何时执行命令，持有编辑会话 |

`Surface::install` 在窗口创建时调用一次。可以像示例一样传入单个 `Preset`，也可传入完整 `Preferences`，例如只更新 `prefs.theme` 就能保留当前密度和圆角。每帧先调用 `sync` 再取 `appearance`。窗口由应用持有，库不接管进程、剪贴板或文件读写。

用 `Row::show` 时，传入能跨帧保持稳定的键。会重排或删除的记录应使用记录 ID。每个尾部操作都会返回独立的响应。

表单打开时让 `page` 的第三个参数为 `true`，暂停背景控件。在应用的 `raw_input_hook` 中先调用 `guard_ime`，把返回的 `active` 留给同一次编辑的下一帧。`handling` 为真时，应跳过应用级快捷键。对话框保留关闭请求，是否丢弃草稿由应用决定。

## 组合一张表单

`Field` 接受字符串，因此清空数字、改到一半和输入非法值都不会把草稿重置为默认值。提交时再用同一个 `Quantity` 解析。下面的函数可直接放进上方示例，传入应用持有的 `String` 作为分钟数。

```rust
fn duration(ui: &mut egui::Ui, a: serein_native::Appearance, draft: &mut String) -> Option<i64> {
    let range = ui::Quantity { unit: "分钟", min: 1, max: 1440 };
    ui::Field {
        id: ui.make_persistent_id("duration"),
        label: "预计时长",
        hint: "1 至 1440",
        error: range.parse(draft).is_none().then_some("请输入有效时长"),
    }.number(ui, a, draft, range);
    range.parse(draft)
}
```

稍复杂的编辑器可以沿用[组合字段](../gallery/src/editor/fields.rs)和[编辑会话](../gallery/src/editor.rs)。每条记录使用独立草稿。按 Esc 先关闭下拉菜单，再请求关闭编辑器。每帧先用 `remember` 记录当前字段，绘制完输入区后调用 `restore_focus`，校验失败时用 `focus` 指向首个错误。保存或放弃后调用 `Field::reset` 清除该字段的撤销历史，避免下一条记录恢复出上一条的文字。临时展示确认框时要保留输入历史。

## 给已有数据加上筛选与表格

在项目里为自己的行类型实现 `GridRow`。下面的示例与上方窗口共用 `ui` 和 `egui` 导入。应用持有文件列表和选择集合。记录用稳定的整数 ID 标识，排序时勾选跟随文件。日期草稿无效时，先提示用户修正输入。

```rust
#[derive(Default)]
struct Assets {
    table: ui::DataGrid<u64>,
    selected: std::collections::BTreeSet<u64>,
    dates: ui::DateRangeField,
}

struct FileRow {
    id: u64,
    name: String,
    modified: ui::CalendarDate,
}

impl ui::GridRow for FileRow {
    type Key = u64;
    type Action = ();

    fn key(&self) -> u64 { self.id }
    fn label(&self) -> &str { &self.name }
    fn cell(&self, _: usize) -> ui::GridCell<'_> {
        ui::GridCell::WithIcon(&self.name, ui::Icon::Document)
    }
}

impl Assets {
    fn show(&mut self, view: &mut egui::Ui, a: serein_native::Appearance, rows: &[FileRow]) -> Option<u64> {
        let id = view.make_persistent_id("assets");
        if self.dates.show(view, a, id.with("dates")) {
            self.selected.clear();
            self.table.scroll_to_start();
        }
        let range = match self.dates.validated() {
            Ok(range) => range,
            Err(issue) => {
                view.colored_label(ui::color(a.negative), issue.message());
                return None;
            }
        };
        let columns = [ui::GridColumn { label: "文件", min: 120., weight: 1. }];
        let hits = rows.iter().filter(|r| range.contains(r.modified));
        let action = self.table.show(view, a, id, "素材", &columns, hits, &mut self.selected);
        match action {
            Some(ui::GridEvent::Open { key, .. }) => Some(key),
            _ => None,
        }
    }
}
```

- **日期**　`DateInput` 接受单日，`DateRangeField` 接受起止日期。`validated()` 区分留空与错误。`show_calendar` 额外接受一个 `CalendarDate`，作为空白时的定位日期。此日期可以来自业务数据，组件不读取系统时钟。
- **选择与滚动**　给表格预留有界高度，表格内部滚动。传入完整的匹配集合，表头全选只作用于这个集合。上例改变条件时主动清空勾选。组件保留应用传入的其他键。表格按可见行绘制，筛选与排序仍需访问数据集。180 条记录是行为示例。
- **列和命令**　默认按 `GridCell::value` 排序，数值列可重写 `compare`。在 `actions` 提供命令，右键、行尾按钮和 `Shift + F10` 会返回同一种 `GridEvent::Action`。
- **详情与回焦**　把事件中的 `key` 和 `origin` 交给 `Drawer::open`。根据 `is_open()` 禁用工作区，在工作区外逐帧调用 `Drawer::show`，包括刚关闭的第一帧。若动作改变行的位置，调用 `DataGrid::reveal(key)` 让它重新进入视口。
- **批量操作**　只保存实际发生变化的键。应用负责写入和撤销顺序，再把动作接到 `Notice`。可参考[记录管理](../gallery/src/manager.rs)及[详情视图](../gallery/src/manager/detail.rs)。

## 沿用实验版的组合

在 2.0 中，`Preset::Ocean` 只选择海洋配色。项目希望保留「海洋 · 紧凑」按钮时，直接传入下列偏好。若只切换颜色，请在已有偏好上改 `theme`，保留用户选定的密度。

```rust
use serein_native::{Density, Preferences, Preset};

let ocean_compact = Preferences {
    theme: Preset::Ocean,
    density: Density::Compact,
    ..Preferences::default()
};
```

## 保存修改

将最新快照交给 `edit`，按 `wake_after` 安排下一次检查。`next` 返回待写快照后，宿主用独立任务写入，并在结束时调用 `finish` 交回原编号和结果。成功只确认该次写入，期间的新修改仍待保存。失败后用 `retry` 立即写入最新草稿。关闭窗口时调用 `flush`，等待队列完成并处理失败。参见[预览程序的存储实现](../gallery/src/storage.rs)。

## 验证边界

默认启用 egui、eframe 和 Glow，使用 Windows 系统字体和标题栏。关掉默认特性时，仍可使用 `Preferences::resolve` 和 `Autosave<T>`，无需加载窗口或绘制依赖。该接口尚未承诺跨版本兼容，也没有验证 macOS、Linux 或与 Web 组件逐项等价。
