use serde::{Deserialize, Serialize};

// Keep the two generated modules byte-for-byte interchangeable with fresh v1 exports.
#[rustfmt::skip]
#[allow(dead_code)]
#[path = "generated/sunset.rs"]
mod sunset;

#[rustfmt::skip]
#[allow(dead_code)]
#[path = "generated/ocean.rs"]
mod ocean;

#[derive(Clone, Copy, Debug, Default, Deserialize, Serialize)]
#[serde(rename_all = "lowercase")]
pub(crate) enum Preset {
    #[default]
    Sunset,
    Ocean,
}

#[derive(Clone, Copy, Debug)]
pub struct Appearance {
    pub theme: &'static str,
    pub dark: bool,
    pub accent: u32,
    pub on_accent: u32,
    pub base: u32,
    pub rail: u32,
    pub elevated: u32,
    pub ink: u32,
    pub muted: u32,
    pub negative: u32,
    pub stroke: u32,
    pub separator: u32,
    pub field: u32,
    pub wash: u32,
    pub fill: u32,
    pub hovered: u32,
    pub latin_font: &'static str,
    pub font: &'static str,
    pub heading_weight: u16,
    pub body: u16,
    pub title: u16,
    pub heading: u16,
    pub caption: u16,
    pub line_height: f32,
    pub row: u16,
    pub button: u16,
    pub padding: u16,
    pub card_radius: u16,
    pub control_radius: u16,
    pub duration_ms: u16,
    pub soft_ms: u16,
    pub easing: [f32; 4],
    pub shadow: Option<(u32, u16, u16)>,
}

impl Preset {
    pub fn resolve(self, dark: bool, reduce_motion: bool) -> Appearance {
        // Each standalone export owns its types, so share one projection by field.
        macro_rules! read {
            ($design:expr) => {{
                let d = $design;
                let a = d.resolve(dark, reduce_motion);
                let c = a.colors;
                Appearance {
                    theme: d.theme,
                    dark: a.dark,
                    accent: c.accent,
                    on_accent: c.on_accent,
                    base: c.base,
                    rail: c.rail,
                    elevated: c.elevated,
                    ink: c.ink,
                    muted: c.muted,
                    negative: c.negative,
                    stroke: c.stroke,
                    separator: c.separator,
                    field: c.field,
                    wash: c.wash,
                    fill: c.fill,
                    hovered: c.hovered,
                    latin_font: d.typography.fonts[1],
                    font: d.typography.fonts[2],
                    heading_weight: d.typography.heading_weight,
                    body: d.typography.body_px,
                    title: d.typography.title_px,
                    heading: d.typography.heading_px,
                    caption: d.typography.caption_px,
                    line_height: d.typography.body_line_height,
                    row: d.spacing.row_px,
                    button: d.spacing.button_px,
                    padding: d.spacing.padding_px,
                    card_radius: d.radius.card_px,
                    control_radius: d.radius.control_px,
                    duration_ms: a.motion.duration_ms,
                    soft_ms: a.motion.soft_ms,
                    easing: a.motion.easing,
                    shadow: a.shadow.first().map(|s| (s.color, s.y_px, s.blur_px)),
                }
            }};
        }
        match self {
            Self::Sunset => read!(sunset::DESIGN),
            Self::Ocean => read!(ocean::DESIGN),
        }
    }
}
