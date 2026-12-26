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

pub(super) fn towards(ui: &Ui, a: Appearance, id: Id, target: f32, duration_scale: f32) -> f32 {
    let now = ui.input(|i| i.time);
    let frame = ui.ctx().cumulative_frame_nr();
    let seconds = a.soft_ms as f32 / 1000.0 * duration_scale;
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

pub(super) struct Feedback {
    pub hot: f32,
    pub down: f32,
}

pub(super) fn feedback(ui: &Ui, a: Appearance, id: Id, response: &egui::Response) -> Feedback {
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
