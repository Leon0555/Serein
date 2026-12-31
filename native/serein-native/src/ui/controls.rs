//! Small choice controls. Segments and swatches have the same arrow-key behavior.
use super::{Appearance, Icon, color, focus_ring, motion, symbols};
use eframe::egui::{
    self, Align, Align2, FontId, Key, Layout, Rect, Response, Sense, Ui, WidgetInfo, accesskit,
    vec2,
};

#[derive(Clone, Copy)]
pub struct Segment<'a, T> {
    pub value: T,
    pub text: &'a str,
    pub icon: Option<Icon>,
}
impl<'a, T: Copy> Segment<'a, T> {
    pub const fn new(value: T, text: &'a str) -> Self {
        Self {
            value,
            text,
            icon: None,
        }
    }
    pub const fn icon(self, icon: Icon) -> Self {
        Self {
            icon: Some(icon),
            ..self
        }
    }
}

/// Roving focus for a single row of choices. Does not steal keys from text fields.
pub fn choice_key(ui: &Ui, id: egui::Id, index: usize, count: usize) -> Option<usize> {
    if count == 0 || !ui.is_enabled() || !ui.memory(|m| m.has_focus(id)) {
        return None;
    }
    ui.memory_mut(|m| {
        m.set_focus_lock_filter(
            id,
            egui::EventFilter {
                horizontal_arrows: true,
                ..Default::default()
            },
        )
    });
    ui.input_mut(|input| {
        let mut pressed = |key| input.consume_key(egui::Modifiers::NONE, key);
        if pressed(Key::ArrowLeft) {
            Some((index + count - 1) % count)
        } else if pressed(Key::ArrowRight) {
            Some((index + 1) % count)
        } else if pressed(Key::Home) {
            Some(0)
        } else if pressed(Key::End) {
            Some(count - 1)
        } else {
            None
        }
    })
}

