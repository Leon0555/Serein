//! The inspector has no palette of its own: all rows read the resolved appearance.
use crate::appearance::section;
use serein_native::{
    Appearance,
    egui::{self, Align2, FontId, Rect, Sense, Stroke, Ui, vec2},
    ui::{self as kit, color},
};

#[derive(Default)]
pub struct Inspector {
    copied: Option<(&'static str, u32, f64)>,
}
impl Inspector {
    pub fn show(&mut self, ui: &mut Ui, a: Appearance) {
        let now = ui.input(|i| i.time);
        let copied = self.copied.filter(|(_, _, until)| now < *until);
        section(ui, a, "常用颜色", |ui| {
            if let Some((name, _, _)) = copied {
                ui.label(
                    egui::RichText::new(format!("已复制{name}"))
                        .size(a.caption as f32)
                        .color(color(a.positive)),
                );
            }
        });
        let items = [
            ("主题色", a.accent),
            ("背景色", a.base),
            ("文字色", a.ink),
            ("次要文字", a.muted),
            ("成功", a.positive),
            ("警告", a.warning),
            ("错误", a.negative),
            ("输入边线", a.field),
        ];
        let cols = if ui.available_width() >= 724. { 4 } else { 2 };
        let gap = 12.;
        let w = (ui.available_width() - gap * (cols - 1) as f32) / cols as f32;
        for row in items.chunks(cols) {
            let (bounds, _) = ui.allocate_exact_size(
                vec2(ui.available_width(), a.row as f32 + 22.),
                Sense::hover(),
            );
            for (j, &(name, rgba)) in row.iter().enumerate() {
                let rect = Rect::from_min_size(
                    bounds.min + vec2((gap + w) * j as f32, 0.),
                    vec2(w, bounds.height()),
                );
                let label = format!("复制{name}");
                let r = ui
                    .interact(rect, ui.scope_id().with(name), Sense::click())
                    .on_hover_cursor(egui::CursorIcon::PointingHand);
                r.widget_info(|| {
                    egui::WidgetInfo::labeled(
                        egui::accesskit::Role::Button,
                        ui.is_enabled(),
                        &label,
                    )
                });
                let hex = format!("#{:06X}", rgba >> 8);
                let state = kit::motion::feedback(ui, a, r.id, &r);
                let face = rect.shrink(state.down);
                let p = ui.painter();
                let accent = color(a.stroke).lerp_to_gamma(color(a.accent), state.hot);
                p.rect(
                    face,
                    a.card_radius as u8,
                    color(a.panel),
                    Stroke::new(1., accent),
                    egui::StrokeKind::Inside,
                );
                let swatch =
                    Rect::from_center_size(face.left_center() + vec2(34., 0.), vec2(36., 36.));
                p.rect(
                    swatch,
                    a.control_radius as u8,
                    color(rgba),
                    Stroke::new(1., color(a.ink).gamma_multiply(0.14)),
                    egui::StrokeKind::Inside,
                );
                let left = face.left_center() + vec2(66., 0.);
                p.text(
                    left - vec2(0., 10.),
                    Align2::LEFT_CENTER,
                    name,
                    FontId::proportional(a.body as f32),
                    color(a.ink),
                );
                p.text(
                    left + vec2(0., 11.),
                    Align2::LEFT_CENTER,
                    &hex,
                    FontId::monospace(a.caption as f32),
                    color(a.muted),
                );
                kit::focus_ring(ui, a, &r);
                if r.clicked() {
                    ui.ctx().copy_text(hex);
                    self.copied = Some((name, rgba, now + 1.5));
                    ui.ctx()
                        .request_repaint_after(std::time::Duration::from_millis(1520));
                }
                r.on_hover_text(label);
            }
        }
        ui.add_space(14.);
        section(ui, a, "文字样式", |_| {});
        let family = egui::TextStyle::Heading.resolve(ui.style()).family;
        let samples = [
            (
                "页面标题",
                "生来精致。",
                FontId::new(a.title as f32, family.clone()),
            ),
            (
                "分区标题",
                "悦目，亦顺手。",
                FontId::new(a.heading as f32, family),
            ),
            (
                "正文",
                "Beautiful by default.",
                FontId::proportional(a.body as f32),
            ),
            (
                "辅助文字",
                "Looks good. Feels right.",
                FontId::proportional(a.caption as f32),
            ),
            (
                "等宽",
                "Serein  0123456789  Aa",
                FontId::monospace(a.body as f32),
            ),
        ];
        kit::settings_card(ui, a, |ui| {
            for (i, (role, sample, font)) in samples.into_iter().enumerate() {
                let (r, _) = ui.allocate_exact_size(
                    vec2(ui.available_width(), a.row as f32 + 5.),
                    Sense::hover(),
                );
                let p = ui.painter();
                let note = FontId::proportional(a.caption as f32);
                p.text(
                    r.left_center(),
                    Align2::LEFT_CENTER,
                    role,
                    note.clone(),
                    color(a.muted),
                );
                p.text(
                    r.right_center(),
                    Align2::RIGHT_CENTER,
                    format!("{} px", font.size),
                    note,
                    color(a.muted),
                );
                p.text(
                    r.left_center() + vec2((r.width() * 0.26).min(190.), 0.),
                    Align2::LEFT_CENTER,
                    sample,
                    font,
                    color(if i == 3 { a.muted } else { a.ink }),
                );
                if i < 4 {
                    p.hline(r.x_range(), r.bottom(), (1., color(a.separator)));
                }
            }
        });
    }
}
