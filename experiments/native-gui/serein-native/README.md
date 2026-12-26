# Serein Native

**Beautiful by default.**　生来精致。

这是面向 Windows 11 x64 的 Rust 原生组件实验。两个独立的桌面程序通过 Cargo 路径依赖共用这份源码。接口仍在验证中，`publish = false`，目前只提供源码接入。

## 在另一个项目里使用

把 `serein-native` 目录放在应用目录旁。保留 `src/generated` 中的两份设计导出以及原项目的许可与品牌说明。应用只需在自己的 `Cargo.toml` 中增加一项依赖。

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
| `Surface`、`Preset` | 读取系统明暗与动画偏好，设置标题栏、字体与动效 | 选择落日或海洋，设置窗口尺寸和图标 |
| `page`、`header`、`card`、`panel` | 页边距、标题和操作区对齐、圆角卡片、双栏内的纵向布局 | 页面结构、内容和尺寸 |
| `button`、`Icon`、`focus_ring` | 按钮层级、图标、悬停、按压反馈和焦点框 | 命令含义、快捷键和执行结果 |
| `list`、`Row`、`Selection` | 整行滚动视口、勾选或单选、文本省略、尾部按钮、辅助技术语义 | 稳定的行标识、选中状态、数据修改与恢复 |
| `dialog`、`Field`、`footer` | 遮罩、对话框名称、输入边框、错误提示、底部操作区 | 草稿、验证、初始焦点、取消和提交策略 |
| `guard_ime`、`motion` | 区分输入法选词和提交按键，平滑过渡与减少动效 | 决定何时执行命令，持有编辑会话 |

`Surface::install` 在窗口创建时调用一次。每帧先调用 `sync` 再取 `appearance`。窗口由应用持有，库不接管进程、剪贴板或文件读写。

用 `Row::show` 时，传入能跨帧保持稳定的键。会重排或删除的记录应使用记录 ID。单选色板只在末尾追加，已有行的位置不会改变。每个尾部操作都会返回独立的响应。

表单打开时让 `page` 的第三个参数为 `true`，暂停背景控件。在应用的 `raw_input_hook` 中先调用 `guard_ime`，把返回的 `active` 留给同一次编辑的下一帧。`handling` 为真时，应跳过应用级快捷键。对话框保留关闭请求，是否丢弃草稿由应用决定。

## 验证边界

默认启用 egui、eframe 和 Glow，使用 Windows 系统字体和标题栏。关掉默认特性时，仅保留 Rust 设计参数，供其他渲染器读取。该接口尚未承诺跨版本兼容，也没有验证 macOS、Linux 或与 Web 组件逐项等价。