/// Measure once for the whole row, including icon space and both track insets.
pub(super) fn segments_width<T>(ui: &Ui, a: Appearance, items: &[Segment<'_, T>]) -> f32 {
    let font = FontId::proportional(a.body as f32);
    let longest = items
        .iter()
        .map(|item| {
            let text = ui
                .painter()
                .layout_no_wrap(item.text.into(), font.clone(), color(a.ink));
            // 16-point icon, 4-point gap and 12 points of padding per side.
            text.size().x + if item.icon.is_some() { 44. } else { 28. }
        })
        .fold(54.0_f32, f32::max);
    longest * items.len() as f32 + 8.
}

/// The group key remains stable across translations. Options are read from left
/// to right, including when the control itself is right aligned.
pub fn segments<T: Copy + Eq>(
    ui: &mut Ui,
    a: Appearance,
    key: impl egui::AsIdSalt,
    selected: &mut T,
    items: &[Segment<'_, T>],
) -> Response {
    let width = segments_width(ui, a, items);
    segments_at_width(ui, a, key, selected, items, width)
}

pub(super) fn segments_at_width<T: Copy + Eq>(
    ui: &mut Ui,
    a: Appearance,
    key: impl egui::AsIdSalt,
    selected: &mut T,
    items: &[Segment<'_, T>],
    preferred_width: f32,
) -> Response {
    let id = ui.scope_id().with(key);
    let font = FontId::proportional(a.body as f32);
    let width = preferred_width.min(ui.available_width());
    let (rect, mut group) = ui.allocate_exact_size(vec2(width, a.button as f32), Sense::hover());
    let radius = a.control_radius as u8;
    ui.painter().rect_filled(rect, radius, color(a.fill));
    let step = (rect.width() - 8.).max(0.) / items.len().max(1) as f32;
    let mut choice = None;
    for (i, item) in items.iter().enumerate() {
        let start = rect.min + vec2(4. + step * i as f32, 4.);
        let r = Rect::from_min_size(start, vec2(step, rect.height() - 8.));
        let response = ui
            .interact(r.expand2(vec2(0., 3.)), id.with(i), Sense::click())
            .on_hover_cursor(egui::CursorIcon::PointingHand);
        let active = *selected == item.value;
        if response.clicked() {
            choice = Some(i);
        }
        if let Some(to) = choice_key(ui, response.id, i, items.len()) {
            choice = Some(to);
        }
        response.widget_info(|| {
            WidgetInfo::selected(
                accesskit::Role::RadioButton,
                ui.is_enabled(),
                active,
                item.text,
            )
        });
        let state = motion::feedback(ui, a, response.id, &response);
        let p = ui.painter();
        let t = motion::towards(ui, a, response.id.with("selected"), f32::from(active), 1.);
        let round = radius.saturating_sub(3).max(3);
        if t > 0.0 {
            p.rect_filled(
                r.shrink(state.down),
                round,
                color(a.elevated).gamma_multiply(t),
            );
        } else if state.hot > 0.0 {
            p.rect_filled(r, round, color(a.hovered).gamma_multiply(state.hot));
        }
        let ink = color(if active { a.ink } else { a.nav_ink });
        let p = p.with_clip_rect(r.intersect(p.clip_rect()));
        let icon_space = if item.icon.is_some() { 20. } else { 0. };
        let mut job = egui::text::LayoutJob::simple_singleline(item.text.into(), font.clone(), ink);
        job.wrap =
            egui::text::TextWrapping::truncate_at_width((r.width() - icon_space - 4.).max(1.));
        let text = p.layout_job(job);
        if text.elided {
            super::tooltip(&response, |ui| {
                ui.label(item.text);
            });
        }
        if let Some(icon) = item.icon {
            symbols::action(
                &p,
                r.center() - vec2(text.size().x / 2. + 3., 0.),
                icon,
                ink,
            );
        }
        p.galley(
            r.center() + vec2(icon_space / 2., 0.) - text.size() / 2.,
            text,
            ink,
        );
        focus_ring(ui, a, &response);
    }
    if let Some(next) = choice {
        let value = items[next].value;
        if *selected != value {
            *selected = value;
            group.mark_changed();
        }
        ui.memory_mut(|m| m.request_focus(id.with(next)));
        ui.ctx().request_repaint();
    }
    group
}

pub fn switch(ui: &mut Ui, a: Appearance, label: &str, checked: &mut bool) -> Response {
    let (rect, mut r) = ui.allocate_exact_size(vec2(42., a.button as f32), Sense::click());
    if r.clicked() {
        *checked = !*checked;
        r.mark_changed();
    }
    r.widget_info(|| {
        WidgetInfo::selected(accesskit::Role::Switch, ui.is_enabled(), *checked, label)
    });
    let f = motion::feedback(ui, a, r.id, &r);
    let v = motion::towards(ui, a, r.id.with("switch"), f32::from(*checked), 1.);
    let track = Rect::from_center_size(rect.center(), vec2(40., 24.));
    let bg = color(a.field).lerp_to_gamma(color(a.accent), v);
    ui.painter()
        .rect_filled(track, 12, bg.lerp_to_gamma(color(a.ink), 0.06 * f.hot));
    let center = track.center() + vec2((v - 0.5) * 16., 0.);
    ui.painter().circle_filled(
        center,
        9. - f.down,
        egui::Color32::WHITE.lerp_to_gamma(color(a.on_accent), v),
    );
    focus_ring(ui, a, &r);
    r.on_hover_cursor(egui::CursorIcon::PointingHand)
}

/// egui handles drag, keyboard stepping, screen-reader increments and focus.
/// Draw a Serein track and a fixed-width value label in the reserved space.
pub fn range(
    ui: &mut Ui,
    a: Appearance,
    label: &str,
    value: &mut u16,
    limits: std::ops::RangeInclusive<u16>,
    unit: &str,
) -> Response {
    let w = ui.available_width().min(213.);
    let (row, _) = ui.allocate_exact_size(vec2(w, a.button as f32), Sense::hover());
    let field = Rect::from_center_size(
        row.right_center() - vec2(27., 0.),
        vec2(54., row.height() - 2.),
    );
    let track = Rect::from_min_max(row.min, egui::pos2(field.left() - 10., row.bottom()));
    let mut slider = ui.new_child(
        egui::UiBuilder::new()
            .max_rect(track)
            .layout(Layout::left_to_right(Align::Center)),
    );
    slider.spacing_mut().slider_width = track.width();
    slider.spacing_mut().interact_size.y = 24.;
    slider.set_opacity(0.);
    let mut response = slider.add(
        egui::Slider::new(value, limits.clone())
            .step_by(1.)
            .show_value(false)
            .smart_aim(false),
    );
    if response.enabled() && response.has_focus() {
        let endpoint = ui.input_mut(|i| {
            if i.consume_key(egui::Modifiers::NONE, egui::Key::Home) {
                Some(*limits.start())
            } else if i.consume_key(egui::Modifiers::NONE, egui::Key::End) {
                Some(*limits.end())
            } else {
                None
            }
        });
        if let Some(end) = endpoint
            && *value != end
        {
            *value = end;
            response.mark_changed();
        }
    }
    response.widget_info(|| WidgetInfo::slider(ui.is_enabled(), *value as f64, label));
    let r = response.rect;
    let span = *limits.end() as f32 - *limits.start() as f32;
    let x = ((*value as f32 - *limits.start() as f32) / span.max(1.)).clamp(0., 1.);
    let left = r.left_center() + vec2(10., 0.);
    let right = r.right_center() - vec2(10., 0.);
    let thumb = left.lerp(right, x);
    let p = ui.painter();
    let accent = color(a.accent);
    p.line_segment([left, right], (4., color(a.field).gamma_multiply(0.56)));
    p.line_segment([left, thumb], (4., accent));
    let f = motion::feedback(ui, a, response.id, &response);
    p.circle_filled(thumb, 9.0 + f.hot - f.down, accent);
    p.rect(
        field,
        a.control_radius.saturating_sub(3) as u8,
        color(a.elevated),
        egui::Stroke::new(1., color(a.stroke)),
        egui::StrokeKind::Inside,
    );
    p.text(
        field.center(),
        Align2::CENTER_CENTER,
        format!("{} {}", value, unit).trim(),
        FontId::proportional(a.caption as f32),
        color(a.ink),
    );
    focus_ring(ui, a, &response);
    response.on_hover_cursor(egui::CursorIcon::PointingHand)
}

pub(super) fn paint_check(
    ui: &Ui,
    a: Appearance,
    r: &Response,
    center: egui::Pos2,
    value: bool,
    mixed: bool,
) {
    let t = motion::towards(ui, a, r.id.with("checked"), f32::from(value || mixed), 0.95);
    let f = motion::feedback(ui, a, r.id, r);
    let rect = Rect::from_center_size(center, vec2(18., 18.) - vec2(f.down, f.down));
    let p = ui.painter();
    let radius = (a.control_radius / 2).clamp(3, 7) as u8;
    p.rect_filled(
        rect,
        radius,
        color(a.elevated).lerp_to_gamma(color(a.accent), t),
    );
    p.rect_stroke(
        rect,
        radius,
        (
            1.4,
            color(a.field).lerp_to_gamma(color(a.accent), t.max(f.hot)),
        ),
        egui::StrokeKind::Inside,
    );
    if mixed {
        p.line_segment(
            [center - vec2(4., 0.), center + vec2(4., 0.)],
            (1.6, color(a.on_accent)),
        );
    } else if t > 0.0 {
        symbols::action(
            p,
            rect.center(),
            Icon::Check,
            color(a.on_accent).gamma_multiply(t),
        );
    }
}

pub fn checkbox(ui: &mut Ui, a: Appearance, label: &str, value: &mut bool) -> Response {
    let text = ui.painter().layout_no_wrap(
        label.to_owned(),
        FontId::proportional(a.body as f32),
        color(a.ink),
    );
    let (bounds, mut r) =
        ui.allocate_exact_size(vec2(30. + text.size().x, a.button as f32), Sense::click());
    if r.clicked() {
        *value = !*value;
        r.mark_changed();
    }
    r.widget_info(|| {
        WidgetInfo::selected(accesskit::Role::CheckBox, ui.is_enabled(), *value, label)
    });
    paint_check(
        ui,
        a,
        &r,
        bounds.left_center() + vec2(10., 0.),
        *value,
        false,
    );
    let p = ui.painter();
    p.galley(
        bounds.left_center() + vec2(29., -text.size().y / 2.),
        text,
        color(a.ink),
    );
    focus_ring(ui, a, &r);
    r.on_hover_cursor(egui::CursorIcon::PointingHand)
}

pub fn radios<T: Copy + Eq>(
    ui: &mut Ui,
    a: Appearance,
    key: impl egui::AsIdSalt,
    value: &mut T,
    choices: &[(T, &str)],
) -> Response {
    let id = ui.scope_id().with(key);
    let mut next = None;
    let width = choices
        .iter()
        .map(|(_, label)| {
            ui.painter()
                .layout_no_wrap(
                    (*label).to_owned(),
                    FontId::proportional(a.body as f32),
                    color(a.ink),
                )
                .size()
                .x
                + 29.
        })
        .sum::<f32>()
        + 1.
        + 16. * choices.len().saturating_sub(1) as f32;
    let mut group = ui
        .allocate_ui_with_layout(
            vec2(width.min(ui.available_width()), a.button as f32),
            Layout::left_to_right(Align::Center).with_main_wrap(true),
            |ui| {
                ui.spacing_mut().item_spacing.x = 16.;
                for (i, (option, label)) in choices.iter().enumerate() {
                    let label = *label;
                    let active = *value == *option;
                    let text = ui.painter().layout_no_wrap(
                        label.to_owned(),
                        FontId::proportional(a.body as f32),
                        color(a.ink),
                    );
                    let (rect, _) = ui.allocate_exact_size(
                        vec2(29. + text.size().x, a.button as f32),
                        Sense::hover(),
                    );
                    let r = ui
                        .interact(rect, id.with(i), Sense::click())
                        .on_hover_cursor(egui::CursorIcon::PointingHand);
                    r.widget_info(|| {
                        WidgetInfo::selected(
                            accesskit::Role::RadioButton,
                            ui.is_enabled(),
                            active,
                            label,
                        )
                    });
                    if r.clicked() {
                        next = Some(i);
                    }
                    if let Some(to) = choice_key(ui, r.id, i, choices.len()) {
                        next = Some(to);
                    }
                    let c = rect.left_center() + vec2(10., 0.);
                    let f = motion::feedback(ui, a, r.id, &r);
                    let t = motion::towards(ui, a, r.id.with("checked"), f32::from(active), 0.9);
                    let p = ui.painter();
                    p.circle_stroke(
                        c,
                        8. - f.down,
                        (
                            1.5,
                            color(a.field).lerp_to_gamma(color(a.accent), t.max(f.hot)),
                        ),
                    );
                    if t > 0.0 {
                        p.circle_filled(c, 4.8 * t, color(a.accent));
                    }
                    p.galley(
                        rect.left_center() + vec2(28., -text.size().y / 2.),
                        text,
                        color(a.ink),
                    );
                    focus_ring(ui, a, &r);
                }
            },
        )
        .response;
    if let Some(i) = next {
        if *value != choices[i].0 {
            *value = choices[i].0;
            group.mark_changed();
        }
        ui.memory_mut(|m| m.request_focus(id.with(i)));
        ui.ctx().request_repaint();
    }
    group
}

/// Reserve the same button while an async operation runs, suppressing all activation.
pub fn busy_button(
    ui: &mut Ui,
    a: Appearance,
    label: &str,
    kind: super::Button,
    busy: bool,
) -> Response {
    let opacity = ui.opacity();
    let r = ui
        .add_enabled_ui(!busy, |ui| {
            // Suppress activation, preserving the parent surface's contrast.
            if busy {
                ui.set_opacity(opacity);
            }
            super::draw_button(ui, a, label, kind, None, busy)
        })
        .inner;
    focus_ring(ui, a, &r);
    r
}

pub fn icon_button(ui: &mut Ui, a: Appearance, caption: &str, icon: Icon) -> Response {
    let (bounds, r) =
        ui.allocate_exact_size(vec2(a.button as f32, a.button as f32), Sense::click());
    r.widget_info(|| WidgetInfo::labeled(accesskit::Role::Button, ui.is_enabled(), caption));
    let f = motion::feedback(ui, a, r.id, &r);
    ui.painter().rect_filled(
        bounds.shrink(f.down),
        a.control_radius as u8,
        color(a.fill).lerp_to_gamma(color(a.ink), f.hot * 0.06),
    );
    symbols::action(
        ui.painter(),
        bounds.center(),
        icon,
        color(a.ink).lerp_to_gamma(color(a.accent), f.hot),
    );
    focus_ring(ui, a, &r);
    super::tooltip(&r, |ui| {
        ui.label(caption);
    });
    r.on_hover_cursor(egui::CursorIcon::PointingHand)
}
