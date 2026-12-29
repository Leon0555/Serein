//! Interactive examples consume the public components. Their state belongs to this page.
use crate::appearance::section;
use serein_native::{
    Appearance,
    egui::{RichText, Ui, vec2},
    ui::{self as kit, Button, Icon, Segment, color},
};

#[derive(Default)]
pub struct Examples {
    order: Vec<(String, String)>,
    previous: Option<Vec<(String, String)>>,
    disabled: bool,
    busy: bool,
    checked: bool,
    radio: u8,
    switch: bool,
    selection: u8,
    number: u16,
    last: Option<(&'static str, u32)>,
}

impl Examples {
    pub fn show(&mut self, ui: &mut Ui, a: Appearance) {
        section(ui, a, "按钮", |ui| {
            if let Some((name, count)) = self.last {
                ui.label(
                    RichText::new(format!("{name} · 已触发 {count} 次"))
                        .color(color(a.muted))
                        .size(a.caption as f32),
                );
            }
        });
        kit::settings_card(ui, a, |ui| {
            ui.add_space(15.);
            let mut activated = None;
            ui.add_enabled_ui(!self.disabled, |ui| {
                ui.horizontal_wrapped(|ui| {
                    ui.spacing_mut().item_spacing = vec2(12., 10.);
                    if kit::busy_button(ui, a, "主要按钮", Button::Primary, self.busy).clicked()
                    {
                        activated = Some("主要按钮");
                    }
                    for (name, kind) in [
                        ("次要按钮", Button::Secondary),
                        ("透明按钮", Button::Quiet),
                        ("危险按钮", Button::Danger),
                        ("文字按钮", Button::Text),
                    ] {
                        let r = kit::button(ui, a, name, kind, None);
                        kit::focus_ring(ui, a, &r);
                        if r.clicked() {
                            activated = Some(name);
                        }
                    }
                    if kit::icon_button(ui, a, "添加", Icon::Plus).clicked() {
                        activated = Some("图标按钮");
                    }
                });
            });
            if let Some(name) = activated {
                let n = match self.last {
                    Some((last, count)) if last == name => count + 1,
                    _ => 1,
                };
                self.last = Some((name, n));
            }
            ui.add_space(16.);
            kit::rule(ui, a);
            ui.add_space(6.);
            ui.horizontal(|ui| {
                ui.spacing_mut().item_spacing.x = 24.;
                kit::checkbox(ui, a, "禁用按钮", &mut self.disabled);
                kit::checkbox(ui, a, "主按钮加载中", &mut self.busy);
            });
            ui.add_space(6.);
        });
        ui.add_space(15.);
        section(ui, a, "章节顺序", |ui| {
            let undo = ui
                .add_enabled_ui(self.previous.is_some(), |ui| {
                    kit::button(ui, a, "撤销排序", Button::Quiet, Some(Icon::Undo))
                })
                .inner;
            kit::focus_ring(ui, a, &undo);
            if undo.clicked()
                && let Some(previous) = self.previous.take()
            {
                self.order = previous;
            }
        });
        kit::settings_card(ui, a, |ui| {
            if self.order.is_empty() {
                self.order = ["封面", "正文", "附录"]
                    .iter()
                    .enumerate()
                    .map(|(i, n)| (i.to_string(), n.to_string()))
                    .collect();
            }
            let before = self.order.clone();
            if kit::reorder_list(ui, a, &mut self.order) {
                self.previous = Some(before)
            }
        });
        ui.add_space(15.);
        section(ui, a, "选择与调节", |_| {});
        kit::settings_card(ui, a, |ui| {
            kit::setting_row(ui, a, Icon::Layers, "复选框", false, |ui| {
                kit::checkbox(ui, a, "包含子文件夹", &mut self.checked);
            });
            kit::setting_row(ui, a, Icon::Palette, "单选项", false, |ui| {
                kit::radios(
                    ui,
                    a,
                    "format",
                    &mut self.radio,
                    &[(0, "PNG"), (1, "JPG"), (2, "SVG")],
                );
            });
            kit::setting_row(ui, a, Icon::Grid, "分段选择", false, |ui| {
                kit::segments(
                    ui,
                    a,
                    "layout",
                    &mut self.selection,
                    &[
                        Segment::new(0, "列表"),
                        Segment::new(1, "网格"),
                        Segment::new(2, "详情"),
                    ],
                );
            });
            kit::setting_row(ui, a, Icon::Sliders, "滑块", false, |ui| {
                kit::range(ui, a, "缩放比例", &mut self.number, 0..=100, "%");
            });
            kit::setting_row(ui, a, Icon::Bolt, "开关", true, |ui| {
                kit::switch(ui, a, "开关", &mut self.switch);
            });
        });
    }
}
