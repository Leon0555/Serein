//! A keyed, modal side sheet. It never moves the workspace behind it.
use super::{Appearance, Icon, card, color, icon_button, rule, title};
use eframe::egui::{self, Align, Align2, Id, Layout, Modal, Ui, accesskit::Role, vec2};

pub struct Drawer<K> {
    open: Option<(K, Id)>,
    initial: bool,
    return_to: Option<Id>,
}
impl<K> Default for Drawer<K> {
    fn default() -> Self {
        Self {
            open: None,
            initial: false,
            return_to: None,
        }
    }
}
impl<K: Copy> Drawer<K> {
    pub fn open(&mut self, key: K, origin: Id) {
        self.open = Some((key, origin));
        self.return_to = None;
        self.initial = true;
    }
    /// Disable only the underlying workspace while this is true.
    pub fn is_open(&self) -> bool {
        self.open.is_some()
    }
    pub fn key(&self) -> Option<K> {
        self.open.map(|(key, _)| key)
    }
    pub fn close(&mut self, ctx: &egui::Context) {
        if let Some((_, origin)) = self.open.take() {
            self.return_to = Some(origin);
            ctx.request_repaint();
        }
    }
    /// Call after drawing the workspace, even for the first closed frame so
    /// the initiating control is enabled and can regain keyboard focus.
    pub fn show<R>(
        &mut self,
        ctx: &egui::Context,
        a: Appearance,
        id: Id,
        label: &str,
        width: f32,
        body: impl FnOnce(&mut Ui, K) -> R,
    ) -> Option<R> {
        if let Some(origin) = self.return_to.take() {
            ctx.memory_mut(|m| m.request_focus(origin));
        }
        let (key, _) = self.open?;
        let available = ctx.content_rect().size() - vec2(24., 24.);
        let frame = card(a);
        let size = (vec2(width.min(available.x), available.y) - frame.total_margin().sum())
            .max(vec2(1., 1.));
        let area = Modal::default_area(id)
            .anchor(Align2::RIGHT_CENTER, vec2(-12., 0.))
            .movable(false);
        let modal = super::motion::modal(
            ctx,
            a,
            Modal::new(id).area(area),
            frame,
            super::motion::Overlay::Drawer,
            |ui| {
                ui.set_width(size.x);
                ui.set_height(size.y);
                ui.style_mut().visuals.override_text_color = Some(color(a.ink));
                ui.spacing_mut().item_spacing = vec2(10., 12.);
                let close = ui
                    .horizontal(|ui| {
                        title(ui, a, label);
                        ui.with_layout(Layout::right_to_left(Align::Center), |ui| {
                            icon_button(ui, a, "关闭详情", Icon::Close)
                        })
                        .inner
                    })
                    .inner;
                let opening = self.initial;
                if opening && ui.is_enabled() {
                    close.request_focus();
                    self.initial = false;
                }
                rule(ui, a);
                let mut scroll = egui::ScrollArea::vertical()
                    .id_salt(id.with("details"))
                    .auto_shrink([false, false]);
                if opening {
                    scroll = scroll.vertical_scroll_offset(0.);
                }
                let result = scroll.show(ui, |ui| body(ui, key)).inner;
                (result, close.clicked())
            },
        );
        ctx.accesskit_node_builder(modal.response.id, |n| {
            n.set_role(Role::Dialog);
            n.set_label(label);
            n.set_modal();
        });
        if modal.inner.1 || modal.should_close() {
            self.close(ctx);
        }
        Some(modal.inner.0)
    }
}
