use super::*;
use crate::comparison::{caption, chart_card, describe, dot};
use std::f32::consts::TAU;

pub struct Slice<'a> {
    pub id: &'a str,
    pub label: &'a str,
    pub value: f64,
}
pub struct DonutChart<'a> {
    pub title: &'a str,
    pub center: &'a str,
    pub items: [Slice<'a>; 3],
}
pub(super) fn hit(values: &[f64], v: egui::Vec2, radius: f32) -> Option<usize> {
    if radius <= 0. || !(0.75..=1.).contains(&(v.length() / radius)) {
        return None;
    }
    let total: f64 = values.iter().sum();
    if total <= 0. {
        return None;
    }
    let pointer = (v.x.atan2(-v.y) / TAU).rem_euclid(1.) as f64 * total;
    let mut sum = 0.;
    values.iter().position(|v| {
        sum += v;
        sum > pointer
    })
}
impl DonutChart<'_> {
    pub fn show(&self, ui: &mut Ui, a: Appearance, state: &mut ReadingState) {
        chart_card(ui, a, |ui| {
            ui.allocate_ui_with_layout(
                vec2(ui.available_width(), a.button as f32),
                egui::Layout::left_to_right(egui::Align::Center),
                |ui| {
                    kit::title(ui, a, self.title);
                    if state.pinned() {
                        ui.colored_label(color(a.muted), "已固定");
                    }
                },
            );
            let w = ui.available_width();
            let (rect, r) = ui.allocate_exact_size(vec2(w, 162.), Sense::click());
            let values = self.items.each_ref().map(|s| s.value);
            let keys = self.items.each_ref().map(|s| s.id);
            let total: f64 = values.iter().sum();
            let radius = ((w - 136.) * 0.5).clamp(48., 76.);
            let center = pos2(rect.left() + radius + 3., rect.center().y);
            let legend = rect.left() + radius * 2. + (w - 2. * radius - 114.).clamp(10., 38.);
            let cy = |i: usize| rect.center().y + (i as f32 - 1.) * 37.;
            let locate = |p: Pos2| {
                if p.x >= legend - 5. {
                    (0..3).find(|i| (p.y - cy(*i)).abs() <= 16.)
                } else {
                    hit(&values, p - center, radius)
                }
            };
            if r.hover_pos().and_then(locate).is_some() {
                ui.ctx().set_cursor_icon(egui::CursorIcon::PointingHand);
            }
            let selected = state.inspect(ui, &r, &keys, locate);
            let at = selected.unwrap_or(0);
            let colors = [ink(a, false), ink(a, true), color(a.negative)];
            let percent = if total > 0. {
                format!("{:.1}%", 100. * values[at] / total)
            } else {
                "—".to_owned()
            };
            let p = ui.painter();
            let mid = radius * 0.875;
            let width = radius * 0.25;
            let gap = if total > 0. && values.iter().all(|v| *v > total * 0.02) {
                0.048
            } else {
                0.
            };
            if total == 0. {
                p.circle_stroke(center, mid, Stroke::new(width, color(a.fill)));
            }
            let mut start = 0.;
            for (i, item) in self.items.iter().enumerate() {
                let c = colors[i];
                let highlight = selected == Some(i);
                if item.value > 0. && total > 0. {
                    let end = start + TAU * (item.value / total) as f32;
                    let segments = ((end - start) * mid).ceil().max(2.) as usize;
                    let points = (0..=segments)
                        .map(|step| {
                            let angle = start
                                + gap / 2.
                                + (end - start - gap) * step as f32 / segments as f32;
                            center + vec2(angle.sin(), -angle.cos()) * mid
                        })
                        .collect();
                    let tint = if selected.is_none() || highlight {
                        c
                    } else {
                        c.gamma_multiply(0.33)
                    };
                    p.add(Shape::line(points, Stroke::new(width, tint)));
                    start = end;
                }
                let row = pos2(legend, cy(i));
                dot(ui, row, c, i);
                caption(
                    ui,
                    row + vec2(12., 0.),
                    Align2::LEFT_CENTER,
                    item.label,
                    13.,
                    if highlight {
                        color(a.ink)
                    } else {
                        color(a.nav_ink)
                    },
                );
                caption(
                    ui,
                    pos2(rect.right(), row.y),
                    Align2::RIGHT_CENTER,
                    &number(Some(item.value), 0),
                    13.,
                    color(a.ink),
                );
            }
            caption(
                ui,
                center - vec2(0., 9.),
                Align2::CENTER_CENTER,
                &percent,
                (radius * 0.34).clamp(16., 26.),
                color(a.ink),
            );
            caption(
                ui,
                center + vec2(0., 15.),
                Align2::CENTER_CENTER,
                if selected.is_none() {
                    self.center
                } else {
                    self.items[at].label
                },
                12.,
                color(a.muted),
            );
            describe(
                ui,
                &r,
                self.title,
                at,
                3,
                format!(
                    "{} {} · {}",
                    self.items[at].label,
                    number(Some(values[at]), 0),
                    percent
                ),
            );
            kit::focus_ring(ui, a, &r);
            let (foot, _) = ui.allocate_exact_size(vec2(ui.available_width(), 22.), Sense::hover());
            ui.painter().line_segment(
                [foot.left_top(), foot.right_top()],
                Stroke::new(1., color(a.separator)),
            );
            caption(
                ui,
                foot.left_center() + vec2(0., 3.),
                Align2::LEFT_CENTER,
                "合计",
                12.,
                color(a.muted),
            );
            caption(
                ui,
                foot.right_center() + vec2(0., 3.),
                Align2::RIGHT_CENTER,
                &number(Some(total), 0),
                13.,
                color(a.ink),
            );
        });
    }
}
