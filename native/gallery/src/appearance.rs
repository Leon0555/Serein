use serein_native::{
    Appearance, Density, Mode, Motion, Preferences, Preset,
    egui::{self, Align, Align2, FontId, Layout, Rect, Sense, Stroke, Ui, vec2},
    ui::{self as kit, Icon, Segment, color},
};

pub fn section(ui: &mut Ui, a: Appearance, title: &str, tools: impl FnOnce(&mut Ui)) {
    let (rect, _) = ui.allocate_exact_size(
        vec2(ui.available_width(), a.button.max(34) as f32),
        Sense::hover(),
    );
    let mut left = ui.new_child(
        egui::UiBuilder::new()
            .max_rect(rect)
            .layout(Layout::left_to_right(Align::Center)),
    );
    kit::title(&mut left, a, title);
    let mut right = ui.new_child(
        egui::UiBuilder::new()
            .max_rect(rect)
            .layout(Layout::right_to_left(Align::Center)),
    );
    tools(&mut right);
}

pub fn themes(
    ui: &mut Ui,
    a: Appearance,
    prefs: &mut Preferences,
    landscape: &egui::TextureHandle,
    extra: &egui::TextureHandle,
    orange_glow: &mut Option<egui::TextureHandle>,
) {
    let family = ui.scope_id().with("family");
    let mut deep = ui
        .data(|d| d.get_temp::<(Preset, bool)>(family))
        .filter(|(id, _)| *id == prefs.theme)
        .map_or((prefs.theme as usize) >= 6, |(_, v)| v);
    ui.allocate_ui_with_layout(
        vec2(ui.available_width(), a.button as f32),
        Layout::left_to_right(Align::Center),
        |ui| {
            kit::title(ui, a, "主题");
            kit::segments(
                ui,
                a,
                "theme-family",
                &mut deep,
                &[Segment::new(false, "经典"), Segment::new(true, "深邃")],
            );
            ui.with_layout(Layout::right_to_left(Align::Center), |ui| {
                kit::segments(
                    ui,
                    a,
                    "mode",
                    &mut prefs.mode,
                    &[
                        Segment::new(Mode::System, "跟随系统").icon(Icon::Monitor),
                        Segment::new(Mode::Light, "浅色").icon(Icon::Sun),
                        Segment::new(Mode::Dark, "深色").icon(Icon::Moon),
                    ],
                );
            });
        },
    );
    ui.data_mut(|d| {
        d.insert_temp(family, (prefs.theme, deep));
    });
    let offset = if deep { 6 } else { 0 };
    let count = if deep { 4 } else { 6 };
    ui.add_space(7.);
    let width = ui.available_width();
    let gap = (width * 0.019).clamp(10., 18.);
    let w = (width - (count - 1) as f32 * gap - 6.) / count as f32;
    let h = (width * 0.115).clamp(66., 138.);
    let (strip, _) = ui.allocate_exact_size(vec2(width, h + 40.), Sense::hover());
    let group = ui.scope_id().with(("themes", deep));
    let mut choice = None;
    for (i, theme) in Preset::ALL.into_iter().skip(offset).take(count).enumerate() {
        let tile = Rect::from_min_size(strip.min + vec2(3. + i as f32 * (w + gap), 4.), vec2(w, h));
        let hit = Rect::from_min_max(tile.min, tile.max + vec2(0., 32.));
        let id = group.with(i);
        let active = theme == prefs.theme;
        let r = ui
            .interact(hit, id, Sense::click())
            .on_hover_cursor(egui::CursorIcon::PointingHand);
        r.widget_info(|| {
            egui::WidgetInfo::selected(
                egui::accesskit::Role::RadioButton,
                ui.is_enabled(),
                active,
                theme.label(),
            )
        });
        if r.clicked() {
            choice = Some(i);
        }
        if let Some(next) = kit::choice_key(ui, id, i, count) {
            choice = Some(next);
        }
        let f = kit::motion::feedback(ui, a, id, &r);
        let index = i + offset;
        let inner = tile.shrink(f.down);
        let zoom = (1. + f.hot * 0.035).max(1.);
        let (landscape, focus, height, anchor) = if theme == Preset::Vermilion {
            // Same cover crop as Atelier. Keep the swifts and low horizon in frame.
            let dawn = orange_glow.get_or_insert_with(|| {
                super::texture(
                    ui.ctx(),
                    "orange-glow",
                    include_bytes!("../../../apps/atelier/assets/orange-glow.png"),
                )
            });
            (&*dawn, 0.24, 1.0_f32, None)
        } else {
            let focus = [0.44, 0.35, 0.21, 0.36, 0.58]
                .get(index)
                .copied()
                .unwrap_or(0.5);
            let sheet = if index < 5 { landscape } else { extra };
            (
                sheet,
                focus,
                1.0_f32 / 5.10,
                Some(((index % 5) as f32 + 0.5) / 5.),
            )
        };
        let texture = landscape.resolution_vec2();
        let ratio = w / h * texture.y / texture.x;
        let dy = height.min(1. / ratio) / zoom;
        let dx = dy * ratio;
        let top = anchor.map_or(1. - dy, |center| center - dy / 2.);
        let uv = Rect::from_min_size(egui::pos2((1. - dx) * focus, top), vec2(dx, dy));
        let radius = a.card_radius as u8;
        egui::Image::from_texture(landscape)
            .uv(uv)
            .corner_radius(radius)
            .paint_at(ui, inner);
        let p = ui.painter();
        let accent = color(a.accent);
        if active {
            p.rect_stroke(
                inner.expand(3.),
                radius.saturating_add(3),
                Stroke::new(2., accent),
                egui::StrokeKind::Middle,
            );
            let center = inner.right_top() + vec2(-18., 18.);
            p.circle_filled(center, 10.5, color(a.base));
            p.add(egui::Shape::line(
                vec![
                    center + vec2(-4., 0.),
                    center + vec2(-1., 3.),
                    center + vec2(4., -3.),
                ],
                (1.75, accent),
            ));
        }
        let family = if active {
            egui::TextStyle::Heading.resolve(ui.style()).family
        } else {
            egui::FontFamily::Proportional
        };
        p.text(
            tile.center_bottom() + vec2(0., 20.),
            Align2::CENTER_CENTER,
            theme.label(),
            FontId::new(a.body as f32, family),
            if active { accent } else { color(a.nav_ink) },
        );
        if kit::focus_visible(&r) {
            p.line_segment(
                [
                    tile.center_bottom() + vec2(-14., 33.),
                    tile.center_bottom() + vec2(14., 33.),
                ],
                (2., accent),
            );
        }
    }
    if let Some(next) = choice {
        prefs.theme = Preset::ALL[offset + next];
        ui.memory_mut(|m| m.request_focus(group.with(next)));
        ui.ctx().request_repaint();
    }
}

