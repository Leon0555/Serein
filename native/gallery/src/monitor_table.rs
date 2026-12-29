use super::monitor_data::{Counts, Service, Summary};
use serein_charts::{clock, number};
use serein_native::{
    Appearance,
    egui::{self, Align2, FontId, Sense, Ui, WidgetInfo, pos2, vec2},
    ui::{self as kit, Segment, color},
};

pub fn amount(n: u64) -> String {
    number(Some(n as f64), 0)
}
pub fn latency(c: Counts) -> String {
    c.average()
        .map(|ms| format!("{} ms", number(Some(ms), 0)))
        .unwrap_or_else(|| "—".to_string())
}

fn line(ui: &mut Ui, a: Appearance, name: &str, measurement: Option<Counts>, head: bool) {
    let (r, response) = ui.allocate_exact_size(
        vec2(ui.available_width(), if head { 36. } else { 38. }),
        Sense::hover(),
    );
    let p = ui.painter();
    if head || response.hovered() {
        let top = if head { a.card_radius as u8 } else { 0 };
        p.rect_filled(
            r,
            egui::CornerRadius {
                nw: top,
                ne: top,
                sw: 0,
                se: 0,
            },
            color(if head { a.panel } else { a.hovered }),
        );
    }
    if !head {
        p.line_segment(
            [r.left_top(), r.right_top()],
            egui::Stroke::new(1., color(a.separator)),
        );
    }
    let mut values = vec![name.to_string()];
    if head {
        values.extend(
            ["桌面端", "网页端", "已完成", "排队中", "失败", "平均耗时"].map(str::to_string),
        );
    } else if let Some(m) = measurement {
        values.extend([m.desktop, m.web, m.completed, m.pending(), m.failed].map(amount));
        values.push(latency(m));
    } else {
        values.push("缺测".to_string());
    }
    let margin = if r.width() < 690. { 12. } else { 18. };
    let missing = values.len() == 2;
    for (i, text) in values.iter().enumerate() {
        let x = if i == 0 {
            r.left() + margin
        } else {
            r.right() - margin - (6 - i) as f32 * (r.width() - 2. * margin) / 7.
        };
        let ink = if head {
            a.muted
        } else if missing && i == 1 {
            a.negative
        } else {
            a.ink
        };
        p.text(
            pos2(x, r.center().y),
            if i == 0 {
                Align2::LEFT_CENTER
            } else {
                Align2::RIGHT_CENTER
            },
            text,
            FontId::proportional(13.),
            color(ink),
        );
    }
    response.widget_info(|| WidgetInfo::labeled(egui::Role::Label, true, values.join(" · ")));
}

#[derive(Copy, Clone, Default, PartialEq, Eq)]
pub enum Group {
    #[default]
    Time,
    Service,
    Trend,
}
pub fn events(
    ui: &mut Ui,
    a: Appearance,
    data: &Summary,
    services: &[Service],
    group: &mut Group,
    cursor: &mut serein_charts::Cursor,
) {
    ui.allocate_ui_with_layout(
        vec2(ui.available_width(), a.button as f32),
        egui::Layout::left_to_right(egui::Align::Center),
        |ui| {
            kit::title(ui, a, "事件明细");
            ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                kit::segments(
                    ui,
                    a,
                    "group-events",
                    group,
                    &[
                        Segment::new(Group::Time, "按时间"),
                        Segment::new(Group::Service, "按服务"),
                        Segment::new(Group::Trend, "趋势图"),
                    ],
                );
            });
        },
    );
    if *group == Group::Trend {
        use serein_charts::{Series, Trend};
        let times: Vec<_> = data.rows.iter().rev().map(|r| clock(r.minute)).collect();
        let desktop: Vec<_> = data
            .rows
            .iter()
            .rev()
            .map(|r| r.value.map(|v| v.desktop as f64))
            .collect();
        let web: Vec<_> = data
            .rows
            .iter()
            .rev()
            .map(|r| r.value.map(|v| v.web as f64))
            .collect();
        Trend {
            title: "每分钟请求",
            times: &times,
            unit: "次/分",
            precision: 0,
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
        }
        .show(ui, a, cursor);
        return;
    }
    let by_service = *group == Group::Service;
    let frame = egui::Frame::new()
        .corner_radius(a.card_radius as u8)
        .stroke(egui::Stroke::new(1., color(a.stroke)))
        .fill(color(a.base));
    frame.show(ui, |ui| {
        ui.set_width(ui.available_width());
        ui.spacing_mut().item_spacing.y = 0.;
        line(ui, a, if by_service { "服务" } else { "时间" }, None, true);
        let n = if by_service {
            services.len()
        } else {
            data.rows.len()
        };
        let h = (ui.ctx().content_rect().height() - 605.).clamp(152., 304.);
        egui::ScrollArea::vertical()
            .id_salt(("event-list", by_service))
            .max_height(h)
            .auto_shrink([false, true])
            .show_rows(ui, 38., n, |ui, range| {
                for i in range {
                    if by_service {
                        line(ui, a, &services[i].label, Some(data.services[i]), false)
                    } else {
                        let row = &data.rows[i];
                        line(ui, a, &clock(row.minute), row.value, false)
                    }
                }
            });
    });
}
