//! Small line symbols shared by the list, its empty state, and desktop commands.
use super::{Appearance, Control, color};
use eframe::egui::{self, Color32, Painter, Pos2, Rect, Shape, Stroke, StrokeKind, Vec2, vec2};

/// The title bar and the appearance panel use the same artwork. Sample it once per palette.
pub(super) fn sunrise(a: Appearance) -> egui::IconData {
    const SIZE: u32 = 64;
    let mut rgba = Vec::with_capacity((SIZE * SIZE * 4) as usize);
    for y in 0..SIZE {
        for x in 0..SIZE {
            let mut inside = 0u16;
            let mut ink = 0u16;
            for dy in [0.25, 0.75] {
                for dx in [0.25, 0.75] {
                    let pt = vec2(x as f32 + dx, y as f32 + dy) * (26.0 / SIZE as f32)
                        - Vec2::splat(13.0);
                    let q = vec2(pt.x.abs(), pt.y.abs());
                    if (q - Vec2::splat(5.0)).max(Vec2::ZERO).length_sq() > 64.0 {
                        continue;
                    }
                    inside += 1;
                    let sun = (pt - vec2(0.0, 0.7)).length_sq() < 5.3 * 5.3 && pt.y < 0.4;
                    let ray = (vec2(q.x, pt.y) - vec2(6.7, -4.2)).length_sq() < 1.0
                        || (pt - vec2(0.0, -7.6)).length_sq() < 1.0;
                    let water = (q.x < 8.0 && (pt.y - 2.7).abs() < 0.85)
                        || (q.x < 4.8 && (pt.y - 5.9).abs() < 0.85);
                    ink += u16::from(sun || ray || water);
                }
            }
            let mut pixel = color(a.accent)
                .lerp_to_gamma(color(a.on_accent), ink as f32 * 0.25)
                .to_array();
            pixel[3] = (inside * 255 / 4) as u8;
            rgba.extend_from_slice(&pixel);
        }
    }
    egui::IconData {
        rgba,
        width: SIZE,
        height: SIZE,
    }
}

pub(super) fn checklist(p: &Painter, c: Pos2, ink: Color32) {
    for y in [-4.0, 4.0] {
        let row = c + vec2(0.0, y);
        p.add(Shape::line(
            vec![
                row + vec2(-8.0, 0.0),
                row + vec2(-6.0, 2.0),
                row + vec2(-2.5, -2.0),
            ],
            (1.6, ink),
        ));
        p.line_segment([row + vec2(1.0, 0.0), row + vec2(8.0, 0.0)], (1.6, ink));
    }
}

pub(super) fn action(p: &Painter, c: Pos2, id: &Control, ink: Color32) {
    let pen = Stroke::new(1.5, ink);
    let line = |a, b| {
        p.line_segment([c + a, c + b], pen);
    };
    match id {
        Control::Add => {
            line(vec2(-5.5, 0.0), vec2(5.5, 0.0));
            line(vec2(0.0, -5.5), vec2(0.0, 5.5));
        }
        Control::Settings => {
            for (x, y) in [(2.0, -4.0), (-2.0, 4.0)] {
                line(vec2(-7.0, y), vec2(x - 2.0, y));
                line(vec2(x + 2.0, y), vec2(7.0, y));
                p.circle_stroke(c + vec2(x, y), 1.9, pen);
            }
        }
        Control::Back => {
            line(vec2(-6.0, 0.0), vec2(6.0, 0.0));
            p.add(Shape::line(
                vec![
                    c + vec2(-1.0, -5.0),
                    c + vec2(-6.0, 0.0),
                    c + vec2(-1.0, 5.0),
                ],
                pen,
            ));
        }
        Control::Undo => {
            p.add(Shape::line(
                vec![
                    c + vec2(-2.0, -6.5),
                    c + vec2(-6.0, -2.5),
                    c + vec2(-2.0, 1.5),
                ],
                pen,
            ));
            line(vec2(-6.0, -2.5), vec2(2.0, -2.5));
            let curve = (0..=12)
                .map(|i| {
                    let angle = std::f32::consts::PI * (i as f32 / 12.0 - 0.5);
                    c + vec2(2.0, 1.5) + Vec2::angled(angle) * 4.0
                })
                .collect();
            p.add(Shape::line(curve, pen));
            line(vec2(2.0, 5.5), vec2(-3.0, 5.5));
        }
        Control::Edit(_) => {
            p.add(Shape::closed_line(
                vec![
                    c + vec2(-6.0, 6.0),
                    c + vec2(-5.3, 2.5),
                    c + vec2(3.7, -6.5),
                    c + vec2(6.5, -3.7),
                    c + vec2(-2.5, 5.3),
                ],
                pen,
            ));
            line(vec2(1.6, -4.4), vec2(4.4, -1.6));
        }
        Control::Delete(_) => {
            p.rect_stroke(
                Rect::from_center_size(c + vec2(0.0, 1.0), vec2(9.5, 11.0)),
                2,
                pen,
                StrokeKind::Middle,
            );
            line(vec2(-6.5, -4.5), vec2(6.5, -4.5));
            line(vec2(-2.0, -6.7), vec2(2.0, -6.7));
            for x in [-1.5, 1.5] {
                line(vec2(x, -1.5), vec2(x, 3.7));
            }
        }
        _ => {}
    }
}

pub(super) fn progress(p: &Painter, center: Pos2, a: Appearance, fraction: f32) {
    use std::f32::consts::{FRAC_PI_2, TAU};
    p.circle_stroke(
        center,
        7.5,
        (2.5, color(a.stroke).lerp_to_gamma(color(a.muted), 0.34)),
    );
    if fraction > 0.0 {
        let count = (fraction * 40.0).ceil() as usize;
        let points = (0..=count)
            .map(|i| {
                center + Vec2::angled(fraction * TAU * i as f32 / count as f32 - FRAC_PI_2) * 7.5
            })
            .collect();
        p.add(Shape::line(points, (2.5, color(a.accent))));
    }
}
