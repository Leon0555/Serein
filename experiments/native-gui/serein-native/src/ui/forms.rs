use super::{Appearance, card, color, title};
use eframe::egui::{
    self, Align, Color32, FontId, Frame, Id, Layout, Margin, Response, RichText, Stroke, Ui,
    accesskit, vec2,
};

/// Shows a named modal. A backdrop click is reported, never interpreted as permission to discard.
pub fn dialog<R>(
    ctx: &egui::Context,
    a: Appearance,
    id: Id,
    label: &str,
    body: impl FnOnce(&mut Ui) -> R,
) -> egui::ModalResponse<R> {
    let response = egui::Modal::new(id)
        .frame(card(a))
        .backdrop_color(Color32::from_black_alpha(92))
        .show(ctx, |ui| {
            ui.set_width(
                360.0_f32
                    .min((ctx.content_rect().width() - 2.0 * a.padding as f32 - 32.0).max(1.0)),
            );
            ui.style_mut().visuals.override_text_color = Some(color(a.ink));
            ui.spacing_mut().item_spacing = vec2(10.0, 10.0);
            title(ui, a, label);
            body(ui)
        });
    ctx.accesskit_node_builder(response.response.id, |node| {
        node.set_role(accesskit::Role::Dialog);
        node.set_label(label);
        node.set_modal();
    });
    response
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

/// Single-line text with a reserved error line. The app owns the buffer and validation.
pub struct Field<'a> {
    pub id: Id,
    pub label: &'a str,
    pub hint: &'a str,
    pub error: Option<&'a str>,
}

impl Field<'_> {
    pub fn show(&self, ui: &mut Ui, a: Appearance, input: &mut String) -> Response {
        let Self {
            id,
            label,
            hint,
            error,
        } = *self;
        ui.label(
            RichText::new(label)
                .size(a.caption as f32)
                .color(color(a.muted)),
        );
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
            .inner_margin(Margin::symmetric(9, 7))
            .corner_radius(a.control_radius as u8)
            .fill(color(a.base))
            .stroke(Stroke::new(1.5, color(outline)));
        let response = ui.add(
            egui::TextEdit::singleline(input)
                .id(id)
                .font(FontId::proportional(a.body as f32))
                .return_key(None)
                .desired_width(f32::INFINITY)
                .frame(field)
                .text_color(color(a.ink))
                .hint_text(hint),
        );
        ui.ctx().accesskit_node_builder(id, |node| {
            node.set_label(label);
            if let Some(err) = error {
                node.set_invalid(accesskit::Invalid::True);
                node.set_description(err);
            }
        });
        ui.colored_label(color(a.negative), error.unwrap_or(" "));
        response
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
    if state.handling {
        input.events.retain(|e| {
            !matches!(
                e,
                Event::Key {
                    key: Key::Enter | Key::Escape | Key::Space | Key::Tab,
                    pressed: true,
                    ..
                }
            )
        });
    }
    state
}
