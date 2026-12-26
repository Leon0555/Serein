use super::{Appearance, Entry, Ui, egui, kit};
use egui::{Align, Layout, RichText};
use kit::{Icon, color};

fn field(ui: &mut Ui, a: Appearance, label: &str, value: impl FnOnce(&mut Ui)) {
    ui.horizontal(|ui| {
        ui.spacing_mut().interact_size.y = 30.;
        ui.colored_label(color(a.muted), label);
        ui.with_layout(Layout::right_to_left(Align::Center), value);
    });
}
impl Entry {
    pub(super) fn details(&self, ui: &mut Ui, a: Appearance) -> bool {
        ui.add_space(4.);
        let (state, tone) = self.status();
        ui.horizontal(|ui| {
            kit::title(ui, a, &self.name);
            ui.with_layout(Layout::right_to_left(Align::Center), |ui| {
                kit::status_dot(ui, a, state, tone)
            });
        });
        ui.label(
            RichText::new(format!("{}-{:03}.pdf", self.project, self.id)).color(color(a.muted)),
        );
        ui.add_space(4.);
        kit::card(a)
            .fill(color(a.panel))
            .shadow(egui::epaint::Shadow::NONE)
            .inner_margin(egui::Margin::symmetric(14, 10))
            .show(ui, |ui| {
                ui.spacing_mut().item_spacing.y = 7.;
                field(ui, a, "项目", |ui| {
                    ui.label(self.project);
                });
                kit::rule(ui, a);
                field(ui, a, "分类", |ui| {
                    kit::badge(ui, a, self.category, self.category_tone());
                });
                kit::rule(ui, a);
                field(ui, a, "更新日期", |ui| {
                    ui.label(&self.date_text);
                });
            });
        ui.add_space(4.);
        ui.horizontal(|ui| {
            ui.with_layout(Layout::right_to_left(Align::Center), |ui| {
                let (label, icon) = if self.archived {
                    ("取消归档", Icon::Undo)
                } else {
                    ("归档", Icon::Archive)
                };
                let action = kit::button(ui, a, label, kit::Button::Primary, Some(icon));
                kit::focus_ring(ui, a, &action);
                action.clicked()
            })
            .inner
        })
        .inner
    }
}
