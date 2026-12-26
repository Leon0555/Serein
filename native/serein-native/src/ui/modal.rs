//! The host owns its records. The session owns the uncommitted copy and focus targets.
use super::{Appearance, Button, button, color, dialog, focus_ring, footer};
use eframe::egui::{self, Id};

#[derive(Debug, PartialEq, Clone, Copy)]
pub enum CloseIntent {
    Cancel,
    Quit,
}

pub struct EditSession<T> {
    pub draft: T,
    original: T,
    pub origin: Id,
    pending: Option<CloseIntent>,
    field: Id,
    restore: bool,
}

impl<T: Clone + PartialEq> EditSession<T> {
    pub fn new(value: T, origin: Id, first_field: Id) -> Self {
        Self {
            draft: value.clone(),
            original: value,
            origin,
            pending: None,
            field: first_field,
            restore: true,
        }
    }

    pub fn dirty(&self) -> bool {
        self.draft != self.original
    }
    pub fn confirming(&self) -> Option<CloseIntent> {
        self.pending
    }

    /// True means the editor can close immediately, with no draft to lose.
    #[must_use]
    pub fn request_close(&mut self, intent: CloseIntent) -> bool {
        if !self.dirty() {
            return true;
        }
        self.pending.get_or_insert(intent);
        false
    }

    pub fn resume(&mut self) {
        self.pending = None;
        self.restore = true;
    }

    /// A requested move (validation or resume) takes priority over the old focused widget.
    pub fn remember(&mut self, id: Id) {
        if !self.restore {
            self.field = id;
        }
    }
    pub fn focus(&mut self, id: Id) {
        self.field = id;
        self.restore = true;
    }

    pub fn restore_focus(&mut self, ctx: &egui::Context) {
        if std::mem::take(&mut self.restore) {
            ctx.memory_mut(|m| m.request_focus(self.field));
        }
    }
}

#[derive(Debug, PartialEq, Clone, Copy)]
pub enum DiscardChoice {
    KeepEditing,
    Discard,
}

/// Default and Escape are always the non-destructive choice.
pub fn confirm_discard(
    ctx: &egui::Context,
    a: Appearance,
    id: Id,
    description: &str,
) -> Option<DiscardChoice> {
    let mut choice = None;
    let modal = dialog(ctx, a, id, "放弃修改？", |ui| {
        ui.colored_label(color(a.nav_ink), description);
        ui.add_space(6.);
        footer(ui, a, |ui| {
            let abandon = button(ui, a, "放弃修改", Button::Danger, None);
            let keep = button(ui, a, "继续编辑", Button::Secondary, None);
            if !keep.has_focus() && !abandon.has_focus() {
                keep.request_focus();
            }
            focus_ring(ui, a, &keep);
            focus_ring(ui, a, &abandon);
            if abandon.clicked() {
                choice = Some(DiscardChoice::Discard);
            }
            if keep.clicked() {
                choice = Some(DiscardChoice::KeepEditing);
            }
        });
    });
    if modal.should_close() {
        return Some(DiscardChoice::KeepEditing);
    }
    choice
}
