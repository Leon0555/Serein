//! Paint-only transitions. The model, focus and hit targets change immediately.
use super::Appearance;
use eframe::egui::{self, Id, Ui};

#[derive(Clone, Copy)]
struct Transition {
    from: f32,
    to: f32,
    at: f64,
    last_frame: u64,
}

// The exported curve is a CSS cubic-bezier: solve x(t) for elapsed time, then sample y(t).
fn ease(elapsed: f32, [x1, y1, x2, y2]: [f32; 4]) -> f32 {
    fn point(t: f32, a: f32, b: f32) -> f32 {
        let u = 1.0 - t;
        3.0 * u * t * (u * a + t * b) + t * t * t
    }
    let (mut lo, mut hi) = (0.0, 1.0);
    for _ in 0..12 {
        let mid = (lo + hi) * 0.5;
        if point(mid, x1, x2) < elapsed {
            lo = mid;
        } else {
            hi = mid;
        }
    }
    point((lo + hi) * 0.5, y1, y2)
}

#[derive(Clone, Copy)]
struct PageEntry {
    route: Id,
    started: Option<f64>,
    last_frame: u64,
}

// Both renderers use the published motion scale. Only the full preset adds
// travel to page changes. The resolved duration is zero for reduced motion.
pub(super) fn lively(a: Appearance) -> bool {
    a.duration_ms == crate::catalog::SPEEDS[crate::Motion::Lively as usize].duration_ms
}

/// Wrap the active page, including its heading, but keep the shell and any
/// overlays outside. Supply a stable route key, independent of its translation.
pub fn page<R>(
    ui: &mut Ui,
    a: Appearance,
    route: impl egui::AsIdSalt,
    render: impl FnOnce(&mut Ui) -> R,
) -> R {
    let key = ui.scope_id().with("serein-page");
    let route = key.with(route);
    let now = ui.input(|i| i.time);
    let frame = ui.ctx().cumulative_frame_nr();
    let progress = ui.data_mut(|data| {
        let page = data.get_temp_mut_or(
            key,
            PageEntry {
                route,
                started: None,
                last_frame: frame,
            },
        );
        if a.duration_ms == 0 || frame.saturating_sub(page.last_frame) > 1 {
            page.started = None;
        } else if page.route != route {
            page.started = Some(now);
        }
        page.route = route;
        page.last_frame = frame;
        let Some(started) = page.started else {
            return 1.0;
        };
        let elapsed = ((now - started) * 1000.0) as f32 / f32::from(a.duration_ms);
        if elapsed >= 1.0 {
            page.started = None;
            1.0
        } else {
            ease(elapsed.max(0.), a.easing)
        }
    });
    if progress == 1. {
        return ui.scope(render).inner;
    }
    ui.ctx().request_repaint();
    let y = if lively(a) { 7. * (1. - progress) } else { 0. };
    let transform = egui::emath::TSTransform::from_translation(egui::vec2(0., y));
    ui.with_visual_transform(transform, |ui| {
        // Keep a visible first frame, including when interrupting a transition.
        ui.multiply_opacity(egui::lerp(0.14..=1.0, progress));
        render(ui)
    })
    .inner
}

// Areas already fade using Surface's animation time. Add a short travel only
// in lively mode. AreaState resets the clock on each opening, not on filtering.
fn remaining(a: Appearance, response: &egui::Response) -> f32 {
    if !lively(a) || a.soft_ms == 0 {
        return 0.;
    }
    let ctx = &response.ctx;
    let Some(at) = egui::AreaState::load(ctx, response.layer_id.id)
        .and_then(|area| area.last_became_visible_at)
    else {
        return 0.;
    };
    let elapsed = ctx.input(|i| (i.time - at) as f32) * 1000. / f32::from(a.soft_ms);
    if elapsed >= 1. {
        return 0.;
    }
    ctx.request_repaint();
    1. - ease(elapsed.max(0.), a.easing)
}

/// Preserve the popup's exact target and keyboard layout. Its frame, shadow
/// and contents enter together from the side where the anchor actually sits.
pub(crate) fn popup(a: Appearance, anchor: egui::Pos2, shown: Option<egui::InnerResponse<()>>) {
    let Some(egui::InnerResponse { response, .. }) = shown else {
        return;
    };
    let left = remaining(a, &response);
    if left == 0. {
        return;
    }
    let direction = if response.rect.center().y >= anchor.y {
        -1.
    } else {
        1.
    };
    let delta = egui::vec2(0., direction * 6. * left);
    response.ctx.transform_layer_shapes_after_rounding(
        response.layer_id,
        egui::emath::TSTransform::from_translation(delta),
    );
}

