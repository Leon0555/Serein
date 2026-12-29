use super::*;
use egui::{Align, Key, Layout, Response};
use kit::{Button, Icon, Segment};

/// Read by stable category ID. The same state works for bar and donut charts.
#[derive(Default)]
pub struct ReadingState {
    key: Option<String>,
    pinned: bool,
}
impl ReadingState {
    pub fn clear(&mut self) {
        self.key = None;
        self.pinned = false
    }
    pub fn pinned(&self) -> bool {
        self.pinned
    }
    pub(super) fn inspect(
        &mut self,
        ui: &Ui,
        r: &Response,
        keys: &[&str],
        hit: impl Fn(Pos2) -> Option<usize>,
    ) -> Option<usize> {
        let old = keys
            .iter()
            .position(|key| Some(*key) == self.key.as_deref());
        if old.is_none() {
            self.clear()
        }
        let i = old.unwrap_or(0);
        let mut next = old;
        let previous = self.pinned;
        if r.has_focus() {
            ui.memory_mut(|m| {
                m.set_focus_lock_filter(
                    r.id,
                    egui::EventFilter {
                        horizontal_arrows: true,
                        vertical_arrows: true,
                        escape: true,
                        ..Default::default()
                    },
                )
            });
            ui.input_mut(|input| {
                let mut key = |k| input.consume_key(egui::Modifiers::NONE, k);
                if key(Key::Escape) {
                    self.pinned = false;
                    next = None
                } else if key(Key::Home) {
                    next = Some(0)
                } else if key(Key::End) {
                    next = Some(keys.len() - 1)
                } else if key(Key::ArrowLeft) || key(Key::ArrowUp) {
                    next = Some(i.saturating_sub(1))
                } else if key(Key::ArrowRight) || key(Key::ArrowDown) {
                    next = Some((i + 1).min(keys.len() - 1))
                }
            });
        }
        if r.clicked() {
            r.request_focus();
            if let Some(n) = r.interact_pointer_pos().map_or(Some(i), &hit) {
                self.pinned = !(self.pinned && n == i);
                next = self.pinned.then_some(n);
            }
        } else if !self.pinned && next == old {
            if !r.hovered() && !r.has_focus() {
                next = None
            } else if ui.input(|i| {
                i.events
                    .iter()
                    .any(|e| matches!(e, egui::Event::PointerMoved(_)))
            }) {
                next = r.hover_pos().and_then(hit)
            }
        }
        if next != old || previous != self.pinned {
            self.key = next.map(|i| keys[i].to_owned());
            ui.ctx().request_repaint()
        }
        next
    }
}
pub(super) fn describe(ui: &Ui, r: &Response, title: &str, i: usize, len: usize, reading: String) {
    r.widget_info(|| WidgetInfo::slider(ui.is_enabled(), i as f64, title));
    ui.ctx().accesskit_node_builder(r.id, |node| {
        node.set_description(reading.clone());
        node.set_value(reading);
        node.set_min_numeric_value(0.);
        node.set_max_numeric_value((len - 1) as f64);
    });
}
pub(super) fn caption(
    ui: &Ui,
    pos: Pos2,
    align: Align2,
    text: &str,
    size: f32,
    ink: Color32,
) -> Rect {
    ui.painter()
        .text(pos, align, text, FontId::proportional(size), ink)
}
pub(super) fn chart_card(ui: &mut Ui, a: Appearance, content: impl FnOnce(&mut Ui)) {
    let pad = 16;
    kit::card(a)
        .fill(color(a.base))
        .inner_margin(egui::Margin::same(pad))
        .show(ui, |ui| {
            ui.set_width(ui.available_width());
            ui.spacing_mut().item_spacing.y = 12.;
            content(ui);
        });
}
pub(super) fn dot(ui: &Ui, center: Pos2, c: Color32, i: usize) {
    if i == 0 {
        ui.painter().circle_filled(center, 4., c);
    } else if i == 1 {
        ui.painter()
            .rect_filled(Rect::from_center_size(center, vec2(8., 8.)), 2, c);
    } else {
        ui.painter().add(Shape::convex_polygon(
            vec![
                center + vec2(-5., 0.),
                center + vec2(0., -5.),
                center + vec2(5., 0.),
                center + vec2(0., 5.),
            ],
            c,
            Stroke::NONE,
        ));
    }
}

