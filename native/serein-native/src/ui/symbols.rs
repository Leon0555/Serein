use super::Icon;
use eframe::egui::{Color32, Painter, Pos2, Rect, Shape, Stroke, StrokeKind, Vec2, vec2};

pub(super) fn action(p: &Painter, c: Pos2, icon: Icon, ink: Color32) {
    let pen = Stroke::new(1.5, ink);
    let line = |a, b| {
        p.line_segment([c + a, c + b], pen);
    };
    match icon {
        Icon::Search => {
            p.circle_stroke(c - vec2(1.5, 1.5), 5.5, pen);
            line(vec2(2.5, 2.5), vec2(7., 7.));
        }
        Icon::Filter | Icon::ClearFilters => {
            p.add(Shape::line(
                [
                    (-7., -6.),
                    (4., -6.),
                    (1., -1.),
                    (1., 6.),
                    (-2., 4.),
                    (-2., 0.),
                    (-7., -6.),
                ]
                .into_iter()
                .map(|(x, y)| c + vec2(x, y))
                .collect(),
                pen,
            ));
            if matches!(icon, Icon::ClearFilters) {
                line(vec2(4., 0.), vec2(8., 4.));
                line(vec2(8., 0.), vec2(4., 4.));
            }
        }
        Icon::Clock => {
            p.circle_stroke(c, 7., pen);
            line(vec2(0., 0.), vec2(0., -4.));
            line(vec2(0., 0.), vec2(3.5, 1.75));
        }
        Icon::Calendar => {
            p.rect_stroke(
                Rect::from_center_size(c + vec2(0., 0.5), vec2(14., 13.)),
                2,
                pen,
                StrokeKind::Middle,
            );
            line(vec2(-7., -1.5), vec2(7., -1.5));
            for dx in [-3.5, 3.5] {
                line(vec2(dx, -7.5), vec2(dx, -4.5));
            }
        }
        Icon::Table => {
            p.rect_stroke(
                Rect::from_center_size(c, vec2(14., 13.)),
                2,
                pen,
                StrokeKind::Middle,
            );
            line(vec2(-7., -2.), vec2(7., -2.));
            line(vec2(-2., -2.), vec2(-2., 6.5));
        }
        Icon::Archive => {
            p.rect_stroke(
                Rect::from_center_size(c - vec2(0., 4.75), vec2(15., 3.5)),
                1,
                pen,
                StrokeKind::Middle,
            );
            p.add(Shape::line(
                vec![
                    c + vec2(-6., -3.),
                    c + vec2(-6., 6.),
                    c + vec2(6., 6.),
                    c + vec2(6., -3.),
                ],
                pen,
            ));
            line(vec2(-2., 0.), vec2(2., 0.));
        }
        Icon::Folder => {
            p.add(Shape::closed_line(
                [
                    (-7., -5.),
                    (-2., -5.),
                    (0., -3.),
                    (7., -3.),
                    (7., 6.),
                    (-7., 6.),
                ]
                .map(|(x, y)| c + vec2(x, y))
                .to_vec(),
                pen,
            ));
            line(vec2(-7., -1.), vec2(7., -1.));
        }
        Icon::Document => {
            p.add(Shape::closed_line(
                vec![
                    c + vec2(-5.5, -7.),
                    c + vec2(1., -7.),
                    c + vec2(5.5, -2.5),
                    c + vec2(5.5, 7.),
                    c + vec2(-5.5, 7.),
                ],
                pen,
            ));
            p.add(Shape::line(
                vec![c + vec2(1., -7.), c + vec2(1., -2.5), c + vec2(5.5, -2.5)],
                pen,
            ));
            line(vec2(-2.5, 0.5), vec2(2.5, 0.5));
            line(vec2(-2.5, 3.5), vec2(1., 3.5));
        }
        Icon::Close => {
            line(vec2(-4.5, -4.5), vec2(4.5, 4.5));
            line(vec2(-4.5, 4.5), vec2(4.5, -4.5));
        }
        Icon::More => {
            for dx in [-5., 0., 5.] {
                p.circle_filled(c + vec2(dx, 0.), 1.35, ink);
            }
        }
        Icon::Monitor => {
            p.rect_stroke(
                Rect::from_center_size(c - vec2(0., 1.), vec2(14., 10.)),
                2,
                pen,
                StrokeKind::Middle,
            );
            line(vec2(0., 4.), vec2(0., 7.));
            line(vec2(-3., 7.), vec2(3., 7.));
        }
        Icon::Sun => {
            p.circle_stroke(c, 3.45, pen);
            for i in 0..8 {
                let v = Vec2::angled(i as f32 * std::f32::consts::FRAC_PI_4);
                line(v * 5.8, v * 7.5);
            }
        }
        Icon::Moon => {
            let mut arc = Vec::new();
            for i in 0..=24 {
                arc.push(c + Vec2::angled(0.31 + i as f32 * 4.13 / 24.) * 6.9);
            }
            for i in 0..=18 {
                arc.push(c + vec2(4.25, -4.15) + Vec2::angled(3.54 - i as f32 * 2.35 / 18.) * 6.52);
            }
            p.add(Shape::closed_line(arc, pen));
        }
        Icon::Radius | Icon::Box => {
            let rect = Rect::from_center_size(c, vec2(13., 13.));
            p.rect_stroke(
                rect,
                if matches!(icon, Icon::Radius) { 4 } else { 2 },
                pen,
                StrokeKind::Middle,
            );
            if matches!(icon, Icon::Radius) {
                line(vec2(-2.5, 2.), vec2(-2.5, -1.));
                line(vec2(-2.5, -1.), vec2(0., -1.));
            } else {
                line(vec2(-2., -6.5), vec2(-2., 6.5));
            }
        }
        Icon::Bolt => {
            p.add(Shape::closed_line(
                [
                    (1., -7.),
                    (-6., 1.),
                    (-1., 1.),
                    (-1.8, 7.),
                    (6., -1.),
                    (0., -1.),
                ]
                .into_iter()
                .map(|(x, y)| c + vec2(x, y))
                .collect(),
                pen,
            ));
        }
        Icon::Layers => {
            p.add(Shape::closed_line(
                [(-7., -3.), (0., -6.7), (7., -3.), (0., 0.7)]
                    .into_iter()
                    .map(|(x, y)| c + vec2(x, y))
                    .collect(),
                pen,
            ));
            for y in [0.4, 3.5] {
                line(vec2(-7., y), vec2(0., y + 3.5));
                line(vec2(0., y + 3.5), vec2(7., y));
            }
        }
        Icon::Grid => {
            for x in [-4., 4.] {
                for y in [-4., 4.] {
                    p.rect_stroke(
                        Rect::from_center_size(c + vec2(x, y), vec2(5., 5.)),
                        1,
                        pen,
                        StrokeKind::Middle,
                    );
                }
            }
        }
        Icon::Palette => {
            p.circle_stroke(c, 7., pen);
            for (x, y) in [(-3.5, 0.), (-1.5, -3.6), (2.45, -2.6), (3.8, 1.)] {
                p.circle_filled(c + vec2(x, y), 1., ink);
            }
            p.circle_stroke(c + vec2(0., 3.1), 1.5, pen);
        }
        Icon::Sidebar => {
            p.rect_stroke(
                Rect::from_center_size(c, vec2(15., 13.)),
                2,
                pen,
                StrokeKind::Middle,
            );
            line(vec2(-2., -6.), vec2(-2., 6.));
            line(vec2(4., -2.3), vec2(1.8, 0.));
            line(vec2(1.8, 0.), vec2(4., 2.3));
        }
        Icon::Type => {
            line(vec2(-6., -5.5), vec2(6., -5.5));
            line(vec2(0., -5.5), vec2(0., 6.));
            for x in [-6., 6.] {
                line(vec2(x, -5.5), vec2(x, -3.));
            }
            line(vec2(-3., 6.), vec2(3., 6.));
        }
        Icon::Paint => {
            let mut pts = vec![c + vec2(0., -7.5), c + vec2(4.7, -1.1)];
            for i in 0..=16 {
                pts.push(c + vec2(0., 1.6) + Vec2::angled(-0.52 + i as f32 * 4.18 / 16.) * 5.5);
            }
            p.add(Shape::closed_line(pts, pen));
            line(vec2(-2.8, 2.), vec2(-1.5, 3.6));
        }
        Icon::ChevronDown => {
            line(vec2(-4., -2.), vec2(0., 2.));
            line(vec2(0., 2.), vec2(4., -2.));
        }
        Icon::Chevron => {
            line(vec2(-2., -4.), vec2(2., 0.));
            line(vec2(2., 0.), vec2(-2., 4.));
        }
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
        Icon::Refresh => {
            let arc = (0..=24)
                .map(|i| {
                    let angle = std::f32::consts::PI * (-0.07 + 1.8 * i as f32 / 24.);
                    c + vec2(6.0 * angle.cos(), 6.0 * angle.sin())
                })
                .collect();
            p.add(Shape::line(arc, pen));
            line(vec2(4., -8.), vec2(4., -4.));
            line(vec2(4., -4.), vec2(0., -4.));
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
