use super::{Appearance, Icon, card, color, picker, symbols};
use eframe::egui::{
    self, FontId, Key, Margin, Modifiers, Popup, Response, Sense, Ui, WidgetInfo, accesskit::Role,
    vec2,
};

#[derive(Clone, Copy)]
pub enum MenuTrigger {
    Click,
    Context,
}

pub struct MenuItem<'a, T> {
    pub label: &'a str,
    pub icon: Icon,
    pub action: T,
    pub enabled: bool,
}

#[derive(Clone, Copy)]
struct MenuState {
    cursor: usize,
    anchor: Option<egui::Pos2>,
    initial: bool,
}

/// Context menus can be invoked with Shift+F10 as well as a secondary click.
/// The application supplies the same commands regardless of the invocation method.
pub fn action_menu<T: Copy>(
    ui: &mut Ui,
    a: Appearance,
    anchor: &Response,
    trigger: MenuTrigger,
    items: &[MenuItem<'_, T>],
) -> Option<T> {
    let from_pointer = matches!(trigger, MenuTrigger::Context) && anchor.secondary_clicked();
    let activated = match trigger {
        MenuTrigger::Context => {
            from_pointer
                || (anchor.has_focus()
                    && ui.input_mut(|i| i.consume_key(Modifiers::SHIFT, Key::F10)))
        }
        MenuTrigger::Click => anchor.clicked(),
    };
    anchored_menu(ui, a, anchor, items, activated, from_pointer)
}

/// A row and its action button can share one popup and one return focus.
pub(super) fn anchored_menu<T: Copy>(
    ui: &mut Ui,
    a: Appearance,
    anchor: &Response,
    items: &[MenuItem<'_, T>],
    activated: bool,
    from_pointer: bool,
) -> Option<T> {
    if !anchor.enabled() || items.is_empty() {
        return None;
    }
    let ctx = ui.ctx().clone();
    let id = anchor.id.with("action-menu");
    let open = Popup::is_id_open(&ctx, id);
    if activated && !open {
        let cursor = items.iter().position(|i| i.enabled).unwrap_or(0);
        let at = if from_pointer {
            ctx.pointer_interact_pos()
        } else {
            None
        };
        ctx.data_mut(|d| {
            d.insert_temp(
                id,
                MenuState {
                    cursor,
                    anchor: at,
                    initial: true,
                },
            )
        });
        Popup::open_id(&ctx, id);
        ctx.request_repaint();
    } else if !open {
        return None;
    }
    let mut state = ctx.data(|d| d.get_temp::<MenuState>(id))?;
    state.cursor = state.cursor.min(items.len() - 1);
    let delta = picker::navigation(ui);
    let enter = open && ui.input_mut(|i| i.consume_key(Modifiers::NONE, Key::Enter));
    let escape = ui.input(|i| i.key_pressed(Key::Escape) || i.key_pressed(Key::Tab));
    let mut chosen = None;
    if delta != 0 {
        for _ in items {
            state.cursor =
                (state.cursor as isize + delta).rem_euclid(items.len() as isize) as usize;
            if items[state.cursor].enabled {
                break;
            }
        }
    }
    let mut popup = Popup::from_response(anchor)
        .id(id)
        .open_memory(None)
        .kind(egui::PopupKind::Menu)
        .close_behavior(egui::PopupCloseBehavior::CloseOnClickOutside)
        .width(170.)
        .gap(4.)
        .frame(card(a).inner_margin(Margin::same(6)));
    if let Some(pos) = state.anchor {
        popup = popup.at_position(pos);
    }
    let shown = popup.show(|ui| {
        ui.set_width(156.);
        ui.spacing_mut().item_spacing.y = 2.;
        for (index, entry) in items.iter().enumerate() {
            let (rect, response) = ui
                .add_enabled_ui(entry.enabled, |ui| {
                    ui.allocate_exact_size(
                        vec2(ui.available_width(), a.button as f32),
                        Sense::click(),
                    )
                })
                .inner;
            response.widget_info(|| {
                WidgetInfo::labeled(Role::MenuItem, response.enabled(), entry.label)
            });
            let active = state.cursor == index && entry.enabled;
            if response.hovered()
                && entry.enabled
                && ui.input(|i| i.pointer.delta() != egui::Vec2::ZERO)
            {
                state.cursor = index;
                response.request_focus();
            }
            if active && (state.initial || delta != 0) && response.enabled() {
                response.request_focus();
            }
            if entry.enabled && (active || response.hovered()) {
                ui.painter()
                    .rect_filled(rect, a.control_radius.min(8) as u8, color(a.hovered));
            }
            let ink = if entry.enabled {
                color(a.ink)
            } else {
                color(a.muted).gamma_multiply(0.62)
            };
            symbols::action(
                ui.painter(),
                rect.left_center() + vec2(18., 0.),
                entry.icon,
                ink,
            );
            let mut job = egui::text::LayoutJob::simple_singleline(
                entry.label.to_owned(),
                FontId::proportional(a.body as f32),
                ink,
            );
            job.wrap = egui::text::TextWrapping::truncate_at_width((rect.width() - 44.).max(1.));
            let text = ui.painter().layout_job(job);
            if text.elided {
                super::tooltip(&response, |ui| {
                    ui.label(entry.label);
                });
            }
            ui.painter().galley(
                rect.left_center() + vec2(36., -text.size().y * 0.5),
                text,
                ink,
            );
            if entry.enabled && (response.clicked() || (active && enter)) {
                chosen = Some(entry.action);
            }
        }
        if ui.is_enabled() {
            state.initial = false;
        }
    });
    super::motion::popup(
        a,
        state.anchor.unwrap_or_else(|| anchor.rect.center()),
        shown,
    );
    ctx.data_mut(|d| d.insert_temp(id, state));
    if chosen.is_some() || escape || (activated && open && !from_pointer) {
        Popup::close_id(&ctx, id);
        anchor.request_focus();
        ctx.request_repaint();
    }
    chosen
}
