use super::{Appearance, Icon, color, mark, motion, symbols};
use eframe::egui::{
    self, Color32, FontId, Rect, Response, ScrollArea, Sense, Ui, WidgetInfo, accesskit, pos2, vec2,
};

/// List height snaps to complete rows. Row identity is supplied by the caller.
pub fn list(ui: &mut Ui, a: Appearance, salt: impl egui::AsIdSalt, body: impl FnOnce(&mut Ui)) {
    let step = a.row as f32;
    let height = ui.available_height();
    let rows = (height / step).floor().max(1.0);
    let viewport = (rows * step).min(height);
    ui.spacing_mut().scroll.fade.strength = 0.8;
    ui.spacing_mut().scroll.fade.size = 8.0;
    ScrollArea::vertical()
        .max_height(viewport)
        .id_salt(salt)
        .auto_shrink([false, true])
        .show(ui, |ui| {
            ui.spacing_mut().item_spacing.y = 0.0;
            body(ui);
        });
}

#[derive(Clone, Copy)]
pub enum Selection {
    Check {
        checked: bool,
    },
    Choice {
        selected: bool,
        swatch: Option<Color32>,
    },
}

pub struct RowAction<'a> {
    pub label: &'a str,
    pub icon: Icon,
    pub danger: bool,
}

pub struct Row<'a> {
    pub label: &'a str,
    pub selection: Selection,
    pub divider: bool,
}

impl Row<'_> {
    /// Returns the main hit target and the optional trailing buttons in display order.
    pub fn show<const N: usize>(
        &self,
        ui: &mut Ui,
        a: Appearance,
        key: impl egui::AsIdSalt,
        actions: [RowAction<'_>; N],
    ) -> (Response, [Response; N]) {
        let (rect, _) =
            ui.allocate_exact_size(vec2(ui.available_width(), a.row as f32), Sense::hover());
        let id = ui.scope_id().with(key);
        let mid = rect.center().y;
        let (role, value) = match self.selection {
            Selection::Check { checked } => (accesskit::Role::CheckBox, checked),
            Selection::Choice { selected, .. } => (accesskit::Role::RadioButton, selected),
        };
        let toggle = Rect::from_min_max(
            rect.min + vec2(6.0, 4.0),
            pos2(rect.right() - 9.0 - 36.0 * N as f32, rect.bottom() - 4.0),
        );
        let main = ui
            .interact(toggle, id.with("toggle"), Sense::click())
            .on_hover_cursor(egui::CursorIcon::PointingHand);
        main.widget_info(|| WidgetInfo::selected(role, ui.is_enabled(), value, self.label));
        let buttons = std::array::from_fn(|i| {
            let at = pos2(rect.right() - 25.0 - 36.0 * (N - 1 - i) as f32, mid);
            let hit = Rect::from_center_size(at, vec2(32.0, 32.0));
            let button = ui
                .interact(hit, id.with(("action", i)), Sense::click())
                .on_hover_cursor(egui::CursorIcon::PointingHand);
            button.widget_info(|| {
                WidgetInfo::labeled(
                    accesskit::Role::Button,
                    ui.is_enabled(),
                    format!("{} {}", actions[i].label, self.label),
                )
            });
            button
        });
        if !ui.is_rect_visible(rect) {
            return (main, buttons);
        }

        let p = ui.painter();
        if self.divider {
            p.hline(
                rect.left() + 44.0..=rect.right() - 8.0,
                rect.bottom(),
                (1.0, color(a.separator)),
            );
        }

        let states = buttons.each_ref().map(|b| motion::feedback(ui, a, b.id, b));
        let hot = motion::towards(ui, a, id.with("hover"), f32::from(main.hovered()), 0.75);
        let hovered = states.iter().fold(hot, |v, s| v.max(s.hot));
        let fraction = motion::towards(ui, a, id.with("selected"), f32::from(value), 1.0);
        let face = rect.shrink2(vec2(0.0, 2.0));
        if hovered > 0.0 {
            p.rect_filled(
                face,
                a.control_radius as u8,
                color(a.hovered).gamma_multiply(hovered),
            );
        }
        let tick = pos2(rect.left() + 25.0, mid);
        let (ink, strike, reserve) = match self.selection {
            Selection::Check { .. } => {
                mark(p, tick, a, fraction, hot);
                (
                    color(a.ink).lerp_to_gamma(color(a.muted), fraction),
                    fraction,
                    0.0,
                )
            }
            Selection::Choice { swatch, .. } => {
                if fraction > 0.0 {
                    p.rect_filled(
                        face,
                        a.control_radius as u8,
                        color(a.wash).gamma_multiply(fraction),
                    );
                }
                if let Some(swatch) = swatch {
                    let chip = Rect::from_center_size(tick, vec2(24.0, 24.0));
                    p.rect_filled(chip, 7, swatch);
                    p.rect_stroke(
                        chip,
                        7,
                        (1.0, color(a.ink).gamma_multiply(0.12)),
                        egui::StrokeKind::Inside,
                    );
                }
                let reserve = if swatch.is_some() {
                    if fraction > 0.0 {
                        mark(p, pos2(toggle.right() - 16.0, mid), a, fraction, hot);
                    }
                    36.0
                } else {
                    mark(p, tick, a, fraction, hot);
                    0.0
                };
                (
                    color(a.ink).lerp_to_gamma(color(a.accent), fraction),
                    0.0,
                    reserve,
                )
            }
        };
        let text_rect = Rect::from_min_max(
            pos2(rect.left() + 44.0, toggle.top()),
            toggle.max - vec2(reserve, 0.0),
        );
        let mut job = egui::text::LayoutJob::simple_singleline(
            self.label.to_owned(),
            FontId::proportional(a.body as f32),
            ink,
        );
        job.wrap = egui::text::TextWrapping::truncate_at_width(text_rect.width().max(0.0));
        let text = p.layout_job(job);
        if text.elided {
            main.clone().on_hover_text(self.label);
        }
        if strike > 0.0 {
            p.line_segment(
                [
                    text_rect.left_center(),
                    text_rect.left_center() + vec2(text.size().x * strike, 0.0),
                ],
                (1.0, ink),
            );
        }
        let position = text_rect.left_center() - vec2(0.0, text.size().y * 0.5);
        p.galley(position, text, ink);

        for ((button, state), action) in buttons.iter().zip(states).zip(actions) {
            if state.hot > 0.0 {
                let bg = color(a.elevated).lerp_to_gamma(color(a.fill), state.down);
                p.rect_filled(
                    button.rect.shrink(state.down),
                    a.control_radius as u8,
                    bg.gamma_multiply(state.hot),
                );
            }
            let active = if action.danger { a.negative } else { a.accent };
            symbols::action(
                p,
                button.rect.center(),
                action.icon,
                color(a.muted).lerp_to_gamma(color(active), state.hot),
            );
        }
        (main, buttons)
    }
}
