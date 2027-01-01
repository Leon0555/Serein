//! Navigation chrome is independent of the content design and its light/dark mode.
use super::{Appearance, color};
use eframe::egui::{self, Color32, Painter, Rect, Shape, Stroke, pos2, vec2};
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum SidebarLayout {
    #[default]
    Floating,
    Flush,
    Groove,
    Inset,
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum SidebarTone {
    #[default]
    Theme,
    Jade,
    Orange,
    Iris,
    Ocean,
    Midnight,
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(default)]
pub struct SidebarStyle {
    pub layout: SidebarLayout,
    pub tone: SidebarTone,
}

struct Ramp {
    ink: u32,
    colors: [u32; 54],
}
mod palette {
    use super::Ramp;
    include!("sidebar_palette.rs");
}

impl SidebarTone {
    fn ramp(self) -> Option<&'static Ramp> {
        Some(match self {
            Self::Theme => return None,
            Self::Jade => &palette::JADE,
            Self::Orange => &palette::ORANGE,
            Self::Iris => &palette::IRIS,
            Self::Ocean => &palette::OCEAN,
            Self::Midnight => &palette::MIDNIGHT,
        })
    }
    /// Draw the same left-top light on swatches, a rail, or a wider title band.
    pub fn paint(self, p: &Painter, bounds: Rect, rail_width: f32, radius: f32, plain: Color32) {
        let Some(ramp) = self.ramp() else {
            p.rect_filled(bounds, radius as u8, plain);
            return;
        };
        if !bounds.is_positive() || rail_width <= 0. {
            return;
        }
        let radius = radius.min(bounds.width().min(bounds.height()) * 0.5);
        let mut mesh = egui::Mesh::default();
        // Round only the outside silhouette. All points beyond the last stop
        // share one solid color, so wide workspaces need no extra subdivisions.
        let steps = 32;
        let mut ys = vec![0., bounds.height()];
        if radius > 0. {
            for i in 1..=12 {
                let y = radius * (1. - (std::f32::consts::FRAC_PI_2 * i as f32 / 12.).cos());
                ys.extend([y, bounds.height() - y]);
            }
        }
        for i in 1..steps {
            let y = bounds.height() * i as f32 / steps as f32;
            if y > radius && y < bounds.height() - radius {
                ys.push(y)
            }
        }
        ys.sort_by(f32::total_cmp);
        let cols = steps + 2;
        for (j, y) in ys.into_iter().enumerate() {
            let dy = (radius - y.min(bounds.height() - y)).max(0.);
            let inset = radius - (radius * radius - dy * dy).max(0.).sqrt();
            let right = bounds.width() - inset;
            let end = right.min(1.46 * rail_width);
            for i in 0..cols {
                let x = if i > steps {
                    right
                } else {
                    egui::lerp(inset..=end, i as f32 / steps as f32)
                };
                let d = (((x / rail_width + 0.05) / 1.41)
                    .hypot((y / bounds.height() + 0.04) / 1.01)
                    * 50.)
                    .min(53.);
                let k = (d as usize).min(52);
                let c =
                    color(ramp.colors[k]).lerp_to_gamma(color(ramp.colors[k + 1]), d - k as f32);
                mesh.colored_vertex(bounds.min + vec2(x, y), c);
                if i > 0 && j > 0 {
                    let n = j as u32 * cols + i;
                    mesh.add_triangle(n - cols - 1, n - cols, n);
                    mesh.add_triangle(n - cols - 1, n, n - 1);
                }
            }
        }
        p.add(Shape::mesh(mesh));
    }
}
impl SidebarStyle {
    /// Resolve a complete theme without changing a developer-defined independent style.
    pub fn themed(layout: SidebarLayout, theme: crate::Preset, dark: bool) -> Self {
        use crate::Preset;
        let tone = match theme {
            Preset::Jade => SidebarTone::Jade,
            Preset::Vermilion => SidebarTone::Orange,
            Preset::Lavender => SidebarTone::Iris,
            Preset::Stellar => SidebarTone::Ocean,
            Preset::Mist if dark => SidebarTone::Midnight,
            _ => SidebarTone::Theme,
        };
        Self { layout, tone }
    }
    pub fn ink(self, a: Appearance) -> Color32 {
        if self.tone == SidebarTone::Theme {
            color(a.ink)
        } else {
            Color32::WHITE
        }
    }
    pub(super) fn caption(self, mut a: Appearance) -> Appearance {
        if self.layout == SidebarLayout::Inset {
            if let Some(ramp) = self.tone.ramp() {
                a.base = ramp.colors[53];
                a.ink = 0xffffffff;
                a.muted = 0xeeeeeeff;
                a.dark = true;
            } else {
                a.base = a.rail
            }
        }
        a
    }
    pub(super) fn navigation(self, mut a: Appearance) -> Appearance {
        let groove = self.layout == SidebarLayout::Groove;
        if let Some(ramp) = self.tone.ramp() {
            a.nav_ink = 0xffffffff;
            a.hovered = 0xffffff1c;
            a.wash = 0xfffffff2;
            a.accent = if groove && a.dark && self.tone == SidebarTone::Midnight {
                a.accent
            } else if groove && a.dark {
                u32::from_be_bytes(
                    color(ramp.colors[0])
                        .lerp_to_gamma(Color32::WHITE, 0.52)
                        .to_array(),
                )
            } else {
                ramp.ink
            };
        }
        if groove {
            a.wash = a.base
        }
        a
    }
}

