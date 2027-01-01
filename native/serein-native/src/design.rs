use crate::catalog;
use serde::{Deserialize, Serialize};

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Deserialize, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Preset {
    #[default]
    Sunset,
    Ocean,
    Turquoise,
    Iris,
    Nocturne,
    Mist,
    Jade,
    Vermilion,
    Lavender,
    Stellar,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Deserialize, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Mode {
    #[default]
    System,
    Light,
    Dark,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Deserialize, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Density {
    Compact,
    #[default]
    Standard,
    Relaxed,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Deserialize, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Motion {
    #[default]
    Lively,
    Soft,
    Off,
}

/// Mutable user choices. A system preference can affect the resolved look
/// without overwriting the user's chosen mode or motion.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Deserialize, Serialize)]
#[serde(default)]
pub struct Preferences {
    pub theme: Preset,
    pub mode: Mode,
    pub density: Density,
    pub card: u16,
    pub control: u16,
    pub motion: Motion,
    pub shadows: bool,
}

impl Default for Preferences {
    fn default() -> Self {
        let design = catalog::DESIGN;
        Self {
            theme: Preset::default(),
            mode: Mode::default(),
            density: Density::default(),
            card: design.radius.card_px,
            control: design.radius.control_px,
            motion: Motion::default(),
            shadows: design.shadows,
        }
    }
}

impl From<Preset> for Preferences {
    fn from(theme: Preset) -> Self {
        Self {
            theme,
            ..Self::default()
        }
    }
}

impl Preset {
    pub const ALL: [Self; 10] = [
        Self::Sunset,
        Self::Ocean,
        Self::Turquoise,
        Self::Iris,
        Self::Nocturne,
        Self::Mist,
        Self::Jade,
        Self::Vermilion,
        Self::Lavender,
        Self::Stellar,
    ];
    pub fn label(self) -> &'static str {
        catalog::THEMES[self as usize].1
    }
    pub fn resolve(self, dark: bool, reduce_motion: bool) -> Appearance {
        Preferences::from(self).resolve(dark, reduce_motion)
    }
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
    pub panel: u32,
    pub nav_ink: u32,
    pub positive: u32,
    pub warning: u32,
    pub soft: u32,
    pub mono_font: &'static str,
    pub sidebar_radius: u16,
    pub gap: u16,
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
    pub layers: &'static [crate::catalog::ShadowLayer],
}

impl Preferences {
    pub fn resolve(self, system_dark: bool, reduce_motion: bool) -> Appearance {
        crate::Design::from(self).resolve(system_dark, reduce_motion)
    }

    pub(crate) fn resolve_with(
        self,
        system_dark: bool,
        reduce_motion: bool,
        light: catalog::Colors,
        dark: catalog::Colors,
    ) -> Appearance {
        let theme = catalog::THEMES[self.theme as usize].0;
        let d = catalog::Design {
            theme,
            light,
            dark,
            mode: match self.mode {
                Mode::System => "system",
                Mode::Dark => "dark",
                Mode::Light => "light",
            },
            spacing: catalog::SIZES[self.density as usize],
            radius: catalog::Radius {
                card_px: self.card.clamp(8, 24),
                control_px: self.control.clamp(4, 16),
                ..catalog::DESIGN.radius
            },
            motion: catalog::SPEEDS[self.motion as usize],
            shadows: self.shadows,
            ..catalog::DESIGN
        };
        let a = d.resolve(system_dark, reduce_motion);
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
            panel: c.panel,
            nav_ink: c.nav_ink,
            positive: c.positive,
            warning: c.warning,
            mono_font: d.typography.mono_fonts[0],
            soft: c.soft,
            layers: a.shadow,
            sidebar_radius: d.radius.sidebar_px,
            gap: d.spacing.gap_px,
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
        }
    }
}
