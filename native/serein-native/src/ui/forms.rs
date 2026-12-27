use super::{Appearance, card, color, title};
use eframe::egui::{
    self, Align, FontId, Frame, Id, Layout, Margin, Response, RichText, Stroke, Ui, accesskit, vec2,
};

/// Shows a named modal. A backdrop click is reported, never interpreted as permission to discard.
pub fn dialog<R>(
    ctx: &egui::Context,
    a: Appearance,
    id: Id,
    label: &str,
    body: impl FnOnce(&mut Ui) -> R,
) -> egui::ModalResponse<R> {
    dialog_width(ctx, a, id, label, 360., body)
}

/// Width is the preferred inner width. The available window always wins.
pub fn dialog_width<R>(
    ctx: &egui::Context,
    a: Appearance,
    id: Id,
    label: &str,
    width: f32,
    body: impl FnOnce(&mut Ui) -> R,
) -> egui::ModalResponse<R> {
    let response = super::motion::modal(
        ctx,
        a,
        egui::Modal::new(id),
        card(a),
        super::motion::Overlay::Dialog,
        |ui| {
            ui.set_width(
                width.min((ctx.content_rect().width() - 2.0 * a.padding as f32 - 32.0).max(1.0)),
            );
            ui.style_mut().visuals.override_text_color = Some(color(a.ink));
            ui.spacing_mut().item_spacing = vec2(10.0, 10.0);
            title(ui, a, label);
            body(ui)
        },
    );
    ctx.accesskit_node_builder(response.response.id, |node| {
        node.set_role(accesskit::Role::Dialog);
        node.set_label(label);
        node.set_modal();
    });
    response
}

/// Keep fields scrollable independently of the error and the footer. When a
/// short window needs a retry banner take the space from gaps before fields.
pub fn form_body<R>(
    ui: &mut Ui,
    a: Appearance,
    error: Option<&str>,
    body: impl FnOnce(&mut Ui) -> R,
) -> R {
    let height = ui.ctx().content_rect().height();
    let tight = height < 540. && error.is_some();
    let gap = if tight { 6. } else { 10. };
    let alert = if error.is_some() {
        a.caption as f32 + 20. + gap
    } else {
        0.
    };
    let reserved =
        2. * a.padding as f32 + a.heading as f32 + a.button as f32 + 52. + 2. * gap + alert;
    ui.spacing_mut().item_spacing.y = gap;
    let result = egui::ScrollArea::vertical()
        .id_salt("fields")
        .max_height((height - reserved).max(95.))
        .auto_shrink([false, true])
        .show(ui, |ui| {
            ui.spacing_mut().item_spacing.y = if tight { 3. } else { 6. };
            if !tight {
                ui.add_space(3.);
            }
            let result = body(ui);
            if !tight {
                ui.add_space(4.);
            }
            result
        });
    if let Some(message) = error {
        super::banner(ui, a, message, None);
    }
    result.inner
}

/// Keep the action bar at its natural height when changing dialog content.
pub fn footer<R>(ui: &mut Ui, a: Appearance, body: impl FnOnce(&mut Ui) -> R) -> R {
    ui.allocate_ui_with_layout(
        vec2(ui.available_width(), a.button as f32),
        Layout::right_to_left(Align::Center),
        body,
    )
    .inner
}

/// A labeled input. The app owns its buffer and validation rules.
pub struct Field<'a> {
    pub id: Id,
    pub label: &'a str,
    pub hint: &'a str,
    pub error: Option<&'a str>,
}

