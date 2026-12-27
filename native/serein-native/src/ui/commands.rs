//! In-window command search. The host owns shortcuts, enabled state and execution.
use super::{Appearance, Field, Icon, color, dialog_width, picker::navigation, symbols};
use eframe::egui::{
    self, Align2, FontId, Id, Key, Modifiers, Sense, WidgetInfo, accesskit::Role, vec2,
};

pub struct Command<'a, T> {
    pub id: T,
    pub label: &'a str,
    pub keywords: &'a [&'a str],
    pub icon: Icon,
    pub enabled: bool,
}

#[derive(Default)]
pub struct CommandMenu {
    open: bool,
    first_frame: bool,
    ime: super::Composition,
    enter_down: bool,
    origin: Option<Id>,
    query: String,
    cursor: usize,
}

impl CommandMenu {
    /// Use in the host's raw_input_hook instead of calling guard_ime twice.
    /// egui recomputes repeat after IME handling. Track the physical key here
    /// so a held candidate-confirmation Enter never becomes a fresh command.
    pub fn prepare_input(&mut self, input: &mut egui::RawInput) -> super::Composition {
        if !input.focused {
            self.enter_down = false;
        }
        input.events.retain(|event| {
            if let egui::Event::Key {
                key: Key::Enter,
                pressed,
                repeat,
                ..
            } = event
            {
                let held = self.enter_down;
                self.enter_down = *pressed;
                return !*pressed || !self.open || (!held && !*repeat);
            }
            true
        });
        self.ime = super::guard_ime(input, self.ime.active);
        self.ime
    }
    pub fn is_open(&self) -> bool {
        self.open
    }
    pub fn open(&mut self, ctx: &egui::Context, origin: Option<Id>) {
        if self.open {
            return;
        }
        self.open = true;
        self.first_frame = true;
        self.query.clear();
        self.cursor = 0;
        self.origin = origin.or_else(|| ctx.memory(|m| m.focused()));
        ctx.request_repaint();
    }

    /// Call after painting the page. Route raw IME events through prepare_input first.
    /// Disabled actions are never offered. Dispatch the returned ID in the host.
    pub fn show<T: Copy>(
        &mut self,
        ctx: &egui::Context,
        a: Appearance,
        id: Id,
        commands: &[Command<'_, T>],
    ) -> Option<T> {
        if !self.open {
            // On the closing frame the modal still owns keyboard focus. Restore once
            // the host is enabled again, unless the command focused another target.
            if let Some(origin) = self.origin.take() {
                ctx.memory_mut(|m| {
                    if m.focused().is_none_or(|focus| focus == id.with("search")) {
                        m.request_focus(origin);
                    }
                });
            }
            return None;
        }
        let input = id.with("search");
        if self.first_frame {
            Field::reset(ctx, input);
        }
        let mut chosen = None;
        let mut escape = false;
        let modal = dialog_width(ctx, a, id, "命令面板", 456., |ui| {
            let ready = !self.first_frame && ui.is_enabled();
            let delta = if ready { navigation(ui) } else { 0 };
            let enter = ready
                && ui.input_mut(|i| {
                    let fresh = i.events.iter().any(|e| {
                        matches!(
                            e,
                            egui::Event::Key {
                                key: Key::Enter,
                                pressed: true,
                                repeat: false,
                                ..
                            }
                        )
                    });
                    i.consume_key(Modifiers::NONE, Key::Enter) && fresh
                });
            escape = ready && ui.input_mut(|i| i.consume_key(Modifiers::NONE, Key::Escape));
            let search = Field {
                id: input,
                label: "搜索操作",
                hint: "搜索操作",
                error: None,
            }
            .inline(ui, a, &mut self.query);
            if self.first_frame && ui.is_enabled() {
                search.request_focus();
                self.first_frame = false;
            }
            if search.changed() {
                self.cursor = 0;
            }
            let query = self.query.trim().to_lowercase();
            let results = commands
                .iter()
                .filter(|item| {
                    item.enabled
                        && (item.label.to_lowercase().contains(&query)
                            || item
                                .keywords
                                .iter()
                                .any(|word| word.to_lowercase().contains(&query)))
                })
                .collect::<Vec<_>>();
            if results.is_empty() {
                ui.vertical_centered(|ui| {
                    ui.add_space(18.);
                    ui.colored_label(color(a.muted), "没有匹配的操作");
                    ui.add_space(18.);
                });
            } else {
                self.cursor =
                    (self.cursor as isize + delta).rem_euclid(results.len() as isize) as usize;
                ui.spacing_mut().item_spacing.y = 4.;
                egui::ScrollArea::vertical()
                    .max_height((ctx.content_rect().height() - 205.).clamp(60., 285.))
                    .show(ui, |ui| {
                        for (index, item) in results.iter().enumerate() {
                            let active = index == self.cursor;
                            let (row, response) = ui.allocate_exact_size(
                                vec2(ui.available_width(), a.button as f32 + 6.),
                                Sense::click(),
                            );
                            let response = response.on_hover_cursor(egui::CursorIcon::PointingHand);
                            response.widget_info(|| {
                                WidgetInfo::selected(
                                    Role::ListBoxOption,
                                    ui.is_enabled(),
                                    active,
                                    item.label,
                                )
                            });
                            ctx.accesskit_node_builder(response.id, |node| {
                                node.set_selected(active)
                            });
                            if response.hovered() || active {
                                ui.painter().rect_filled(
                                    row,
                                    a.control_radius as u8,
                                    color(if active { a.wash } else { a.hovered }),
                                );
                            }
                            let tint = color(if active { a.accent } else { a.ink });
                            symbols::action(
                                ui.painter(),
                                row.left_center() + vec2(19., 0.),
                                item.icon,
                                tint,
                            );
                            ui.painter()
                                .with_clip_rect(row.intersect(ui.clip_rect()))
                                .text(
                                    row.left_center() + vec2(38., 0.),
                                    Align2::LEFT_CENTER,
                                    item.label,
                                    FontId::proportional(a.body as f32),
                                    tint,
                                );
                            if active && (delta != 0 || search.changed()) {
                                response.scroll_to_me(None);
                            }
                            if ready
                                && (response.clicked_by(egui::PointerButton::Primary)
                                    || response.clicked()
                                        && !ctx.input(|i| i.key_pressed(Key::Enter))
                                    || active && enter)
                            {
                                chosen = Some(item.id);
                            }
                        }
                    });
            }
            ui.add_space(4.);
            ui.separator();
            ui.label(
                egui::RichText::new("↑ ↓  选择      Enter  执行      Esc  关闭")
                    .size(a.caption as f32)
                    .color(color(a.muted)),
            );
        });
        if escape || modal.backdrop_response.clicked() || chosen.is_some() {
            self.open = false;
            ctx.memory_mut(|m| m.surrender_focus(input));
            ctx.request_repaint();
        }
        chosen
    }
}