pub fn tuning(ui: &mut Ui, a: Appearance, prefs: &mut Preferences) {
    section(ui, a, "界面调节", |_| {});
    ui.add_space(5.);
    kit::settings_card(ui, a, |ui| {
        kit::segment_row(
            ui,
            a,
            "density",
            (Icon::Sliders, "界面密度"),
            false,
            &mut prefs.density,
            &[
                Segment::new(Density::Compact, "紧凑"),
                Segment::new(Density::Standard, "标准"),
                Segment::new(Density::Relaxed, "舒适"),
            ],
        );
        kit::setting_row(ui, a, Icon::Radius, "卡片圆角", false, |ui| {
            kit::range(ui, a, "卡片圆角", &mut prefs.card, 8..=24, "px");
        });
        kit::setting_row(ui, a, Icon::Box, "控件圆角", false, |ui| {
            kit::range(ui, a, "控件圆角", &mut prefs.control, 4..=16, "px");
        });
        kit::segment_row(
            ui,
            a,
            "motion",
            (Icon::Bolt, "动效"),
            false,
            &mut prefs.motion,
            &[
                Segment::new(Motion::Lively, "灵动"),
                Segment::new(Motion::Soft, "轻盈"),
                Segment::new(Motion::Off, "关闭"),
            ],
        );
        kit::setting_row(ui, a, Icon::Layers, "卡片阴影", true, |ui| {
            kit::switch(ui, a, "卡片阴影", &mut prefs.shadows);
        });
    });
}

#[derive(Default)]
pub struct Preview {
    rgb: bool,
    copied: Option<(u32, bool, f64)>,
}

