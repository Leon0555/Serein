//! Small, anchored labels never cover the selected sample or imply a missing point.
use super::*;

pub(super) fn marker(
    p: &egui::Painter,
    at: Pos2,
    r: f32,
    square: bool,
    fill: Color32,
    border: Option<Stroke>,
) {
    let pen = border.unwrap_or(Stroke::NONE);
    if square {
        p.rect(
            Rect::from_center_size(at, vec2(2. * r, 2. * r)),
            (r * 0.5).ceil() as u8,
            fill,
            pen,
            egui::StrokeKind::Middle,
        );
    } else {
        p.circle(at, r, fill, pen);
    }
}

pub(super) fn stamp(p: &egui::Painter, a: Appearance, plot: Rect, x: f32, time: &str) {
    let layout = p.layout_no_wrap(time.to_owned(), FontId::proportional(12.), color(a.base));
    let pos = pos2(x, plot.bottom() + 21.);
    p.rect_filled(
        Rect::from_center_size(pos, vec2(layout.size().x + 18., 24.)),
        12,
        color(a.ink),
    );
    p.galley(pos - layout.size() / 2., layout, color(a.base));
}

pub(super) fn badge(
    p: &egui::Painter,
    a: Appearance,
    center: Pos2,
    left: bool,
    secondary: bool,
    value: Reading,
    precision: usize,
) {
    let tint = ink(a, secondary);
    let fg = color(if value.is_some() { a.ink } else { a.muted });
    let layout = p.layout_no_wrap(
        number(value, precision),
        FontId::proportional(if value.is_some() { 13. } else { 12. }),
        fg,
    );
    let width = layout.size().x + 31.;
    let x = center.x + if left { -width - 15. } else { 15. };
    let rect = Rect::from_min_size(pos2(x, center.y - 13.), vec2(width, 26.));
    let radius = (a.control_radius as u8).min(8);
    if !a.layers.is_empty() {
        p.add(kit::card(a).shadow.as_shape(rect, radius));
    }
    p.rect_filled(rect, radius, color(a.elevated));
    p.rect_stroke(
        rect,
        radius,
        Stroke::new(1., tint.gamma_multiply(0.42)),
        egui::StrokeKind::Inside,
    );
    let (fill, stroke) = if value.is_some() {
        (tint, None)
    } else {
        (Color32::TRANSPARENT, Some(Stroke::new(1.5, tint)))
    };
    marker(p, pos2(x + 12., center.y), 3.5, secondary, fill, stroke);
    p.galley(pos2(x + 22., center.y - layout.size().y / 2.), layout, fg);
}