impl Field<'_> {
    /// End a buffer's lifetime when reusing an ID for a different draft.
    /// Do not call this while temporarily showing a confirmation dialog.
    pub fn reset(ctx: &egui::Context, id: Id) {
        egui::TextEdit::store_state(ctx, id, Default::default());
    }
    pub fn show(&self, ui: &mut Ui, a: Appearance, input: &mut String) -> Response {
        let label = self.label;
        ui.label(
            RichText::new(label)
                .size(a.caption as f32)
                .color(color(a.muted)),
        );
        let response = self.input(ui, a, input, 1, "");
        ui.colored_label(color(a.negative), self.error.unwrap_or(" "));
        response
    }

    /// Compact caption and inline validation keep neighboring fields stationary.
    pub fn text(&self, ui: &mut Ui, a: Appearance, input: &mut String) -> Response {
        self.multiline(ui, a, input, 1)
    }

    pub fn multiline(
        &self,
        ui: &mut Ui,
        a: Appearance,
        input: &mut String,
        rows: usize,
    ) -> Response {
        self.caption(ui, a);
        self.input(ui, a, input, rows, "")
    }

    /// Leaves the editable string intact, including empty and invalid partial numbers.
    pub fn number(
        &self,
        ui: &mut Ui,
        a: Appearance,
        input: &mut String,
        quantity: Quantity<'_>,
    ) -> Response {
        self.caption(ui, a);
        let mut changed = false;
        if ui.is_enabled() && ui.memory(|m| m.has_focus(self.id)) {
            let delta = ui.input_mut(|i| {
                if i.consume_key(egui::Modifiers::NONE, egui::Key::ArrowUp) {
                    1
                } else if i.consume_key(egui::Modifiers::NONE, egui::Key::ArrowDown) {
                    -1
                } else {
                    0
                }
            });
            if delta != 0
                && let Some(current) = quantity.parse(input)
            {
                let next = current
                    .saturating_add(delta)
                    .max(quantity.min)
                    .min(quantity.max);
                if next != current {
                    *input = next.to_string();
                    changed = true;
                }
            }
        }
        let mut r = self.input(ui, a, input, 1, quantity.unit);
        if changed {
            r.mark_changed();
        }
        r
    }

    fn caption(&self, ui: &mut Ui, a: Appearance) {
        ui.horizontal(|ui| {
            ui.label(
                RichText::new(self.label)
                    .size(a.body as f32)
                    .color(color(a.ink)),
            );
            if let Some(msg) = self.error {
                ui.label(
                    RichText::new(msg)
                        .size(a.caption as f32)
                        .color(color(a.negative)),
                );
            }
        });
    }

    /// Accessible name without a second visible label, for compact toolbars.
    pub fn inline(&self, ui: &mut Ui, a: Appearance, input: &mut String) -> Response {
        self.input(ui, a, input, 1, "")
    }

    pub(super) fn input(
        &self,
        ui: &mut Ui,
        a: Appearance,
        input: &mut String,
        rows: usize,
        suffix: &str,
    ) -> Response {
        self.padded(ui, a, input, rows, suffix, 0)
    }
    pub(super) fn padded(
        &self,
        ui: &mut Ui,
        a: Appearance,
        input: &mut String,
        rows: usize,
        suffix: &str,
        end: i8,
    ) -> Response {
        let Self {
            id,
            label,
            hint,
            error,
        } = *self;
        ui.visuals_mut().selection.bg_fill = color(a.accent).gamma_multiply(0.32);
        ui.visuals_mut().text_cursor.stroke.color = color(a.accent);
        let outline = if error.is_some() {
            a.negative
        } else if ui.input(|i| i.focused) && ui.memory(|m| m.has_focus(id)) {
            a.accent
        } else {
            a.field
        };
        // A single frame keeps fill and outline on the same curve in every state.
        let field = Frame::new()
            .inner_margin(Margin {
                right: 9 + end,
                ..Margin::symmetric(9, 7)
            })
            .corner_radius(a.control_radius as u8)
            .fill(color(a.base))
            .stroke(Stroke::new(1.5, color(outline)));
        let mut edit = if rows <= 1 {
            egui::TextEdit::singleline(input).return_key(None)
        } else {
            egui::TextEdit::multiline(input).desired_rows(rows)
        };
        if !suffix.is_empty() {
            edit = edit.suffix(
                RichText::new(suffix.to_owned())
                    .size(a.caption as f32)
                    .color(color(a.muted)),
            );
        }
        let response = ui.add(
            edit.id(id)
                .font(FontId::proportional(a.body as f32))
                .desired_width(f32::INFINITY)
                .frame(field)
                .text_color(color(a.ink))
                .hint_text(hint),
        );
        ui.ctx().accesskit_node_builder(id, |node| {
            node.set_label(label);
            node.set_value(input.as_str());
            if !suffix.is_empty() {
                node.set_description(suffix);
            }
            if let Some(err) = error {
                node.set_invalid(accesskit::Invalid::True);
                node.set_description(err);
            }
        });
        if response.gained_focus() {
            response.scroll_to_me(None);
        }
        response
    }
}

/// An inclusive, integer-valued range with an uneditable unit.
#[derive(Clone, Copy)]
pub struct Quantity<'a> {
    pub unit: &'a str,
    pub min: i64,
    pub max: i64,
}
impl Quantity<'_> {
    pub fn parse(self, s: &str) -> Option<i64> {
        s.trim()
            .parse::<i64>()
            .ok()
            .filter(|n| (self.min..=self.max).contains(n))
    }
}

/// Run in the host's raw_input_hook before processing shortcuts. A commit and its
/// Enter key can arrive in either order in the same frame. Keep the composition
/// events for TextEdit and suppress only shortcuts owned by the input method.
#[derive(Default, Clone, Copy)]
pub struct Composition {
    pub active: bool,
    pub handling: bool,
}

pub fn guard_ime(input: &mut egui::RawInput, was_active: bool) -> Composition {
    use egui::{Event, ImeEvent, Key};
    let mut state = Composition {
        active: was_active,
        handling: was_active,
    };
    for event in &input.events {
        match event {
            Event::Ime(ImeEvent::Preedit { text, .. }) => {
                state.active = !text.is_empty();
                state.handling = true;
            }
            Event::Ime(ImeEvent::Commit(_)) => {
                state.active = false;
                state.handling = true;
            }
            _ => {}
        }
    }
    if !input.focused {
        state.active = false;
    }
    if state.handling {
        input.events.retain(|e| {
            !matches!(
                e,
                Event::Key {
                    key: Key::Enter
                        | Key::Escape
                        | Key::Space
                        | Key::Tab
                        | Key::ArrowDown
                        | Key::ArrowUp,
                    pressed: true,
                    ..
                }
            )
        });
    }
    state
}
