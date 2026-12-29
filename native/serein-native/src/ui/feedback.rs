use super::{Appearance, Button, button, color, focus_ring};
use eframe::egui::{self, Frame, Margin, RichText, Sense, Ui, accesskit, vec2};

/// Persistent error or warning. It remains visible until the host resolves its cause.
pub fn banner(ui: &mut Ui, a: Appearance, message: &str, action: Option<&str>) -> bool {
    let mut retry = false;
    let response = Frame::new()
        .fill(color(a.negative).gamma_multiply(0.09))
        .corner_radius(a.control_radius as u8)
        .inner_margin(Margin::symmetric(10, 6))
        .show(ui, |ui| {
            ui.set_width(ui.available_width());
            if action.is_some() {
                ui.spacing_mut().interact_size.y = a.button as f32;
            }
            ui.horizontal_wrapped(|ui| {
                ui.label(
                    RichText::new(message)
                        .size(a.caption as f32)
                        .color(color(a.negative)),
                );
                if let Some(label) = action {
                    let r = button(ui, a, label, Button::Quiet, None);
                    focus_ring(ui, a, &r);
                    retry = r.clicked();
                }
            });
        })
        .response;
    ui.ctx().accesskit_node_builder(response.id, |n| {
        n.set_role(accesskit::Role::Alert);
        n.set_live(accesskit::Live::Assertive);
        n.set_label(message);
    });
    retry
}

#[derive(Default, Debug, Copy, Clone, PartialEq, Eq)]
pub enum Status {
    First,
    Loading,
    #[default]
    Ready,
    Empty,
    NoResults,
    Error,
    Offline,
    Disabled,
}

/// Use None when the total is unknown. A still indicator replaces motion
/// on hosts with animation disabled. The label and busy semantics remain.
pub fn progress(ui: &mut Ui, a: Appearance, label: &str, fraction: Option<f32>) {
    let value = fraction.filter(|v| v.is_finite()).map(|v| v.clamp(0., 1.));
    let (track, r) = ui.allocate_exact_size(vec2(ui.available_width(), 6.), Sense::hover());
    let p = ui.painter();
    p.rect_filled(track, 3, color(a.fill));
    let mut bar = track;
    if let Some(v) = value {
        bar.set_width(track.width() * v);
    } else {
        let t = if a.soft_ms == 0 {
            0.5
        } else {
            ui.ctx().request_repaint();
            (ui.input(|i| i.time) * 0.75).fract() as f32
        };
        bar.min.x = track.left() + track.width() * (1.35 * t - 0.35).max(0.);
        bar.max.x = track.left() + track.width() * (1.35 * t).min(1.);
    }
    if bar.width() > 0. {
        p.rect_filled(bar, 3, color(a.accent));
    }
    ui.ctx().accesskit_node_builder(r.id, |n| {
        n.set_role(accesskit::Role::ProgressIndicator);
        n.set_label(label);
        if value != Some(1.) {
            n.set_busy();
        }
        if let Some(v) = value {
            n.set_min_numeric_value(0.);
            n.set_max_numeric_value(100.);
            n.set_numeric_value((v * 100.).round() as f64);
        }
    });
}

pub(super) fn paint_spinner(
    ui: &Ui,
    a: Appearance,
    center: egui::Pos2,
    radius: f32,
    track: egui::Color32,
    ink: egui::Color32,
) {
    let t = if a.soft_ms == 0 {
        0.
    } else {
        ui.ctx().request_repaint();
        ui.input(|i| i.time as f32) * 4.
    };
    let arc: Vec<_> = (0..=28)
        .map(|k| center + egui::Vec2::angled(t + k as f32 * 0.16) * radius)
        .collect();
    let width = (radius * 0.25).max(1.75);
    ui.painter().circle_stroke(center, radius, (width, track));
    ui.painter().add(egui::Shape::line(arc, (width, ink)));
}

pub fn spinner(ui: &mut Ui, a: Appearance, label: &str) {
    let (rect, r) = ui.allocate_exact_size(vec2(26., 26.), Sense::hover());
    paint_spinner(ui, a, rect.center(), 10., color(a.fill), color(a.accent));
    ui.ctx().accesskit_node_builder(r.id, |n| {
        n.set_role(accesskit::Role::ProgressIndicator);
        n.set_label(label);
        n.set_busy();
    });
}