impl Preview {
    fn show(&mut self, ui: &mut Ui, a: Appearance, theme: Preset) {
        section(ui, a, "实时预览", |_| {});
        ui.add_space(5.);
        self.tile(ui, a, theme);
    }
    pub(super) fn tile(&mut self, ui: &mut Ui, a: Appearance, theme: Preset) {
        let h = 5. * (a.row as f32 + 12.) + 10.;
        let (rect, _) = ui.allocate_exact_size(vec2(ui.available_width(), h), Sense::hover());
        let p = ui.painter();
        p.rect(
            rect,
            a.card_radius as u8,
            color(a.panel),
            Stroke::new(1., color(a.stroke)),
            egui::StrokeKind::Inside,
        );
        let dots = color(a.muted).gamma_multiply(0.18);
        for x in 0..((rect.width() - 12.) / 16.) as i32 {
            for y in 0..((rect.height() - 12.) / 16.) as i32 {
                p.circle_filled(
                    rect.min + vec2(15. + 16. * x as f32, 15. + 16. * y as f32),
                    0.92,
                    dots,
                );
            }
        }
        let row_h = (a.row as f32 - 8.).clamp(35., 45.);
        let card_size = vec2(
            (rect.width() - 44.).min(360.),
            2. * a.padding as f32 + 3. * row_h + a.button as f32 + 70.,
        );
        let panel = Rect::from_center_size(rect.center(), card_size);
        let mut child = ui.new_child(
            egui::UiBuilder::new()
                .max_rect(panel)
                .layout(Layout::top_down(Align::Min)),
        );
        kit::panel(&mut child, a, card_size, |ui| {
            ui.spacing_mut().item_spacing.y = 0.;
            let (head, _) = ui.allocate_exact_size(vec2(ui.available_width(), 30.), Sense::hover());
            let family = egui::TextStyle::Heading.resolve(ui.style()).family;
            let p = ui.painter();
            p.text(
                head.left_center(),
                Align2::LEFT_CENTER,
                theme.label(),
                FontId::new(a.heading as f32, family),
                color(a.ink),
            );
            let tag = Rect::from_center_size(head.right_center() - vec2(24., 0.), vec2(48., 23.));
            p.rect_filled(tag, a.control_radius.min(7) as u8, color(a.wash));
            p.text(
                tag.center(),
                Align2::CENTER_CENTER,
                if a.dark { "深色" } else { "浅色" },
                FontId::proportional(a.caption as f32),
                color(a.accent),
            );
            ui.add_space(11.);
            let mut codes = Vec::new();
            for (label, rgba) in [("主题色", a.accent), ("背景色", a.base), ("文字色", a.ink)]
            {
                let [r, g, b, _] = rgba.to_be_bytes();
                let code = if self.rgb {
                    format!("rgb({r}, {g}, {b})")
                } else {
                    format!("#{r:02X}{g:02X}{b:02X}")
                };
                let (row, _) =
                    ui.allocate_exact_size(vec2(ui.available_width(), row_h), Sense::hover());
                let p = ui.painter();
                let swatch =
                    Rect::from_center_size(row.left_center() + vec2(11., 0.), vec2(22., 22.));
                p.rect(
                    swatch,
                    (a.control_radius / 2) as u8,
                    color(rgba),
                    Stroke::new(1., color(a.ink).gamma_multiply(0.15)),
                    egui::StrokeKind::Inside,
                );
                p.text(
                    row.left_center() + vec2(32., 0.),
                    Align2::LEFT_CENTER,
                    label,
                    FontId::proportional(a.body as f32),
                    color(a.ink),
                );
                p.text(
                    row.right_center(),
                    Align2::RIGHT_CENTER,
                    &code,
                    FontId::monospace(a.caption as f32),
                    color(a.muted),
                );
                codes.push(format!("{label}  {code}"));
            }
            ui.add_space(11.);
            kit::rule(ui, a);
            ui.add_space(14.);
            let now = ui.input(|i| i.time);
            ui.horizontal(|ui| {
                let before = self.rgb;
                kit::segments(
                    ui,
                    a,
                    "format",
                    &mut self.rgb,
                    &[Segment::new(false, "HEX"), Segment::new(true, "RGB")],
                );
                ui.with_layout(Layout::right_to_left(Align::Center), |ui| {
                    let copied = self.copied.is_some_and(|(accent, rgb, until)| {
                        accent == a.accent && rgb == self.rgb && now < until
                    });
                    let button = kit::button(
                        ui,
                        a,
                        if copied {
                            "复制成功"
                        } else {
                            "复制配色"
                        },
                        kit::Button::Primary,
                        Some(if copied { Icon::Check } else { Icon::Copy }),
                    );
                    kit::focus_ring(ui, a, &button);
                    if button.clicked() && before == self.rgb {
                        ui.ctx().copy_text(codes.join("\n"));
                        self.copied = Some((a.accent, self.rgb, now + 1.35));
                        ui.ctx()
                            .request_repaint_after(std::time::Duration::from_millis(1360));
                    }
                });
            });
        });
    }
}

pub fn editor(ui: &mut Ui, a: Appearance, prefs: &mut Preferences, demo: &mut Preview) {
    let content = ui.available_width();
    if content < 790. {
        tuning(ui, a, prefs);
        ui.add_space(15.);
        demo.show(ui, a, prefs.theme);
    } else {
        let gap = 22.;
        let available = content - gap;
        let left = (available * 0.485).floor();
        let top = ui.next_widget_position();
        let height = 5. * (a.row as f32 + 12.) + 10. + a.button.max(34) as f32 + 21.;
        let layout = Layout::top_down(Align::Min);
        let rect = Rect::from_min_size(top, vec2(left, height));
        let mut l = ui.new_child(egui::UiBuilder::new().max_rect(rect).layout(layout));
        tuning(&mut l, a, prefs);
        let mut r = ui.new_child(
            egui::UiBuilder::new()
                .max_rect(Rect::from_min_size(
                    top + vec2(left + gap, 0.),
                    vec2(available - left, height),
                ))
                .layout(layout),
        );
        demo.show(&mut r, a, prefs.theme);
        ui.advance_cursor_after_rect(l.min_rect().union(r.min_rect()));
    }
}
