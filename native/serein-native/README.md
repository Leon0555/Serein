# Serein Native

**Beautiful by default.**　生来精致。

`serein-native` 是面向 Windows 11 x64 的 Rust 桌面组件库。当前为 2.0.0-alpha.1 开发预览，接口仍可能调整，仅提供源码接入。可先在[外观设置预览](../README.md)里试用，再从下方的最小窗口开始。

## 在另一个项目里使用

把 `serein-native` 目录放在应用目录旁，保留 `src/catalog.rs` 设计数据以及原项目的许可与品牌说明。应用只需在自己的 `Cargo.toml` 中增加一项依赖。

```toml
[dependencies]
serein-native = { path = "../serein-native" }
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

## 哪些行为由组件提供

| 入口 | 组件负责 | 应用负责 |
| --- | --- | --- |
| `Surface`、`Preferences` | 按五套主题、明暗模式、密度、圆角、动效与阴影计算外观，读取系统偏好并设置标题栏和字体 | 持有偏好，选择窗口尺寸和图标 |
| `page`、`header`、`card`、`panel` | 页边距、标题和操作区对齐、圆角卡片、双栏内的纵向布局 | 页面结构、内容和尺寸 |
| `Workspace`、`navigation_item`、`tooltip`、`shortcut` | 可收起的侧栏、窄窗自动收纳、当前项、键盘与悬停提示、快捷键标记 | 页面、导航命令与快捷键绑定 |
| `setting_row`、`settings_card` | 设置行对齐，空间不足时上下排列 | 标签、当前值和变化后的操作 |
| `checkbox`、`switch`、`range`、`segments`、`radios` | 键盘与指针操作、选项互斥、可访问名称和状态 | 选项、取值范围和禁用条件 |
| `Autosave<T>` | 编辑合并、写入顺序、失败与重试状态 | 选择存储位置、执行写入和退出保护 |
| `button`、`busy_button`、`icon_button`、`focus_ring` | 按钮层级、图标、悬停、按压反馈和焦点框 | 命令含义、快捷键和执行结果 |
| `list`、`Row`、`Selection` | 整行滚动视口、勾选或单选、文本省略、尾部按钮、辅助技术语义 | 稳定的行标识、选中状态、数据修改与恢复 |
| `dialog`、`Field`、`footer` | 遮罩、对话框名称、输入边框、错误提示、底部操作区 | 草稿、验证、初始焦点、取消和提交策略 |
| `guard_ime`、`motion` | 区分输入法选词和提交按键，平滑过渡与减少动效 | 决定何时执行命令，持有编辑会话 |

`Surface::install` 在窗口创建时调用一次。可以像示例一样传入单个 `Preset`，也可传入完整 `Preferences`，例如只更新 `prefs.theme` 就能保留当前密度和圆角。每帧先调用 `sync` 再取 `appearance`。窗口由应用持有，库不接管进程、剪贴板或文件读写。

用 `Row::show` 时，传入能跨帧保持稳定的键。会重排或删除的记录应使用记录 ID。每个尾部操作都会返回独立的响应。

表单打开时让 `page` 的第三个参数为 `true`，暂停背景控件。在应用的 `raw_input_hook` 中先调用 `guard_ime`，把返回的 `active` 留给同一次编辑的下一帧。`handling` 为真时，应跳过应用级快捷键。对话框保留关闭请求，是否丢弃草稿由应用决定。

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
