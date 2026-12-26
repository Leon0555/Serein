use super::{Appearance, choice_key, color, focus_ring, motion};
use eframe::egui::{self, Align2, FontId, Rect, Sense, Ui, WidgetInfo, accesskit, vec2};

/// A tab changes content, not a setting. Navigation never changes the
/// current item until all responses from this pass have been read.
pub fn tabs<T: Copy + Eq>(
    ui: &mut Ui,
    a: Appearance,
    key: impl egui::AsIdSalt,
    active: &mut T,
    items: &[(T, &str)],
) {
    let group = ui.scope_id().with(key);
    let mut next = None;
    let (bar, resp) = ui.allocate_exact_size(
        vec2(ui.available_width(), a.button as f32 + 8.),
        Sense::hover(),
    );
    ui.ctx()
        .accesskit_node_builder(resp.id, |n| n.set_role(accesskit::Role::TabList));
    ui.painter()
        .hline(bar.x_range(), bar.bottom(), (1., color(a.separator)));
    let mut x = bar.left();
    for (i, (value, name)) in items.iter().enumerate() {
        let selected = value == active;
        let font = FontId::proportional(a.body as f32);
        let natural = ui
            .painter()
            .layout_no_wrap((*name).to_owned(), font.clone(), color(a.ink))
            .size()
            .x;
        let width = (natural + 20.).min((bar.width() / items.len() as f32 - 8.).max(1.));
        let id = group.with(i);
        let rect = Rect::from_min_size(egui::pos2(x, bar.top()), vec2(width, bar.height() - 4.));
        let r = ui
            .interact(rect, id, Sense::click())
            .on_hover_cursor(egui::CursorIcon::PointingHand);
        r.widget_info(|| {
            WidgetInfo::selected(accesskit::Role::Tab, ui.is_enabled(), selected, *name)
        });
        ui.ctx()
            .accesskit_node_builder(id, |n| n.set_selected(selected));
        if r.clicked() {
            next = Some(i);
        }
        if let Some(j) = choice_key(ui, id, i, items.len()) {
            next = Some(j);
        }
        let hot = motion::feedback(ui, a, id, &r).hot;
        let ink = if selected {
            color(a.accent)
        } else {
            color(a.muted).lerp_to_gamma(color(a.ink), hot)
        };
        let p = ui.painter().with_clip_rect(ui.clip_rect().intersect(rect));
        p.text(rect.center(), Align2::CENTER_CENTER, *name, font, ink);
        if selected {
            ui.painter().rect_filled(
                Rect::from_center_size(
                    egui::pos2(rect.center().x, bar.bottom() - 0.5),
                    vec2(natural.min(width), 2.5),
                ),
                2,
                ink,
            );
        }
        focus_ring(ui, a, &r);
        x += width + 8.;
    }
    if let Some(i) = next {
        *active = items[i].0;
        ui.memory_mut(|m| m.request_focus(group.with(i)));
        ui.ctx().request_repaint();
    }
}
