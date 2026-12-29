//! Page-scoped collection selection. Commands and menus share stable IDs.
use super::{Appearance, Icon, MenuItem, MenuTrigger, action_menu, color};
use eframe::egui::{self, Key, Modifiers, Ui, WidgetInfo, accesskit::Role, vec2};

#[derive(Clone, Copy)]
pub enum SelectionAction {
    Copy,
    All,
    Clear,
    Rename,
    Remove,
    Undo,
}

#[derive(Default)]
pub struct PageSelection {
    page: Vec<(String, String)>,
    selected: Vec<String>,
    anchor: Option<usize>,
    pub(super) removed_slot: Option<usize>,
    pub(super) focus_more: bool,
    pub editor: Option<super::AssetEdits>,
}
impl PageSelection {
    pub fn ids(&self) -> &[String] {
        &self.selected
    }
    pub fn sync(&mut self, rows: impl IntoIterator<Item = (String, String)>) {
        let next: Vec<_> = rows.into_iter().collect();
        if self.page != next {
            self.clear();
            self.page = next;
        }
    }
    pub fn clear(&mut self) {
        self.selected.clear();
        self.anchor = None;
    }
    pub fn select(&mut self, id: &str, toggle: bool, range: bool) {
        let Some(index) = self.page.iter().position(|(k, _)| k == id) else {
            return;
        };
        if range {
            let start = *self.anchor.get_or_insert(0);
            self.selected = self.page[start.min(index)..=start.max(index)]
                .iter()
                .map(|(k, _)| k.clone())
                .collect();
        } else {
            self.anchor = Some(index);
            if !toggle {
                self.selected.clear();
            }
            if self.selected.iter().any(|s| s == id) {
                self.selected.retain(|s| s != id);
            } else {
                self.selected.push(id.to_owned());
                self.selected
                    .sort_by_key(|k| self.page.iter().position(|(s, _)| k == s));
            }
        }
    }
    pub fn items(&self) -> Vec<MenuItem<'static, SelectionAction>> {
        let any = !self.selected.is_empty();
        let mut items = vec![
            MenuItem {
                label: "复制名称",
                icon: Icon::Copy,
                action: SelectionAction::Copy,
                enabled: any,
            },
            MenuItem {
                label: "全选本页",
                icon: Icon::Check,
                action: SelectionAction::All,
                enabled: self.selected.len() < self.page.len(),
            },
            MenuItem {
                label: "取消选择",
                icon: Icon::Close,
                action: SelectionAction::Clear,
                enabled: any,
            },
        ];
        if let Some(editor) = &self.editor {
            items.extend([
                MenuItem {
                    label: "重命名",
                    icon: Icon::Pencil,
                    action: SelectionAction::Rename,
                    enabled: self.selected.len() == 1,
                },
                MenuItem {
                    label: "移出素材库",
                    icon: Icon::Trash,
                    action: SelectionAction::Remove,
                    enabled: any,
                },
                MenuItem {
                    label: "撤销移出",
                    icon: Icon::Undo,
                    action: SelectionAction::Undo,
                    enabled: !editor.history.is_empty(),
                },
            ]);
            if editor.draft.is_some() {
                for item in &mut items {
                    item.enabled = false;
                }
            }
        }
        items
    }
    pub fn perform(&mut self, ctx: &egui::Context, action: SelectionAction) {
        if self.editor.as_ref().is_some_and(|e| e.draft.is_some()) {
            return;
        }
        match action {
            SelectionAction::Rename => {
                if let Some(editor) = &mut self.editor
                    && self.selected.len() == 1
                    && let Some((id, name)) =
                        self.page.iter().find(|(id, _)| id == &self.selected[0])
                {
                    editor.draft = Some(super::InlineRename::new(id, name));
                }
            }
            SelectionAction::Remove => {
                if let Some(editor) = &mut self.editor {
                    self.removed_slot = self
                        .page
                        .iter()
                        .position(|(id, _)| self.selected.contains(id));
                    editor.remove(&self.selected);
                    self.clear()
                }
            }
            SelectionAction::Undo => {
                if let Some(editor) = &mut self.editor {
                    editor.undo()
                }
            }
            SelectionAction::All => {
                self.anchor = (!self.page.is_empty()).then_some(0);
                self.selected = self.page.iter().map(|(k, _)| k.clone()).collect();
            }
            SelectionAction::Clear => self.clear(),
            SelectionAction::Copy if !self.selected.is_empty() => {
                let names = self
                    .page
                    .iter()
                    .filter(|(k, _)| self.selected.contains(k))
                    .map(|(_, s)| s.as_str())
                    .collect::<Vec<_>>();
                ctx.copy_text(names.join("\n"));
            }
            SelectionAction::Copy => return,
        }
        ctx.request_repaint();
    }
    pub fn row(
        &mut self,
        ui: &mut Ui,
        a: Appearance,
        rect: egui::Rect,
        key: &str,
        label: &str,
    ) -> bool {
        let id = ui.scope_id().with(("file", key));
        let r = ui.interact(rect, id, egui::Sense::click());
        // Use the event's modifiers even if Shift or Ctrl was released before the next paint.
        let mods = ui.input(|input| {
            input
                .events
                .iter()
                .rev()
                .find_map(|e| match e {
                    egui::Event::Key {
                        key: Key::ArrowDown | Key::ArrowUp | Key::F10 | Key::Space | Key::Enter,
                        pressed: true,
                        modifiers,
                        ..
                    }
                    | egui::Event::PointerButton {
                        pressed: false,
                        modifiers,
                        ..
                    } => Some(*modifiers),
                    _ => None,
                })
                .unwrap_or(input.modifiers)
        });
        if let Some(e) = &mut self.editor
            && e.restore.as_deref() == Some(key)
        {
            r.request_focus();
            e.restore = None;
        }
        let context = r.secondary_clicked()
            || (r.has_focus() && mods.shift && ui.input(|i| i.key_pressed(Key::F10)));
        let keys = r.enabled() && r.has_focus() && !egui::Popup::is_any_open(ui.ctx());
        let space = keys && ui.input(|i| i.key_pressed(Key::Space));
        let repeat = keys
            && ui.input(|i| {
                i.events.iter().any(|e| {
                    matches!(
                        e,
                        egui::Event::Key {
                            key: Key::Space,
                            repeat: true,
                            ..
                        }
                    )
                })
            });
        if context || ((r.clicked() || space) && !repeat && !egui::Popup::is_any_open(ui.ctx())) {
            r.request_focus();
            if !context || !self.selected.iter().any(|id| id == key) {
                // Windows TogglePattern sends Click to the checkbox. It acts on that
                // file alone, even when a range modifier is held elsewhere.
                let toggle = ui
                    .input(|i| i.has_accesskit_action_request(id, egui::accesskit::Action::Click));
                self.select(
                    key,
                    !context && (toggle || mods.command || space),
                    !context && !toggle && mods.shift,
                );
            }
            ui.ctx().request_repaint();
        }
        if r.has_focus() {
            ui.memory_mut(|m| {
                m.set_focus_lock_filter(
                    id,
                    egui::EventFilter {
                        vertical_arrows: true,
                        escape: true,
                        ..Default::default()
                    },
                )
            });
            if r.gained_focus() {
                r.scroll_to_me(None);
            }
        }
        if keys {
            if self.editor.is_some() && ui.input_mut(|i| i.consume_key(Modifiers::NONE, Key::F2)) {
                self.select(key, false, false);
                self.perform(ui.ctx(), SelectionAction::Rename);
            }
            if ui.input_mut(|i| i.consume_key(Modifiers::COMMAND, Key::A)) {
                self.perform(ui.ctx(), SelectionAction::All);
            }
            if ui.input_mut(|i| i.consume_key(Modifiers::NONE, Key::Escape)) {
                self.perform(ui.ctx(), SelectionAction::Clear);
            }
            let offset = ui.input_mut(|i| {
                if i.consume_key(mods, Key::ArrowDown) {
                    1
                } else if i.consume_key(mods, Key::ArrowUp) {
                    -1
                } else {
                    0
                }
            });
            if offset != 0
                && let Some(n) = self
                    .page
                    .iter()
                    .position(|(k, _)| k == key)
                    .and_then(|i| i.checked_add_signed(offset))
                && let Some((other, _)) = self.page.get(n).cloned()
            {
                let next = ui.scope_id().with(("file", other.as_str()));
                ui.memory_mut(|m| m.request_focus(next));
                if mods.shift {
                    self.select(&other, false, true);
                }
                ui.ctx().request_repaint();
            }
        }
        if let Some(action) = action_menu(ui, a, &r, MenuTrigger::Context, &self.items()) {
            self.perform(ui.ctx(), action);
        }
        let selected = self.selected.iter().any(|id| id == key);
        r.widget_info(|| WidgetInfo::selected(Role::CheckBox, ui.is_enabled(), selected, label));
        if selected || r.hovered() {
            ui.painter().rect_filled(
                rect.shrink2(vec2(0., 1.)),
                a.control_radius as u8,
                color(if selected { a.wash } else { a.panel }),
            );
        }
        if super::focus_visible(&r) {
            ui.painter().rect_stroke(
                rect.shrink(1.),
                a.control_radius as u8,
                (1.5, color(a.accent)),
                egui::StrokeKind::Inside,
            );
        }
        selected
    }
}