/// Present a message with an optional recovery action. The host owns the
/// transition to real content, so retry cannot accidentally report success.
pub fn status_panel(
    ui: &mut Ui,
    a: Appearance,
    state: Status,
    label: &str,
    detail: &str,
    action: Option<&str>,
) -> bool {
    let mut clicked = false;
    let response = ui
        .vertical_centered(|ui| {
            if state == Status::Loading {
                spinner(ui, a, label);
            } else {
                let tone = match state {
                    Status::Error => a.negative,
                    Status::Offline => a.warning,
                    Status::Ready => a.positive,
                    Status::Disabled => a.muted,
                    _ => a.accent,
                };
                let (rect, _) = ui.allocate_exact_size(vec2(42., 42.), Sense::hover());
                let c = rect.center();
                ui.painter()
                    .circle_filled(c, 21., color(tone).gamma_multiply(0.12));
                let icon = match state {
                    Status::Ready => super::Icon::Check,
                    Status::First => super::Icon::Plus,
                    Status::Disabled => super::Icon::Sliders,
                    Status::Error | Status::Offline => super::Icon::Undo,
                    _ => super::Icon::Layers,
                };
                super::symbols::action(ui.painter(), c, icon, color(tone));
            }
            super::title(ui, a, label);
            if !detail.is_empty() {
                ui.colored_label(color(a.muted), detail);
            }
            if let Some(action) = action {
                ui.add_space(5.);
                let r = button(ui, a, action, Button::Secondary, None);
                focus_ring(ui, a, &r);
                clicked = r.clicked();
            }
        })
        .response;
    ui.ctx().accesskit_node_builder(response.id, |n| {
        n.set_role(if state == Status::Error {
            accesskit::Role::Alert
        } else {
            accesskit::Role::Status
        });
        n.set_live(accesskit::Live::Polite);
        n.set_label(label);
        n.set_description(detail);
        if state == Status::Loading {
            n.set_busy();
        }
    });
    clicked
}

/// A floating message. The host owns any associated undo payload, and can
/// replace a failed action with a persistent retry without losing the record.
pub struct Notice {
    message: String,
    action: Option<String>,
    remaining: f64,
    last: Option<f64>,
    paused: bool,
}

#[derive(PartialEq, Eq)]
pub enum NoticeEvent {
    Visible,
    Action,
    Dismissed,
}

impl Notice {
    pub fn new(message: impl Into<String>, action: Option<&str>) -> Self {
        Self {
            message: message.into(),
            action: action.map(str::to_owned),
            remaining: if action.is_some() { 6. } else { 2.6 },
            last: None,
            paused: false,
        }
    }
    pub fn show(&mut self, ctx: &egui::Context, a: Appearance, id: egui::Id) -> NoticeEvent {
        let time = ctx.input(|i| i.time);
        if let Some(last) = self.last.replace(time)
            && !self.paused
        {
            self.remaining -= (time - last).max(0.);
        }
        if self.remaining <= 0. {
            return NoticeEvent::Dismissed;
        }
        let mut event = NoticeEvent::Visible;
        let mut focused = false;
        let response = egui::Area::new(id)
            .anchor(egui::Align2::CENTER_BOTTOM, vec2(0., -24.))
            .movable(false)
            .order(egui::Order::Foreground)
            .show(ctx, |ui| {
                super::card(a)
                    .inner_margin(Margin::symmetric(12, 6))
                    .show(ui, |ui| {
                        ui.spacing_mut().item_spacing.x = 6.;
                        ui.spacing_mut().interact_size.y = a.button as f32;
                        ui.horizontal(|ui| {
                            let (_, rect) = ui.allocate_space(vec2(18., 20.));
                            super::symbols::action(
                                ui.painter(),
                                rect.center(),
                                super::Icon::Check,
                                color(a.positive),
                            );
                            ui.label(
                                RichText::new(&self.message)
                                    .color(color(a.ink))
                                    .size(a.body as f32),
                            );
                            if let Some(label) = &self.action {
                                let r = button(ui, a, label, Button::Accent, None);
                                focus_ring(ui, a, &r);
                                focused |= r.has_focus();
                                if r.clicked() {
                                    event = NoticeEvent::Action;
                                }
                            }
                            let close = super::icon_button(ui, a, "关闭提示", super::Icon::Close);
                            focused |= close.has_focus();
                            if close.clicked() {
                                event = NoticeEvent::Dismissed;
                            }
                        });
                    });
            })
            .response;
        ctx.accesskit_node_builder(response.id, |n| {
            n.set_role(accesskit::Role::Status);
            n.set_label(self.message.as_str());
            n.set_live(accesskit::Live::Polite);
        });
        self.paused = focused
            || ctx
                .pointer_hover_pos()
                .is_some_and(|p| response.rect.contains(p));
        if !self.paused {
            ctx.request_repaint_after(std::time::Duration::from_secs_f64(self.remaining));
        }
        event
    }
}
