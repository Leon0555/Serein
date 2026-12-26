use super::Icon;
use eframe::egui::{Color32, Painter, Pos2, Rect, Shape, Stroke, StrokeKind, Vec2, vec2};

pub(super) fn action(p: &Painter, c: Pos2, icon: Icon, ink: Color32) {
    let pen = Stroke::new(1.5, ink);
    let line = |a, b| {
        p.line_segment([c + a, c + b], pen);
    };
    match icon {
        Icon::Plus => {
            line(vec2(-5.5, 0.0), vec2(5.5, 0.0));
            line(vec2(0.0, -5.5), vec2(0.0, 5.5));
        }
        Icon::Sliders => {
            for (x, y) in [(2.0, -4.0), (-2.0, 4.0)] {
                line(vec2(-7.0, y), vec2(x - 2.0, y));
                line(vec2(x + 2.0, y), vec2(7.0, y));
                p.circle_stroke(c + vec2(x, y), 1.9, pen);
            }
        }
        Icon::Back => {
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
        Icon::Undo => {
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
        Icon::Pencil => {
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
        Icon::Trash => {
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
        Icon::Check => {
            p.add(Shape::line(
                vec![
                    c + vec2(-6.0, 0.0),
                    c + vec2(-1.8, 4.2),
                    c + vec2(6.0, -4.2),
                ],
                pen,
            ));
        }
        Icon::Copy => {
            let front = Rect::from_center_size(c + vec2(1.8, 1.8), vec2(9.0, 10.0));
            p.rect_stroke(front, 2, pen, StrokeKind::Middle);
            p.add(Shape::line(
                vec![
                    c + vec2(-6.4, 2.4),
                    c + vec2(-6.4, -5.0),
                    c + vec2(-5.0, -6.4),
                    c + vec2(2.1, -6.4),
                ],
                pen,
            ));
        }
    }
}