pub(super) enum Overlay {
    Dialog,
    Drawer,
}

/// Egui draws the backdrop on the same layer as the card. Record the first
/// shape inside the backdrop so that neither it nor its hit area can move.
pub(super) fn modal<R>(
    ctx: &egui::Context,
    a: Appearance,
    modal: egui::Modal,
    frame: egui::Frame,
    kind: Overlay,
    content: impl FnOnce(&mut Ui) -> R,
) -> egui::ModalResponse<R> {
    let mut first = egui::layers::ShapeIdx(0);
    let shown = modal
        .frame(egui::Frame::NONE)
        .backdrop_color(egui::Color32::from_black_alpha(92))
        .show(ctx, |ui| {
            first = ctx.graphics_mut(|g| g.entry(ui.layer_id()).next_idx());
            frame.show(ui, content).inner
        });
    let left = remaining(a, &shown.response);
    if left > 0. {
        let transform = match kind {
            Overlay::Dialog => {
                let scaling = 1. - 0.03 * left;
                egui::emath::TSTransform {
                    scaling,
                    translation: shown.response.rect.center().to_vec2() * (1. - scaling),
                }
            }
            Overlay::Drawer => {
                egui::emath::TSTransform::from_translation(egui::vec2(16. * left, 0.))
            }
        };
        ctx.graphics_mut(|g| {
            let list = g.entry(shown.response.layer_id);
            list.transform_after_rounding_range(first, list.next_idx(), transform);
        });
    }
    shown
}

pub fn towards(ui: &Ui, a: Appearance, id: Id, target: f32, duration_scale: f32) -> f32 {
    interpolate(ui, a, id, target, f32::from(a.soft_ms) * duration_scale)
}

pub(super) fn slide(ui: &Ui, a: Appearance, id: Id, target: f32) -> f32 {
    interpolate(ui, a, id, target, f32::from(a.duration_ms))
}

fn interpolate(ui: &Ui, a: Appearance, id: Id, target: f32, millis: f32) -> f32 {
    let now = ui.input(|i| i.time);
    let frame = ui.ctx().cumulative_frame_nr();
    let seconds = millis / 1000.0;
    let value = ui.data_mut(|data| {
        let end = Transition {
            from: target,
            to: target,
            at: now,
            last_frame: frame,
        };
        let state = data.get_temp_mut_or(id, end);
        // A control returning after a page change or scroll has no visible starting state.
        if seconds == 0.0 || frame.saturating_sub(state.last_frame) > 1 {
            *state = end;
            return target;
        }
        state.last_frame = frame;
        let elapsed = (now - state.at) as f32 / seconds;
        let value = if state.from == state.to || elapsed >= 1.0 {
            state.to
        } else if elapsed <= 0.0 {
            state.from
        } else {
            egui::lerp(state.from..=state.to, ease(elapsed, a.easing))
        };
        // Reverse from the displayed position, even on quick repeated toggles.
        if state.to != target {
            *state = Transition { from: value, ..end };
        }
        value
    });
    if value != target {
        ui.ctx().request_repaint();
    }
    value
}

pub(super) fn setup(ctx: &egui::Context, a: Appearance) {
    use egui::style::ScrollAnimation;
    ctx.all_styles_mut(|style| {
        style.animation_time = a.soft_ms as f32 / 1000.0;
        style.scroll_animation = if a.soft_ms == 0 {
            ScrollAnimation::none()
        } else {
            ScrollAnimation::new(1200.0, egui::Rangef::new(0.07, style.animation_time))
        };
    });
}

pub struct Feedback {
    pub hot: f32,
    pub down: f32,
}

pub fn feedback(ui: &Ui, a: Appearance, id: Id, response: &egui::Response) -> Feedback {
    let down = response.is_pointer_button_down_on();
    Feedback {
        hot: towards(
            ui,
            a,
            id.with("hover"),
            f32::from(response.hovered() || down),
            0.75,
        ),
        down: towards(ui, a, id.with("press"), f32::from(down), 0.35),
    }
}
