use super::{Appearance, color, focus_visible};
use eframe::egui::{
    self, Align, Key, Layout, Modifiers, Rect, Sense, Ui, WidgetInfo, accesskit, vec2,
};

/// Two top-down, clipped regions. In a narrow window the detail moves below
/// the list. Shrinking the window never rewrites the preferred width.
pub struct Split {
    pub list: Ui,
    pub detail: Ui,
    pub stacked: bool,
}
impl Split {
    pub fn new(
        ui: &mut Ui,
        a: Appearance,
        key: impl egui::AsIdSalt,
        width: &mut u16,
        height: f32,
    ) -> Self {
        let id = ui.scope_id().with(key);
        let stacked = ui.available_width() < 620.;
        let gap = 20.;
        let list_height = if stacked { 184. } else { height };
        let total = if stacked {
            height + gap + list_height
        } else {
            height
        };
        let (_, bounds) = ui.allocate_space(vec2(ui.available_width(), total));
        let mut list = bounds;
        let mut detail = bounds;
        if stacked {
            list.max.y = list.min.y + list_height;
            detail.min.y = list.bottom() + gap;
        } else {
            let max = (bounds.width() - gap - 352.).clamp(220., 440.);
            let left = f32::from(*width).clamp(220., max);
            list.max.x = bounds.min.x + left;
            detail.min.x = list.right() + gap;
            let strip = Rect::from_min_max(list.right_top(), detail.left_bottom());
            let divider = ui
                .interact(strip, id, Sense::click_and_drag())
                .on_hover_cursor(egui::CursorIcon::ResizeHorizontal);
            divider.widget_info(|| {
                WidgetInfo::labeled(accesskit::Role::Splitter, ui.is_enabled(), "调整列表宽度")
            });
            ui.ctx().accesskit_node_builder(id, |n| {
                n.set_numeric_value(left as f64);
                n.set_min_numeric_value(220.);
                n.set_max_numeric_value(max as f64);
            });
            let mut new = None;
            if divider.dragged()
                && let Some(p) = divider.interact_pointer_pos()
            {
                new = Some(p.x - bounds.left() - gap / 2.);
            }
            if divider.double_clicked() {
                new = Some(284.);
            }
            if divider.has_focus() {
                ui.memory_mut(|m| {
                    m.set_focus_lock_filter(
                        id,
                        egui::EventFilter {
                            horizontal_arrows: true,
                            ..Default::default()
                        },
                    )
                });
                ui.input_mut(|i| {
                    if i.consume_key(Modifiers::NONE, Key::ArrowLeft) {
                        new = Some(left - 12.);
                    }
                    if i.consume_key(Modifiers::NONE, Key::ArrowRight) {
                        new = Some(left + 12.);
                    }
                });
            }
            if let Some(x) = new {
                *width = x.clamp(220., max).round() as u16;
                ui.ctx().request_repaint();
            }
            let ink = if divider.dragged() || divider.hovered() || focus_visible(&divider) {
                a.accent
            } else {
                a.stroke
            };
            ui.painter().rect_filled(
                Rect::from_center_size(strip.center(), vec2(3., 36.)),
                2,
                color(ink),
            );
        }
        let mut child = |rect: Rect, salt: &str| {
            let mut region = ui.new_child(
                egui::UiBuilder::new()
                    .id_salt(id.with(salt))
                    .max_rect(rect)
                    .layout(Layout::top_down(Align::Min)),
            );
            region.shrink_clip_rect(rect.expand(4.));
            region
        };
        Self {
            list: child(list, "list"),
            detail: child(detail, "details"),
            stacked,
        }
    }
}
