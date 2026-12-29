//! Independent example for a native monitoring project. Copy to src/bin/charts.rs.
use serein_charts::{
    BarChart, BarItem, BarView, Cursor, Detail, DonutChart, Metric, ReadingState, Series, Slice,
    TimeRangePicker, Trend, clock, progress_ring, sparkline,
};
use serein_native::{
    Preferences, eframe,
    egui::{self, Ui, vec2},
    ui::{self as kit, color},
};

#[derive(Default)]
struct Example {
    surface: kit::Surface,
    picker: TimeRangePicker,
    cursor: Cursor,
    bars: BarView,
    ring: ReadingState,
}
impl eframe::App for Example {
    fn ui(&mut self, ui: &mut Ui, frame: &mut eframe::Frame) {
        let now = 899; // Replace with the host's absolute UTC+8 minute key.
        self.surface.sync(ui, frame, Preferences::default());
        let a = self.surface.appearance(ui, Preferences::default());
        if self.picker.editing() {
            ui.disable();
            ui.set_opacity(1.);
        }
        let was_live = self.picker.value.live();
        ui.horizontal(|ui| self.picker.show(ui, a, now));
        if !was_live && self.picker.value.live() {
            self.cursor.clear();
            self.bars.reading.clear();
            self.ring.clear()
        }
        let (first, last) = self.picker.value.bounds(now);
        let times: Vec<_> = (first..=last).map(clock).collect();
        let desktop: Vec<_> = (first..=last)
            .map(|m| (m % 7 != 0).then_some(10. + (m % 4) as f64))
            .collect();
        let web: Vec<_> = (first..=last)
            .map(|m| (m % 7 != 0).then_some(6. + (m % 5) as f64))
            .collect();
        let x: f64 = desktop.iter().flatten().sum();
        let y: f64 = web.iter().flatten().sum();
        egui::ScrollArea::vertical().show(ui, |ui| {
            if desktop.iter().all(Option::is_none) {
                ui.label("没有完整采样");
                return;
            }
            let pct = 100. * x / (x + y);
            Metric {
                label: "桌面端占比",
                value: Some(pct),
                unit: "%",
                time: None,
                precision: 1,
                caption: "仅汇总完整采样",
                detail: Detail::Percent,
            }
            .show(ui, a, 300.);
            let (_, rect) = ui.allocate_space(vec2(142., 42.));
            sparkline(
                ui,
                egui::Rect::from_min_size(rect.min, vec2(88., 36.)),
                &desktop,
                color(a.accent),
                true,
            );
            progress_ring(ui, a, rect.right_center() - vec2(22., 0.), 18., pct);
            Trend {
                title: "每分钟请求",
                times: &times,
                series: [
                    Series {
                        id: "desktop",
                        label: "桌面端",
                        values: &desktop,
                    },
                    Series {
                        id: "web",
                        label: "网页端",
                        values: &web,
                    },
                ],
                unit: "次/分",
                precision: 0,
            }
            .show(ui, a, &mut self.cursor);
            BarChart {
                title: "服务请求",
                series: ["桌面端", "网页端"],
                items: &[BarItem {
                    id: "sync",
                    label: "同步",
                    values: [x, y],
                }],
            }
            .show(ui, a, &mut self.bars);
            DonutChart {
                title: "请求来源",
                center: "桌面端",
                items: [
                    Slice {
                        id: "desktop",
                        label: "桌面端",
                        value: x,
                    },
                    Slice {
                        id: "web",
                        label: "网页端",
                        value: y,
                    },
                    Slice {
                        id: "other",
                        label: "其他",
                        value: 0.,
                    },
                ],
            }
            .show(ui, a, &mut self.ring);
        });
        if self.bars.reading.pinned() || self.cursor.pinned() || self.ring.pinned() {
            self.picker.value.pause(now)
        }
        self.picker.overlay(ui.ctx(), a, "UTC+8", now);
    }
}
fn main() -> eframe::Result {
    eframe::run_native(
        "图表示例",
        eframe::NativeOptions::default(),
        Box::new(|cc| {
            let app = Example::default();
            app.surface.install(&cc.egui_ctx, Preferences::default());
            Ok(Box::new(app))
        }),
    )
}