#[derive(Clone, Copy)]
pub struct BarItem<'a> {
    pub id: &'a str,
    pub label: &'a str,
    pub values: [f64; 2],
}
pub struct BarChart<'a> {
    pub title: &'a str,
    pub items: &'a [BarItem<'a>],
    pub series: [&'a str; 2],
}
pub struct BarView {
    pub vertical: bool,
    pub stacked: bool,
    pub reading: ReadingState,
}
impl Default for BarView {
    fn default() -> Self {
        Self {
            vertical: false,
            stacked: true,
            reading: ReadingState::default(),
        }
    }
}
fn amount(x: f64) -> String {
    number(Some(x), 0)
}
impl BarChart<'_> {
    pub fn show(&self, ui: &mut Ui, a: Appearance, state: &mut BarView) {
        if self.items.is_empty() {
            ui.label("暂无数据");
            state.reading.clear();
            return;
        }
        chart_card(ui, a, |ui| {
            ui.allocate_ui_with_layout(
                vec2(ui.available_width(), a.button as f32),
                Layout::left_to_right(Align::Center),
                |ui| {
                    kit::title(ui, a, self.title);
                    ui.with_layout(Layout::right_to_left(Align::Center), |ui| {
                        ui.spacing_mut().item_spacing.x = 6.;
                        let icon = (ui.available_width() > 202.).then_some(Icon::Layers);
                        let b = kit::button(
                            ui,
                            a,
                            "堆叠",
                            if state.stacked {
                                Button::Accent
                            } else {
                                Button::Quiet
                            },
                            icon,
                        );
                        b.widget_info(|| {
                            WidgetInfo::selected(
                                egui::Role::Button,
                                ui.is_enabled(),
                                state.stacked,
                                "堆叠",
                            )
                        });
                        kit::focus_ring(ui, a, &b);
                        if b.clicked() {
                            state.stacked = !state.stacked
                        }
                        kit::segments(
                            ui,
                            a,
                            "orientation",
                            &mut state.vertical,
                            &[Segment::new(false, "横条"), Segment::new(true, "竖柱")],
                        );
                    });
                },
            );
            let (rect, r) =
                ui.allocate_exact_size(vec2(ui.available_width(), 162.), Sense::click());
            let r = r.on_hover_cursor(egui::CursorIcon::Crosshair);
            let vertical = state.vertical;
            let n = self.items.len();
            let band = if vertical {
                rect.width()
            } else {
                rect.height()
            } / n as f32;
            let keys: Vec<_> = self.items.iter().map(|s| s.id).collect();
            let selected = state.reading.inspect(ui, &r, &keys, |p| {
                let t = if vertical {
                    p.x - rect.left()
                } else {
                    p.y - rect.top()
                };
                Some(((t / band) as usize).min(n - 1))
            });
            let plot = if vertical {
                rect.shrink2(vec2(0., 24.))
            } else {
                Rect::from_min_max(rect.min + vec2(74., 0.), rect.max - vec2(62., 0.))
            };
            let maximum = self
                .items
                .iter()
                .map(|v| {
                    if state.stacked {
                        v.values.iter().sum()
                    } else {
                        v.values[0].max(v.values[1])
                    }
                })
                .fold(1., f64::max);
            let scale = if vertical {
                plot.height()
            } else {
                plot.width()
            }
            .max(1.)
                / maximum as f32;
            for (i, item) in self.items.iter().enumerate() {
                let center = (i as f32 + 0.5) * band;
                let x = plot.left() + center;
                let y = plot.top() + center;
                let active = selected.is_none_or(|j| j == i);
                let height = if state.stacked {
                    item.values.iter().sum()
                } else {
                    item.values[0].max(item.values[1])
                };
                let total = amount(item.values.iter().sum());
                if vertical {
                    caption(
                        ui,
                        pos2(x, rect.bottom() - 9.),
                        Align2::CENTER_CENTER,
                        item.label,
                        if band < 63. { 12. } else { 13. },
                        color(a.nav_ink),
                    );
                    caption(
                        ui,
                        pos2(x, plot.bottom() - height as f32 * scale - 12.),
                        Align2::CENTER_CENTER,
                        &total,
                        12.,
                        color(a.ink),
                    );
                } else {
                    caption(
                        ui,
                        pos2(rect.left(), y),
                        Align2::LEFT_CENTER,
                        item.label,
                        13.,
                        color(a.nav_ink),
                    );
                    caption(
                        ui,
                        pos2(rect.right(), y),
                        Align2::RIGHT_CENTER,
                        &total,
                        13.,
                        color(a.ink),
                    );
                }
                // Draw both fills in a shared band. Only the exposed ends have a radius.
                for j in 0..2 {
                    let value = item.values[j];
                    if value <= 0. {
                        continue;
                    }
                    let length = (value as f32 * scale).max(0.5);
                    let offset = if state.stacked && j > 0 {
                        item.values[0] as f32 * scale
                    } else {
                        0.
                    };
                    let thickness = if state.stacked {
                        (band * 0.4).min(if vertical { 38. } else { 17. })
                    } else {
                        (band * 0.22).min(if vertical { 20. } else { 9. })
                    };
                    let delta = if state.stacked {
                        0.
                    } else {
                        (j as f32 - 0.5) * thickness * 1.28
                    };
                    let bar = if vertical {
                        Rect::from_min_size(
                            pos2(x + delta - thickness / 2., plot.bottom() - offset - length),
                            vec2(thickness, length),
                        )
                    } else {
                        Rect::from_min_size(
                            pos2(plot.left() + offset, y + delta - thickness / 2.),
                            vec2(length, thickness),
                        )
                    };
                    let radius = (thickness / 2.).min(5.).min(length / 2.) as u8;
                    let lo = if offset > 0. { 0 } else { radius };
                    let hi = if state.stacked && j == 0 && item.values[1] > 0. {
                        0
                    } else {
                        radius
                    };
                    let corners = if vertical {
                        egui::CornerRadius {
                            nw: hi,
                            ne: hi,
                            sw: lo,
                            se: lo,
                        }
                    } else {
                        egui::CornerRadius {
                            nw: lo,
                            sw: lo,
                            ne: hi,
                            se: hi,
                        }
                    };
                    ui.painter().rect_filled(
                        bar,
                        corners,
                        ink(a, j == 1).gamma_multiply(if active { 0.94 } else { 0.4 }),
                    );
                }
            }
            let k = selected.unwrap_or(0);
            let item = self.items[k];
            describe(
                ui,
                &r,
                self.title,
                k,
                n,
                format!(
                    "{}，{} {}，{} {}，合计 {}",
                    item.label,
                    self.series[0],
                    amount(item.values[0]),
                    self.series[1],
                    amount(item.values[1]),
                    amount(item.values.iter().sum())
                ),
            );
            kit::focus_ring(ui, a, &r);
            let (foot, _) = ui.allocate_exact_size(vec2(ui.available_width(), 22.), Sense::hover());
            let mut x = foot.left() + 4.;
            for j in 0..2 {
                let v = selected.map_or_else(
                    || self.items.iter().map(|item| item.values[j]).sum(),
                    |i| self.items[i].values[j],
                );
                let p = pos2(x, foot.center().y);
                dot(ui, p, ink(a, j == 1), j);
                x = caption(
                    ui,
                    p + vec2(10., 0.),
                    Align2::LEFT_CENTER,
                    &format!("{} {}", self.series[j], amount(v)),
                    12.,
                    color(a.nav_ink),
                )
                .right()
                    + 20.;
            }
            let label = selected.map_or("全部服务", |i| self.items[i].label);
            let label = if state.reading.pinned {
                format!("已固定 · {label}")
            } else {
                label.to_owned()
            };
            if foot.right() - x > label.chars().count() as f32 * 12. {
                caption(
                    ui,
                    foot.right_center(),
                    Align2::RIGHT_CENTER,
                    &label,
                    12.,
                    color(a.muted),
                );
            }
        });
    }
}
