//! Frame geometry and navigation reusable by apps with their own icon and page enum.
use super::{Appearance, Icon, color, focus_ring, motion, symbols};
use eframe::egui::{
    self, Align, Align2, FontId, Frame, Layout, Margin, Rect, Response, Sense, Ui, WidgetInfo,
    accesskit, vec2,
};

pub struct Workspace {
    pub content: Ui,
    pub sidebar: Option<Ui>,
    pub condensed: bool,
    pub narrow: bool,
}
impl Workspace {
    /// None selects the compact window without navigation. Narrow windows do not
    /// overwrite the user's sidebar preference.
    pub fn new(ui: &mut Ui, a: Appearance, collapsed: Option<bool>) -> Self {
        let bounds = ui.available_rect_before_wrap();
        let p = ui.painter();
        p.rect_filled(bounds, 0, color(a.base));
        let narrow = bounds.width() < 965.;
        let condensed = narrow || collapsed == Some(true);
        let gap = if narrow { 18. } else { 32. };
        let mut main = bounds.shrink2(vec2(gap, 22.));
        let sidebar = collapsed.map(|_| {
            let width = if condensed { 62. } else { 196. };
            let side = Rect::from_min_size(
                bounds.min + vec2(12., 12.),
                vec2(width, bounds.height() - 24.),
            );
            main.min.x = side.right() + gap;
            ui.painter()
                .rect_filled(side, a.sidebar_radius as u8, color(a.rail));
            ui.new_child(
                egui::UiBuilder::new()
                    .id_salt("sidebar")
                    .max_rect(side.shrink2(vec2(9., 12.)))
                    .layout(Layout::top_down(Align::Min)),
            )
        });
        let width = main.width().min(1120.);
        main = Rect::from_center_size(main.center(), vec2(width, main.height()));
        let content = ui.new_child(
            egui::UiBuilder::new()
                .id_salt("content")
                .max_rect(main)
                .layout(Layout::top_down(Align::Min)),
        );
        ui.advance_cursor_after_rect(bounds);
        Self {
            content,
            sidebar,
            condensed,
            narrow,
        }
    }
}

pub fn navigation_item(
    ui: &mut Ui,
    a: Appearance,
    icon: Icon,
    name: &str,
    current: bool,
    condensed: bool,
) -> Response {
    let height = (a.row as f32 - 6.).clamp(40., 50.);
    let (rect, r) = ui.allocate_exact_size(vec2(ui.available_width(), height), Sense::click());
    let r = r.on_hover_cursor(egui::CursorIcon::PointingHand);
    r.widget_info(|| WidgetInfo::selected(accesskit::Role::Button, ui.is_enabled(), current, name));
    let state = motion::feedback(ui, a, r.id, &r);
    let active = motion::towards(ui, a, r.id.with("active"), f32::from(current), 1.);
    let p = ui.painter();
    let radius = a.control_radius as u8;
    let face = rect.shrink(state.down);
    p.rect_filled(face, radius, color(a.hovered).gamma_multiply(state.hot));
    p.rect_filled(face, radius, color(a.wash).gamma_multiply(active));
    let ink = color(a.nav_ink).lerp_to_gamma(color(a.accent), active);
    let at = if condensed {
        rect.center()
    } else {
        rect.left_center() + vec2(22., 0.)
    };
    symbols::action(p, at, icon, ink);
    if !condensed {
        let family = if current {
            egui::TextStyle::Heading.resolve(ui.style()).family
        } else {
            egui::FontFamily::Proportional
        };
        p.text(
            at + vec2(21., 0.),
            Align2::LEFT_CENTER,
            name,
            FontId::new(a.body as f32, family),
            ink,
        );
    }
    focus_ring(ui, a, &r);
    if condensed {
        tooltip(&r, |ui| {
            ui.label(name);
        });
    }
    r
}

/// Pointer users get the normal hover delay. Tab users see the same hint
/// on focus and can dismiss it without activating the control.
pub fn tooltip(response: &Response, contents: impl FnOnce(&mut Ui)) {
    if !response.enabled() {
        return;
    }
    let keyboard = super::focus_visible(response)
        && !response.hovered()
        && !response.clicked()
        && (response.gained_focus() || response.is_tooltip_open())
        && !response.ctx.input(|input| {
            input.key_pressed(egui::Key::Escape)
                || input.pointer.any_pressed()
                || input.pointer.delta() != egui::Vec2::ZERO
        });
    let tip = if keyboard {
        egui::Tooltip::for_widget(response)
    } else {
        egui::Tooltip::for_enabled(response)
    };
    tip.show(contents);
}

pub fn shortcut(ui: &mut Ui, a: Appearance, key: &str) -> Response {
    Frame::new()
        .inner_margin(Margin::symmetric(7, 3))
        .stroke(egui::Stroke::new(1., color(a.stroke)))
        .corner_radius(6)
        .fill(color(a.elevated))
        .show(ui, |ui| {
            ui.label(
                egui::RichText::new(key)
                    .monospace()
                    .size(a.caption as f32)
                    .color(color(a.muted)),
            )
        })
        .response
}
