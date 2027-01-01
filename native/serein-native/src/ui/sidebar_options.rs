use super::{
    Appearance, SidebarLayout as Layout, SidebarStyle, SidebarTone as Tone, choice_key, color,
    focus_ring, title,
};
use eframe::egui::{self, Align2, Color32, FontId, Rect, Sense, Stroke, StrokeKind, Ui, vec2};

/// Let the host own persistence. Keep the scheme and sidebar independent.
pub fn sidebar_options(ui: &mut Ui, a: Appearance, style: &mut SidebarStyle) {
    layout_options(ui, a, style);
    tone_options(ui, a, style);
}

/// Use this with SidebarStyle::themed for a single theme picker.
pub fn layout_options(ui: &mut Ui, a: Appearance, style: &mut SidebarStyle) {
    let tone = style.tone;
    choices(
        ui,
        a,
        "窗口布局",
        &mut style.layout,
        &[
            (Layout::Floating, "悬浮侧栏"),
            (Layout::Flush, "沉浸侧栏"),
            (Layout::Groove, "流动凹槽"),
            (Layout::Inset, "嵌入式内容区"),
        ],
        96.,
        |ui, box_, layout, _| {
            let p = ui.painter();
            let sample = Rect::from_center_size(box_.center() - vec2(0., 10.), vec2(94., 56.));
            let paper = color(a.base);
            let neutral = color(a.rail).lerp_to_gamma(color(a.ink), 0.22);
            let mut rail = sample;
            rail.set_width(30.);
            p.rect_filled(sample, 7, paper);
            match layout {
                Layout::Inset => {
                    tone.paint(p, sample, 30., 7., neutral);
                    p.rect_filled(
                        Rect::from_min_max(sample.min + vec2(30., 7.), sample.max),
                        egui::CornerRadius {
                            nw: 5,
                            ne: 5,
                            sw: 5,
                            se: 7,
                        },
                        paper,
                    );
                }
                Layout::Floating => {
                    rail.min += vec2(4., 4.);
                    rail.max.y -= 4.;
                    tone.paint(p, rail, rail.width(), 5., neutral)
                }
                _ => {
                    let mut flat = rail;
                    flat.max.x += 7.;
                    tone.paint(
                        &p.with_clip_rect(rail.intersect(p.clip_rect())),
                        flat,
                        rail.width(),
                        7.,
                        neutral,
                    );
                }
            }
            let left = if layout == Layout::Floating { 8. } else { 6. };
            let marker = Rect::from_min_size(
                sample.min + vec2(left, 20.),
                vec2(if layout == Layout::Groove { 25. } else { 20. }, 8.),
            );
            p.rect_filled(marker, 3, paper);
            p.rect_stroke(
                sample,
                7,
                Stroke::new(1., color(a.stroke)),
                StrokeKind::Inside,
            );
        },
    );
}
fn tone_options(ui: &mut Ui, a: Appearance, style: &mut SidebarStyle) {
    ui.add_space(8.);
    choices(
        ui,
        a,
        "侧栏配色",
        &mut style.tone,
        &[
            (Tone::Theme, "跟随主题"),
            (Tone::Jade, "宝石"),
            (Tone::Orange, "橙光"),
            (Tone::Iris, "紫霭"),
            (Tone::Ocean, "星海"),
            (Tone::Midnight, "炭黑"),
        ],
        48.,
        |ui, box_, choice, selected| {
            let at = box_.center() - vec2(if choice == Tone::Theme { 33. } else { 20. }, 0.);
            let dot = Rect::from_center_size(at, vec2(22., 22.));
            choice.paint(ui.painter(), dot, 22., 11., color(a.accent));
            if selected {
                let ink = if choice == Tone::Theme {
                    color(a.base)
                } else {
                    Color32::WHITE
                };
                ui.painter().add(egui::Shape::line(
                    vec![at + vec2(-5., 0.), at + vec2(-1., 4.), at + vec2(5., -4.)],
                    Stroke::new(2., ink),
                ));
            }
        },
    );
}

fn choices<T: Copy + Eq>(
    ui: &mut Ui,
    a: Appearance,
    heading: &str,
    current: &mut T,
    items: &[(T, &str)],
    h: f32,
    draw: impl Fn(&Ui, Rect, T, bool),
) {
    title(ui, a, heading);
    let count = items.len();
    let spacing = if ui.available_width() < 620. { 6. } else { 12. };
    let columns = if count == 6 && ui.available_width() < 740. {
        3
    } else {
        count
    };
    let rows = count.div_ceil(columns);
    let w = (ui.available_width() - spacing * (columns - 1) as f32) / columns as f32;
    let (area, _) = ui.allocate_exact_size(
        vec2(ui.available_width(), (h + spacing) * rows as f32 - spacing),
        Sense::hover(),
    );
    let group = ui.scope_id().with(heading);
    let mut next = None;
    for (i, &(value, text)) in items.iter().enumerate() {
        let tile = Rect::from_min_size(
            area.min
                + vec2(
                    (w + spacing) * (i % columns) as f32,
                    (h + spacing) * (i / columns) as f32,
                ),
            vec2(w, h),
        );
        let selected = value == *current;
        let r = ui
            .interact(tile, group.with(i), Sense::click())
            .on_hover_cursor(egui::CursorIcon::PointingHand);
        r.widget_info(|| {
            egui::WidgetInfo::selected(
                egui::accesskit::Role::RadioButton,
                ui.is_enabled(),
                selected,
                text,
            )
        });
        if r.clicked() {
            next = Some(i);
        }
        if let Some(k) = choice_key(ui, r.id, i, count) {
            ui.memory_mut(|m| m.request_focus(group.with(k)));
            next = Some(k);
        }
        let p = ui.painter();
        let bg = if selected {
            a.wash
        } else if r.hovered() {
            a.hovered
        } else {
            a.rail
        };
        let ink = color(if selected { a.accent } else { a.ink });
        if ui.is_rect_visible(tile) {
            p.rect_filled(tile, a.control_radius as u8, color(bg));
            p.rect_stroke(
                tile,
                a.control_radius as u8,
                Stroke::new(1., color(if selected { a.accent } else { a.stroke })),
                StrokeKind::Inside,
            );
            draw(ui, tile, value, selected);
            let at = if h > 60. {
                tile.center_bottom() - vec2(0., 16.)
            } else {
                tile.center() + vec2(14., 0.)
            };
            p.text(
                at,
                Align2::CENTER_CENTER,
                text,
                FontId::proportional(if w < 115. { 13. } else { 14. }),
                ink,
            );
            focus_ring(ui, a, &r);
        }
    }
    if let Some(i) = next {
        *current = items[i].0;
        ui.ctx().request_repaint();
    }
}
