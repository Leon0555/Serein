//! Path navigation independent of any file system. Last item is the current location.
use super::{
    Appearance, Icon, MenuItem, MenuTrigger, action_menu, color, focus_ring, icon_button, motion,
    symbols, tooltip,
};
use eframe::egui::{self, FontId, Sense, Ui, WidgetInfo, accesskit::Role, vec2};

pub fn breadcrumbs<K: Copy>(ui: &mut Ui, a: Appearance, path: &[(K, &str)]) -> Option<K> {
    let (&(_, last), parents) = path.split_last()?;
    let width = ui.available_width();
    let height = a.button as f32;
    let font = FontId::proportional(a.body as f32);
    let measure = |text: &str| {
        ui.painter()
            .layout_no_wrap(text.to_owned(), font.clone(), color(a.ink))
            .size()
            .x
    };
    let compact = path.len() > 4
        || width < 520.
        || path.iter().map(|(_, s)| measure(s) + 30.).sum::<f32>() > width;
    let count = if !compact {
        parents.len()
    } else if parents.is_empty()
        || width < 240.
        || measure(parents[0].1) > width * 0.38
        || measure(parents[0].1) + measure(last) + 94. > width
    {
        0
    } else {
        1
    };
    let mut chosen = None;
    ui.horizontal(|ui| {
        ui.spacing_mut().item_spacing.x = 4.;
        let separator = |ui: &mut Ui| {
            let (rect, _) = ui.allocate_exact_size(vec2(12., height), Sense::hover());
            symbols::action(ui.painter(), rect.center(), Icon::Chevron, color(a.muted));
        };
        for &(id, title) in &parents[..count] {
            let text =
                ui.painter()
                    .layout_no_wrap(title.to_owned(), font.clone(), color(a.nav_ink));
            let (rect, r) =
                ui.allocate_exact_size(vec2(text.size().x + 10., height), Sense::click());
            r.widget_info(|| WidgetInfo::labeled(Role::Button, ui.is_enabled(), title));
            let state = motion::feedback(ui, a, r.id, &r);
            ui.painter().rect_filled(
                rect.shrink(state.down),
                a.control_radius as u8,
                color(a.hovered).gamma_multiply(state.hot),
            );
            ui.painter()
                .galley(rect.center() - text.size() * 0.5, text, color(a.nav_ink));
            focus_ring(ui, a, &r);
            if r.on_hover_cursor(egui::CursorIcon::PointingHand).clicked() {
                chosen = Some(id);
            }
            separator(ui);
        }
        if count < parents.len() {
            let menu = parents[count..]
                .iter()
                .map(|&(action, label)| MenuItem {
                    label,
                    action,
                    enabled: true,
                    icon: Icon::Folder,
                })
                .collect::<Vec<_>>();
            let more = icon_button(ui, a, "显示上级目录", Icon::More);
            if let Some(id) = action_menu(ui, a, &more, MenuTrigger::Click, &menu) {
                chosen = Some(id);
            }
            separator(ui);
        }
        let text = ui.add(
            egui::Label::new(egui::RichText::new(last).strong().size(a.body as f32)).truncate(),
        );
        tooltip(&text, |ui| {
            ui.label(last);
        });
    });
    chosen
}
