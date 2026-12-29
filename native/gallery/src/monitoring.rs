use super::monitor_data::{Feed, Scenario, Summary};
use super::monitor_table::{amount, events, latency};
use serein_charts::{
    BarChart, BarItem, BarView, DonutChart, ReadingState, Slice, TimeRangePicker, clock,
    series_color, sparkline,
};
use serein_native::{
    Appearance,
    egui::{self, Align, Align2, FontId, Layout, Rect, Sense, Ui, WidgetInfo, pos2, vec2},
    ui::{self as kit, Button, Icon, Selector, Tone, color},
};
use std::time::{Duration, Instant};

#[derive(Default)]
pub struct Monitoring {
    feed: Feed,
    origin: Option<Instant>,
    minute: usize,
    picker: TimeRangePicker,
    scenario: Scenario,
    previous: Scenario,
    group: super::monitor_table::Group,
    cursor: serein_charts::Cursor,
    bars: BarView,
    ring: ReadingState,
}
impl Monitoring {
    pub fn editing(&self) -> bool {
        self.picker.editing()
    }
    pub fn overlay(&mut self, ctx: &egui::Context, a: Appearance) {
        self.picker.overlay(ctx, a, &self.feed.zone, self.minute);
    }
    fn update_clock(&mut self, ctx: &egui::Context) {
        let elapsed = self.origin.get_or_insert_with(Instant::now).elapsed();
        if self.scenario.locked() {
            return;
        }
        let seconds = self.feed.seconds_per_minute.max(1);
        self.minute = self.feed.latest() + (elapsed.as_secs() / seconds) as usize;
        if self.picker.value.live() {
            ctx.request_repaint_after(Duration::from_secs(seconds - elapsed.as_secs() % seconds));
        }
    }
    fn source(&mut self, ui: &mut Ui, a: Appearance) {
        let options = [
            Scenario::Normal,
            Scenario::Partial,
            Scenario::Empty,
            Scenario::Expired,
            Scenario::Failed,
        ]
        .map(|s| (s, s.label()));
        let mut selected = Some(self.scenario);
        let selector = Selector {
            id: ui.make_persistent_id("monitor-source"),
            label: "模拟场景",
            placeholder: "模拟数据",
            options: &options,
            searchable: false,
        };
        selector.inline(ui, a, &mut selected);
        if let Some(next) = selected
            && next != self.scenario
        {
            if !self.scenario.locked() {
                self.previous = self.scenario
            }
            self.scenario = next;
            ui.ctx().request_repaint();
        }
    }
    fn controls(&mut self, ui: &mut Ui, a: Appearance) {
        let was = self.picker.value.live();
        ui.add_enabled_ui(!self.scenario.locked(), |ui| {
            self.picker.show(ui, a, self.minute);
        });
        if !was && self.picker.value.live() {
            self.bars.reading.clear();
            self.ring.clear();
            self.cursor.clear();
        }
    }
    fn toolbar(&mut self, ui: &mut Ui, a: Appearance, data: &Summary) {
        let width = ui.available_width();
        let locked = self.scenario.locked();
        let size = vec2(width, a.button as f32);
        let (start, end) = self.picker.value.bounds(self.minute);
        // Reserve the same row for recovery in every data state.
        let narrow = width < 866.;
        let (label, tone) = if locked {
            (self.scenario.label(), Tone::Negative)
        } else if data.empty() {
            ("无采样", Tone::Neutral)
        } else if self.picker.value.live() {
            ("实时", Tone::Positive)
        } else {
            ("已暂停", Tone::Neutral)
        };
        ui.allocate_ui_with_layout(size, Layout::left_to_right(Align::Center), |ui| {
            ui.spacing_mut().item_spacing.x = 9.;
            kit::status_dot(ui, a, label, tone);
            if locked && !data.empty() {
                ui.colored_label(color(a.muted), "上次采样");
            }
            ui.colored_label(
                color(a.nav_ink),
                format!("{} – {}", clock(start), clock(end)),
            );
            ui.colored_label(color(a.muted), &self.feed.zone);
            if locked {
                let retry = kit::button(
                    ui,
                    a,
                    if self.scenario == Scenario::Expired {
                        "刷新"
                    } else {
                        "重试"
                    },
                    Button::Text,
                    Some(Icon::Refresh),
                );
                kit::focus_ring(ui, a, &retry);
                if retry.clicked() {
                    self.scenario = Scenario::Normal;
                }
            } else if data.gaps > 0 && !data.empty() {
                ui.colored_label(color(a.negative), format!("缺测 {} 分钟", data.gaps));
            }
            ui.with_layout(Layout::right_to_left(Align::Center), |ui| {
                ui.allocate_ui_with_layout(
                    vec2(128., a.button as f32),
                    Layout::top_down(Align::Min),
                    |ui| self.source(ui, a),
                );
                if !narrow {
                    ui.allocate_ui_with_layout(
                        vec2(421., a.button as f32),
                        Layout::left_to_right(Align::Center),
                        |ui| self.controls(ui, a),
                    );
                }
            });
        });
        if narrow {
            ui.allocate_ui_with_layout(size, Layout::left_to_right(Align::Center), |ui| {
                self.controls(ui, a)
            });
        }
    }
    pub fn show(&mut self, ui: &mut Ui, a: Appearance) {
        self.update_clock(ui.ctx());
        ui.spacing_mut().item_spacing = vec2(10., 14.);
        let source = if self.scenario.locked() {
            self.previous
        } else {
            self.scenario
        };
        let range = self.picker.value.bounds(self.minute);
        let data = self.feed.summarize(range, source);
        let before = (self.picker.value, self.scenario);
        self.toolbar(ui, a, &data);
        if before != (self.picker.value, self.scenario) {
            ui.ctx().request_repaint();
        }
        if data.empty() {
            self.bars.reading.clear();
            self.ring.clear();
            self.cursor.clear();
            ui.vertical_centered(|ui| {
                ui.add_space(108.);
                kit::title(ui, a, "暂无数据");
                let outside = self.feed.summarize(range, Scenario::Normal).empty();
                let b = kit::button(
                    ui,
                    a,
                    if outside {
                        "回到最新时段"
                    } else {
                        "恢复数据"
                    },
                    Button::Secondary,
                    None,
                );
                kit::focus_ring(ui, a, &b);
                if b.clicked() {
                    self.scenario = Scenario::Normal;
                    if outside {
                        self.picker.value.resume();
                    }
                    ui.ctx().request_repaint()
                }
            });
            return;
        }
        metrics(ui, a, &data);
        let items: Vec<_> = self
            .feed
            .services
            .iter()
            .zip(&data.services)
            .map(|(s, v)| BarItem {
                id: &s.id,
                label: &s.label,
                values: [v.desktop as f64, v.web as f64],
            })
            .collect();
        let bars = BarChart {
            title: "服务请求",
            items: &items,
            series: ["桌面端", "网页端"],
        };
        let total = data.total;
        let donut = DonutChart {
            title: "处理结果",
            center: "完成率",
            items: [
                Slice {
                    id: "completed",
                    label: "已完成",
                    value: total.completed as f64,
                },
                Slice {
                    id: "pending",
                    label: "排队中",
                    value: total.pending() as f64,
                },
                Slice {
                    id: "failed",
                    label: "失败",
                    value: total.failed as f64,
                },
            ],
        };
        let w = ui.available_width();
        if w < 670. {
            bars.show(ui, a, &mut self.bars);
            donut.show(ui, a, &mut self.ring)
        } else {
            let left = ((w - 16.) * 0.55).floor();
            let h = a.button as f32 + 242.;
            ui.allocate_ui_with_layout(vec2(w, h), Layout::left_to_right(Align::Min), |ui| {
                ui.spacing_mut().item_spacing.x = 16.;
                ui.allocate_ui_with_layout(vec2(left, h), Layout::top_down(Align::Min), |ui| {
                    bars.show(ui, a, &mut self.bars)
                });
                ui.allocate_ui_with_layout(
                    vec2(w - 16. - left, h),
                    Layout::top_down(Align::Min),
                    |ui| donut.show(ui, a, &mut self.ring),
                );
            });
        }
        events(
            ui,
            a,
            &data,
            &self.feed.services,
            &mut self.group,
            &mut self.cursor,
        );
        if (self.bars.reading.pinned() || self.ring.pinned() || self.cursor.pinned())
            && self.picker.value.live()
        {
            self.picker.value.pause(self.minute);
            ui.ctx().request_repaint();
        }
    }
}
fn metrics(ui: &mut Ui, a: Appearance, data: &Summary) {
    let w = ui.available_width();
    let (r, _) = ui.allocate_exact_size(vec2(w, 84.), Sense::hover());
    ui.painter().rect(
        r,
        a.card_radius as u8,
        color(a.panel),
        egui::Stroke::new(1., color(a.stroke)),
        egui::StrokeKind::Inside,
    );
    let pad = if w < 760. { 14. } else { 20. };
    let step = w / 3.;
    let total = data.total;
    for (i, (name, value)) in [
        ("请求总量", amount(total.count())),
        ("已完成", amount(total.completed)),
        ("平均耗时", latency(total)),
    ]
    .into_iter()
    .enumerate()
    {
        let x = r.left() + i as f32 * step;
        let y = r.center().y;
        if i != 0 {
            ui.painter().line_segment(
                [pos2(x, y - 24.), pos2(x, y + 24.)],
                egui::Stroke::new(1., color(a.separator)),
            );
        }
        let cell = Rect::from_min_size(pos2(x, r.top()), vec2(step, r.height()));
        let info = ui.interact(cell, ui.make_persistent_id(("metric", i)), Sense::hover());
        info.widget_info(|| {
            WidgetInfo::labeled(egui::Role::Label, true, format!("{name} {value}"))
        });
        ui.painter().text(
            pos2(x + pad, y - 16.),
            Align2::LEFT_CENTER,
            name,
            FontId::proportional(13.),
            color(a.muted),
        );
        let font = egui::FontId::new(
            (step * 0.088).clamp(21., 27.),
            egui::TextStyle::Heading.resolve(ui.style()).family,
        );
        let text = ui.painter().text(
            pos2(x + pad, y + 11.),
            Align2::LEFT_CENTER,
            value,
            font,
            color(a.ink),
        );
        let width = (cell.right() - pad - text.right() - 16.)
            .min(112.)
            .min(step * 0.38);
        if width >= 44. {
            let rect =
                Rect::from_min_size(pos2(cell.right() - pad - width, y - 16.), vec2(width, 32.));
            let series: Vec<_> = data
                .rows
                .iter()
                .rev()
                .map(|r| {
                    r.value.and_then(|v| match i {
                        0 => Some(v.count() as f64),
                        1 => Some(v.completed as f64),
                        _ => v.average(),
                    })
                })
                .collect();
            sparkline(
                ui,
                rect,
                &series,
                if i < 2 {
                    series_color(a, i == 1)
                } else {
                    color(a.muted)
                },
                true,
            );
        }
    }
}
