//! Optional, in-memory changes keyed by immutable file IDs. Source order is never rewritten.
use super::{Appearance, AssetEntry, Field, color};
use eframe::egui::{self, Key, Modifiers, Sense, Ui, vec2};
use std::collections::{HashMap, HashSet};

#[derive(Default)]
pub struct AssetEdits {
    names: HashMap<String, String>,
    hidden: HashSet<String>,
    pub(super) dismissed: bool,
    pub(super) history: Vec<Vec<String>>,
    pub(super) restoring: Vec<String>,
    pub(super) after_undo: bool,
    pub(super) undo_hint: Option<String>,
    pub(super) draft: Option<InlineRename>,
    pub(super) hit_rows: Vec<(egui::Rect, String)>,
    pub(super) next_row: Option<String>,
    pub(super) restore: Option<String>,
    reserved: Vec<(String, String, String)>,
}

pub struct InlineRename {
    pub id: String,
    pub name: String,
    initial: bool,
    field: Option<egui::Rect>,
    error: Option<&'static str>,
}

impl InlineRename {
    pub fn new(id: &str, name: &str) -> Self {
        Self {
            id: id.into(),
            name: name.into(),
            initial: true,
            field: None,
            error: None,
        }
    }
    pub fn error(&self) -> Option<&str> {
        self.error
    }
    pub fn validate(&mut self, others: impl IntoIterator<Item = String>) -> bool {
        let text = self.name.trim();
        self.error = if text.is_empty()
            || text.ends_with('.')
            || text
                .chars()
                .any(|c| c.is_control() || r#"\/:*?"<>|"#.contains(c))
        {
            Some("请输入有效文件名")
        } else if others
            .into_iter()
            .any(|s| s.to_lowercase() == text.to_lowercase())
        {
            Some("此目录已有同名文件")
        } else {
            None
        };
        self.error.is_none()
    }

    /// Return Some(true) for a requested commit, Some(false) for cancellation.
    /// The caller filters composition events with guard_ime before drawing.
    pub fn show(&mut self, ui: &mut Ui, a: Appearance, rect: egui::Rect) -> Option<bool> {
        let id = ui.make_persistent_id(("rename", &self.id));
        use egui::text::{CCursor, CCursorRange};
        if self.initial {
            self.initial = false;
            let stem = self
                .name
                .rsplit_once('.')
                .filter(|(s, _)| !s.is_empty())
                .map_or(self.name.as_str(), |(s, _)| s);
            let mut state = egui::text_edit::TextEditState::default();
            state.cursor.set_char_range(Some(CCursorRange::two(
                CCursor::new(0),
                CCursor::new(stem.chars().count()),
            )));
            egui::TextEdit::store_state(ui.ctx(), id, state);
            ui.memory_mut(|m| m.request_focus(id));
        }
        let mut field_ui = ui.new_child(
            egui::UiBuilder::new()
                .max_rect(rect)
                .layout(egui::Layout::left_to_right(egui::Align::Center)),
        );
        let editor = Field {
            id,
            label: "新文件名",
            hint: "文件名",
            error: self.error,
        }
        .inline(&mut field_ui, a, &mut self.name);
        self.field = Some(editor.rect);
        if editor.changed() {
            self.error = None;
        }
        if let Some(msg) = self.error {
            let font = egui::FontId::proportional(a.caption as f32);
            let pos = editor.rect.left_bottom() + vec2(0., 1.);
            let galley = ui
                .painter()
                .layout_no_wrap(msg.into(), font, color(a.negative));
            let bounds = egui::Rect::from_min_size(pos, galley.size() + vec2(12., 4.));
            let painter = ui.ctx().layer_painter(egui::LayerId::new(
                egui::Order::Foreground,
                id.with("error"),
            ));
            painter.rect_filled(bounds, 5, color(a.base));
            painter.galley(pos + vec2(6., 2.), galley, color(a.negative));
            ui.ctx().accesskit_node_builder(id.with("alert"), |node| {
                node.set_role(egui::accesskit::Role::Alert);
                node.set_label(msg);
            });
            editor.request_focus();
        }
        if ui.is_enabled() && ui.input_mut(|i| i.consume_key(Modifiers::NONE, Key::Escape)) {
            return Some(false);
        }
        if editor.has_focus() && ui.input_mut(|i| i.consume_key(Modifiers::NONE, Key::Enter)) {
            return Some(true);
        }
        if editor.lost_focus() && ui.input(|i| i.focused) {
            return Some(true);
        }
        None
    }
}

impl AssetEdits {
    pub fn files(&self, source: &[AssetEntry]) -> Vec<AssetEntry> {
        source
            .iter()
            .filter(|f| !self.hidden.contains(&f.id))
            .map(|file| {
                let mut row = file.clone();
                if let Some(name) = self.names.get(&row.id) {
                    row.name = name.clone()
                }
                row
            })
            .collect()
    }
    pub(super) fn project(&mut self, source: &[AssetEntry]) -> Vec<AssetEntry> {
        self.reserved = source
            .iter()
            // Every hidden file can be restored and must retain its name.
            .map(|f| {
                (
                    f.id.clone(),
                    f.folder.clone(),
                    self.names.get(&f.id).unwrap_or(&f.name).clone(),
                )
            })
            .collect();
        if self
            .draft
            .as_ref()
            .is_some_and(|d| !source.iter().any(|f| f.id == d.id))
        {
            self.draft = None;
        }
        self.files(source)
    }
    pub(super) fn reserved_name(&self, id: &str) -> Option<&str> {
        self.reserved
            .iter()
            .find(|f| f.0 == id)
            .map(|f| f.2.as_str())
    }
    pub(super) fn remove(&mut self, ids: &[String]) {
        if !ids.is_empty() {
            self.hidden.extend(ids.iter().cloned());
            self.dismissed = false;
            self.after_undo = false;
            self.history.push(ids.to_vec());
        }
    }
    pub(super) fn undo(&mut self) {
        let Some(batch) = self.history.pop() else {
            return;
        };
        self.dismissed = false;
        for id in &batch {
            self.hidden.remove(id);
        }
        self.after_undo = true;
        self.restoring = batch;
    }
    fn commit(&mut self) -> bool {
        let Some(d) = &mut self.draft else {
            return true;
        };
        let Some((key, folder, _)) = self.reserved.iter().find(|(id, _, _)| id == &d.id) else {
            return false;
        };
        let others = self
            .reserved
            .iter()
            .filter(|(id, f, _)| f == folder && id != key)
            .map(|(_, _, n)| n.clone());
        if !d.validate(others) {
            return false;
        }
        self.names.insert(d.id.clone(), d.name.trim().to_owned());
        self.draft = None;
        true
    }
    // Resolve an outside activation before its destination processes the event.
    pub fn leave_on_action(&mut self, ui: &Ui) -> bool {
        let Some(rect) = self.draft.as_ref().and_then(|d| d.field) else {
            return true;
        };
        let leave = ui.input(|i| {
            i.events.iter().any(|event| match event {
                egui::Event::PointerButton {
                    pos, pressed: true, ..
                } => !rect.contains(*pos),
                egui::Event::AccessKitActionRequest(req) => {
                    req.action == egui::accesskit::Action::Click
                }
                egui::Event::Key {
                    key: Key::Tab,
                    pressed: true,
                    ..
                } => true,
                _ => false,
            })
        });
        if !leave {
            return true;
        }
        if !self.commit() {
            return false;
        }
        // Use last frame's ID before sorting the newly committed names.
        if let Some(pos) = ui.input(|i| {
            i.events.iter().find_map(|ev| match ev {
                egui::Event::PointerButton {
                    pos,
                    pressed: true,
                    button: egui::PointerButton::Primary,
                    modifiers,
                } if modifiers.is_none() => Some(*pos),
                _ => None,
            })
        }) && let Some((_, id)) = self.hit_rows.iter().find(|(area, _)| area.contains(pos))
        {
            self.next_row = Some(id.clone());
            self.restore = Some(id.clone());
        }
        true
    }
    pub(super) fn edit_row(
        &mut self,
        ui: &mut Ui,
        a: Appearance,
        rect: egui::Rect,
        file: &AssetEntry,
    ) {
        let Some(d) = &mut self.draft else { return };
        if let Some(commit) = d.show(ui, a, rect) {
            if !commit || self.commit() {
                self.restore = Some(file.id.clone());
                self.draft = None;
            }
            ui.ctx().request_repaint();
        }
    }
    pub fn is_editing(&self) -> bool {
        self.draft.is_some()
    }
}

/// Reorder a short list of (stable ID, visible name) pairs in place.
pub fn reorder_list(ui: &mut Ui, a: Appearance, items: &mut [(String, String)]) -> bool {
    let mut change = None;
    let total = items.len();
    let pitch = a.row as f32 + ui.spacing().item_spacing.y;
    let top = ui.next_widget_position().y;
    let mut indicator = None;
    let mut focused = None;
    for (index, (id, label)) in items.iter().enumerate() {
        let (_, rect) = ui.allocate_space(vec2(ui.available_width(), a.row as f32));
        let handle = rect.with_max_x(rect.right() - 2. * a.button as f32 - 10.);
        let drag = ui
            .interact(
                handle,
                ui.make_persistent_id(("move", id)),
                Sense::click_and_drag(),
            )
            .on_hover_cursor(egui::CursorIcon::Grab);
        drag.widget_info(|| {
            egui::WidgetInfo::labeled(
                egui::accesskit::Role::Button,
                ui.is_enabled(),
                format!("第 {} 位，{}", index + 1, label),
            )
        });
        ui.painter().rect_filled(
            rect,
            a.control_radius as u8,
            color(if drag.dragged() { a.wash } else { a.panel }),
        );
        let p = rect.left_center() + vec2(16., 0.);
        for x in [-2., 2.] {
            for y in [-5., 0., 5.] {
                ui.painter()
                    .circle_filled(p + vec2(x, y), 1.3, color(a.muted));
            }
        }
        ui.painter().with_clip_rect(handle).text(
            p + vec2(16., 0.),
            egui::Align2::LEFT_CENTER,
            label,
            egui::FontId::proportional(a.body as f32),
            color(a.ink),
        );
        if drag.has_focus() {
            focused = Some(drag.clone());
        }
        if (drag.dragged() || drag.drag_stopped())
            && let Some(pos) = ui.input(|i| i.pointer.latest_pos())
        {
            let to = (((pos.y - top) / pitch).floor() as usize).min(total - 1);
            if to != index {
                indicator = Some(top + pitch * (if to > index { to + 1 } else { to }) as f32 - 2.);
                if drag.drag_stopped() && ui.input(|i| i.pointer.primary_released()) {
                    change = Some((index, to, drag.id));
                }
            }
        }
        for (up, key) in [(true, Key::ArrowUp), (false, Key::ArrowDown)] {
            let enabled = if up { index > 0 } else { index + 1 < total };
            let base =
                rect.right_center() - vec2((if up { 1.5 } else { 0.5 }) * a.button as f32 + 6., 0.);
            let area = egui::Rect::from_center_size(base, vec2(a.button as f32, a.button as f32));
            let name = format!("{} {}", if up { "上移" } else { "下移" }, label);
            let mut child = ui.new_child(egui::UiBuilder::new().max_rect(area));
            if !enabled {
                child.disable();
            }
            let r = child.interact(
                area,
                ui.make_persistent_id(("direction", id, up)),
                Sense::click(),
            );
            r.widget_info(|| {
                egui::WidgetInfo::labeled(egui::accesskit::Role::Button, r.enabled(), &name)
            });
            if r.has_focus() {
                focused = Some(r.clone());
            }
            if r.hovered() {
                ui.painter()
                    .rect_filled(area, a.control_radius as u8, color(a.wash));
            }
            let ink = color(if r.hovered() { a.accent } else { a.ink })
                .gamma_multiply(if enabled { 1. } else { 0.32 });
            let sign = if up { 1. } else { -1. };
            let apex = base + vec2(0., -sign * 2.);
            for x in [-5., 5.] {
                ui.painter()
                    .line_segment([apex, base + vec2(x, sign * 3.)], (1.5, ink));
            }
            if enabled
                && (r.clicked()
                    || drag.has_focus() && ui.input_mut(|i| i.consume_key(Modifiers::ALT, key)))
            {
                change = Some((index, if up { index - 1 } else { index + 1 }, drag.id));
            }
        }
    }
    // Rows touch in a settings card. Paint the one focus ring above all row fills.
    if let Some(response) = focused {
        super::focus_ring(ui, a, &response);
    }
    if let Some(y) = indicator {
        ui.painter()
            .hline(ui.max_rect().x_range(), y, (2., color(a.accent)));
    }
    if let Some((from, to, id)) = change {
        if from < to {
            items[from..=to].rotate_left(1)
        } else {
            items[to..=from].rotate_right(1)
        }
        ui.memory_mut(|m| m.request_focus(id));
        ui.ctx().request_repaint();
        true
    } else {
        false
    }
}