/// Reserve the same space for headings and batch controls.
pub fn selection_toolbar(ui: &mut Ui, a: Appearance, rect: egui::Rect, s: &mut PageSelection) {
    let items = s.items();
    let area = rect.shrink2(vec2(6., 0.));
    ui.scope_builder(
        egui::UiBuilder::new()
            .max_rect(area)
            .layout(egui::Layout::right_to_left(egui::Align::Center)),
        |ui| {
            ui.spacing_mut().item_spacing.x = 4.;
            let more = ui
                .add_enabled_ui(s.editor.is_some() || !s.page.is_empty(), |ui| {
                    super::icon_button(ui, a, "更多操作", Icon::More)
                })
                .inner;
            if std::mem::take(&mut s.focus_more) {
                more.request_focus();
            }
            if let Some(action) = action_menu(ui, a, &more, MenuTrigger::Click, &items) {
                s.perform(ui.ctx(), action);
            }
            if let Some(e) = &s.editor
                && s.selected.is_empty()
                && !e.dismissed
                && let Some(batch) = e.history.last()
            {
                let summary = e
                    .undo_hint
                    .clone()
                    .unwrap_or_else(|| format!("已移出 {} 项", batch.len()));
                if super::icon_button(ui, a, "收起提示", Icon::Close).clicked() {
                    if let Some(e) = &mut s.editor {
                        e.dismissed = true;
                    }
                    more.request_focus();
                }
                let undo = super::button(ui, a, "撤销移出", super::Button::Quiet, Some(Icon::Undo));
                if s.page.is_empty() && s.removed_slot.take().is_some() {
                    undo.request_focus();
                }
                super::focus_ring(ui, a, &undo);
                ui.with_layout(egui::Layout::left_to_right(egui::Align::Center), |ui| {
                    ui.add_space(6.);
                    ui.add(
                        egui::Label::new(
                            egui::RichText::new(summary)
                                .size(a.caption as f32)
                                .color(color(a.muted)),
                        )
                        .truncate(),
                    );
                });
                if undo.clicked() {
                    s.perform(ui.ctx(), SelectionAction::Undo);
                }
            } else if !s.selected.is_empty() {
                let clear = super::icon_button(ui, a, items[2].label, items[2].icon);
                let copy = super::button(
                    ui,
                    a,
                    items[0].label,
                    super::Button::Quiet,
                    Some(items[0].icon),
                );
                if s.editor.is_some() {
                    let remove = super::icon_button(ui, a, "移出素材库", Icon::Trash);
                    if s.selected.len() == 1
                        && super::icon_button(ui, a, "重命名", Icon::Pencil).clicked()
                    {
                        s.perform(ui.ctx(), SelectionAction::Rename);
                    }
                    if remove.clicked() {
                        s.perform(ui.ctx(), SelectionAction::Remove);
                    }
                }
                super::focus_ring(ui, a, &copy);
                if clear.clicked() {
                    s.perform(ui.ctx(), items[2].action);
                    more.request_focus();
                }
                if copy.clicked() {
                    s.perform(ui.ctx(), items[0].action);
                }
                ui.with_layout(egui::Layout::left_to_right(egui::Align::Center), |ui| {
                    ui.add_space(6.);
                    ui.label(
                        egui::RichText::new(format!("已选 {} 项", s.selected.len()))
                            .size(a.caption as f32)
                            .color(color(a.accent))
                            .strong(),
                    );
                });
            }
        },
    );
}