// CSS superellipse(1.26) has exponent 2^1.26. The bottom right belongs
// to the OS frame, so there is no fourth interior corner or shadow.
pub(super) fn inset_panel(p: &Painter, rect: Rect, fill: Color32) {
    let mut points = Vec::with_capacity(40);
    let power = 2.0 / 2.0_f32.powf(1.26);
    let radius = 16.;
    for (corner, x, y, quarter) in [
        (rect.left_top(), 1., 1., 2.),
        (rect.right_top(), -1., 1., 3.),
        (rect.left_bottom(), 1., -1., 1.),
    ] {
        if quarter == 1. {
            points.push(rect.right_bottom());
        }
        let center = corner + vec2(x, y) * radius;
        for i in 0..=12 {
            let angle = std::f32::consts::FRAC_PI_2 * (quarter + i as f32 / 12.);
            let at = |v: f32| v.signum() * v.abs().powf(power);
            points.push(center + vec2(at(angle.cos()), at(angle.sin())) * radius);
        }
    }
    p.add(Shape::convex_polygon(points, fill, Stroke::NONE));
}

pub(super) fn marker(mut face: Rect, radius: u8, fill: Color32, edge: Option<f32>) -> Shape {
    let Some(edge) = edge else {
        return Shape::rect_filled(face, radius, fill);
    };
    face.max.x = edge + 0.5;
    let r = 16.0_f32.min(face.height() / 2.);
    let mut shapes = vec![Shape::rect_filled(
        face,
        egui::CornerRadius {
            nw: r as u8,
            sw: r as u8,
            ne: 0,
            se: 0,
        },
        fill,
    )];
    for (y, sign) in [(face.top(), -1.), (face.bottom(), 1.)] {
        let mut mesh = egui::Mesh::default();
        mesh.colored_vertex(pos2(face.right(), y), fill);
        for i in 0..=16 {
            let angle = std::f32::consts::FRAC_PI_2 * i as f32 / 16.;
            mesh.colored_vertex(
                pos2(
                    face.right() - r + r * angle.sin(),
                    y + sign * r * (1. - angle.cos()),
                ),
                fill,
            );
            if i > 0 {
                mesh.add_triangle(0, i, i + 1)
            }
        }
        shapes.push(Shape::mesh(mesh));
    }
    Shape::Vec(shapes)
}
