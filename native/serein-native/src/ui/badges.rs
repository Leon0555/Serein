//! Semantic tones reuse the resolved palette. Never communicate state by hue alone.
use super::{Appearance, color};
use eframe::egui::{self, Align2, FontId, Rect, Response, Sense, Ui, WidgetInfo, vec2};

#[derive(Copy, Clone, Debug, PartialEq, Eq)]
pub enum Tone {
    Neutral,
    Accent,
    Positive,
    Warning,
    Negative,
}
impl Tone {
    pub fn ink(self, a: Appearance) -> u32 {
        match self {
            Self::Neutral => a.muted,
            Self::Accent => a.accent,
            Self::Positive => a.positive,
            Self::Warning => a.warning,
            Self::Negative => a.negative,
        }
    }
}

/// The same indicator can sit in a standalone layout or in an unallocated table cell.
#[derive(Clone, Copy)]
pub(super) enum Indicator {
    Badge,
    Dot,
}
impl Indicator {
    pub(crate) fn paint(self, ui: &Ui, a: Appearance, rect: Rect, label: &str, tone: Tone) {
        let p = ui.painter().with_clip_rect(ui.clip_rect().intersect(rect));
        let ink = color(tone.ink(a));
        let left = rect.left_center();
        match self {
            Self::Badge => {
                let font = FontId::proportional(a.caption as f32);
                let text = color(if tone == Tone::Neutral {
                    a.nav_ink
                } else {
                    tone.ink(a)
                });
                let galley = p.layout_no_wrap(label.to_owned(), font, text);
                let size = vec2(galley.size().x + 16., (a.caption as f32 + 10.).max(22.));
                let box_rect = Rect::from_center_size(left + vec2(size.x / 2., 0.), size);
                p.rect_filled(
                    box_rect,
                    a.control_radius.min(7) as u8,
                    ink.gamma_multiply(0.11),
                );
                p.galley(box_rect.center() - galley.size() * 0.5, galley, text);
            }
            Self::Dot => {
                p.circle_filled(left + vec2(4., 0.), 3.5, ink);
                p.text(
                    left + vec2(14., 0.),
                    Align2::LEFT_CENTER,
                    label,
                    FontId::proportional(a.body as f32),
                    color(a.nav_ink),
                );
            }
        }
    }
    fn show(self, ui: &mut Ui, a: Appearance, label: &str, tone: Tone) -> Response {
        let (size, pad) = match self {
            Self::Badge => (a.caption, 16.),
            Self::Dot => (a.body, 14.),
        };
        let text = ui.painter().layout_no_wrap(
            label.to_owned(),
            FontId::proportional(size as f32),
            color(a.ink),
        );
        let (rect, r) = ui.allocate_exact_size(
            vec2(text.size().x + pad, (size as f32 + 10.).max(22.)),
            Sense::hover(),
        );
        self.paint(ui, a, rect, label, tone);
        r.widget_info(|| WidgetInfo::labeled(egui::accesskit::Role::Label, ui.is_enabled(), label));
        r
    }
}
pub fn badge(ui: &mut Ui, a: Appearance, label: &str, tone: Tone) -> Response {
    Indicator::Badge.show(ui, a, label, tone)
}
pub fn status_dot(ui: &mut Ui, a: Appearance, label: &str, tone: Tone) -> Response {
    Indicator::Dot.show(ui, a, label, tone)
}
