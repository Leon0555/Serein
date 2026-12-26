//! A resolved Atelier export is data only. It never names a path or an executable.
use crate::{Appearance, Preferences, catalog};
use serde_json::Value;

#[derive(Debug, Copy, Clone, Eq, PartialEq)]
pub enum DesignError {
    TooLarge,
    Syntax,
    Kind,
    Version,
    Values,
}
impl std::fmt::Display for DesignError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str(match self {
            Self::TooLarge => "Design exceeds 32 KiB",
            Self::Syntax => "Invalid design JSON",
            Self::Kind => "Expected a Serein design tokens JSON file",
            Self::Version => "Unsupported design format version",
            Self::Values => "Incomplete or incompatible design tokens",
        })
    }
}
impl std::error::Error for DesignError {}

#[derive(Debug, Copy, Clone)]
pub struct Design {
    prefs: Preferences,
    light: catalog::Colors,
    dark: catalog::Colors,
}

impl From<Preferences> for Design {
    fn from(prefs: Preferences) -> Self {
        let (_, _, light, dark) = catalog::THEMES[prefs.theme as usize];
        Self { prefs, light, dark }
    }
}
impl From<crate::Preset> for Design {
    fn from(preset: crate::Preset) -> Self {
        Self::from(Preferences::from(preset))
    }
}

impl Design {
    pub const MAX_BYTES: usize = 32 * 1024;

    pub fn from_json(bytes: &[u8]) -> Result<Self, DesignError> {
        if bytes.len() > Self::MAX_BYTES {
            return Err(DesignError::TooLarge);
        }
        let data: Value = serde_json::from_slice(bytes).map_err(|_| DesignError::Syntax)?;
        if data["kind"] != catalog::DESIGN.kind {
            return Err(DesignError::Kind);
        }
        if data["version"] != catalog::DESIGN.version {
            return Err(DesignError::Version);
        }
        Self::parse(&data).ok_or(DesignError::Values)
    }
    fn parse(v: &Value) -> Option<Self> {
        let prefs = Preferences {
            theme: serde_json::from_value(v["theme"].clone()).ok()?,
            mode: serde_json::from_value(v["mode"].clone()).ok()?,
            density: serde_json::from_value(v["density"].clone()).ok()?,
            card: v["radius"]["cardPx"].as_u64()?.try_into().ok()?,
            control: v["radius"]["controlPx"].as_u64()?.try_into().ok()?,
            motion: serde_json::from_value(v["motion"]["preset"].clone()).ok()?,
            shadows: v["shadow"]["enabled"].as_bool()?,
        };
        if !(8..=24).contains(&prefs.card)
            || !(4..=16).contains(&prefs.control)
            || !compatible(v, prefs)
        {
            return None;
        }
        Some(Self {
            prefs,
            light: colors(&v["colors"]["light"])?,
            dark: colors(&v["colors"]["dark"])?,
        })
    }
    /// Editable options only. Use resolve to retain both custom palettes.
    pub fn preferences(&self) -> Preferences {
        self.prefs
    }
    /// Override the scheme for a local preview without mutating the exported settings.
    pub fn with_mode(mut self, mode: crate::Mode) -> Self {
        self.prefs.mode = mode;
        self
    }
    pub fn resolve(&self, system_dark: bool, reduce_motion: bool) -> Appearance {
        self.prefs
            .resolve_with(system_dark, reduce_motion, self.light, self.dark)
    }
}

// 1.x exports only the named spacing, motion and font scales. Verify those
// fields against the generated catalog so a newer scale cannot look like ours.
fn compatible(v: &Value, prefs: Preferences) -> bool {
    use serde_json::json;
    let d = catalog::DESIGN;
    let t = d.typography;
    let s = catalog::SIZES[prefs.density as usize];
    let m = catalog::SPEEDS[prefs.motion as usize];
    let layers = |items: &[catalog::ShadowLayer]| -> Value {
        items.iter().map(|l|json!({"xPx":l.x_px,"yPx":l.y_px,"blurPx":l.blur_px,"color":format!("#{:08X}",l.color)})).collect()
    };
    let radius = &v["radius"];
    radius["sidebarPx"] == d.radius.sidebar_px
        && radius["tagPx"] == d.radius.tag_px
        && radius["windowPx"] == d.radius.window_px
        && v["spacing"]
            == json!({"rowPx":s.row_px,"buttonPx":s.button_px,"paddingPx":s.padding_px,"gapPx":s.gap_px,"iconPx":s.icon_px})
        && v["motion"]["durationMs"] == m.duration_ms
        && v["motion"]["softMs"] == m.soft_ms
        && serde_json::from_value::<[f32; 4]>(v["motion"]["easing"].clone()).ok() == Some(m.easing)
        && v["typography"]
            == json!({
                "fonts":t.fonts,"monoFonts":t.mono_fonts,"bodyPx":t.body_px,
                "bodyLineHeight":t.body_line_height,"captionPx":t.caption_px,"titlePx":t.title_px,
                "titleWeight":t.title_weight,"headingPx":t.heading_px,"headingWeight":t.heading_weight,
            })
        && v["shadow"]["light"] == layers(d.light_shadow)
        && v["shadow"]["dark"] == layers(d.dark_shadow)
}

fn colors(v: &Value) -> Option<catalog::Colors> {
    let read = |key: &str| {
        let s = v[key].as_str()?.strip_prefix('#')?;
        let alpha = key == "hovered";
        if s.len() != if alpha { 8 } else { 6 } || !s.bytes().all(|c| c.is_ascii_hexdigit()) {
            return None;
        }
        let hex = u32::from_str_radix(s, 16).ok()?;
        Some(if alpha { hex } else { hex << 8 | 255 })
    };
    Some(catalog::Colors {
        accent: read("accent")?,
        on_accent: read("onAccent")?,
        base: read("base")?,
        panel: read("panel")?,
        rail: read("rail")?,
        stroke: read("stroke")?,
        ink: read("ink")?,
        muted: read("muted")?,
        field: read("field")?,
        separator: read("separator")?,
        nav_ink: read("navInk")?,
        elevated: read("elevated")?,
        soft: read("soft")?,
        fill: read("fill")?,
        wash: read("wash")?,
        hovered: read("hovered")?,
        positive: read("positive")?,
        negative: read("negative")?,
        warning: read("warning")?,
    })
}
