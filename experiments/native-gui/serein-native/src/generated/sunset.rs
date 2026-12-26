// Serein design v1. Logical pixels, milliseconds and packed sRGB 0xRRGGBBAA.
// Use color.to_be_bytes() for [red, green, blue, alpha]. No external crates.
#[derive(Clone, Copy, Debug)]
pub struct Colors {
    pub accent: u32,
    pub on_accent: u32,
    pub base: u32,
    pub panel: u32,
    pub rail: u32,
    pub stroke: u32,
    pub ink: u32,
    pub muted: u32,
    pub field: u32,
    pub separator: u32,
    pub nav_ink: u32,
    pub elevated: u32,
    pub soft: u32,
    pub fill: u32,
    pub wash: u32,
    pub hovered: u32,
    pub positive: u32,
    pub negative: u32,
    pub warning: u32,
}

#[derive(Clone, Copy, Debug)]
pub struct Typography {
    pub fonts: &'static [&'static str],
    pub mono_fonts: &'static [&'static str],
    pub body_px: u16,
    pub body_line_height: f32,
    pub caption_px: u16,
    pub title_px: u16,
    pub title_weight: u16,
    pub heading_px: u16,
    pub heading_weight: u16,
}

#[derive(Clone, Copy, Debug)]
pub struct Radius {
    pub card_px: u16,
    pub control_px: u16,
    pub sidebar_px: u16,
    pub tag_px: u16,
    pub window_px: u16,
}

#[derive(Clone, Copy, Debug)]
pub struct Spacing {
    pub row_px: u16,
    pub button_px: u16,
    pub padding_px: u16,
    pub gap_px: u16,
    pub icon_px: u16,
}

#[derive(Clone, Copy, Debug)]
pub struct Motion {
    pub preset: &'static str,
    pub duration_ms: u16,
    pub soft_ms: u16,
    pub easing: [f32; 4],
}

#[derive(Clone, Copy, Debug)]
pub struct ShadowLayer {
    pub x_px: u16,
    pub y_px: u16,
    pub blur_px: u16,
    pub color: u32,
}

#[derive(Clone, Copy, Debug)]
pub struct Design {
    pub kind: &'static str,
    pub version: u16,
    pub theme: &'static str,
    pub mode: &'static str,
    pub density: &'static str,
    pub light: Colors,
    pub dark: Colors,
    pub typography: Typography,
    pub radius: Radius,
    pub spacing: Spacing,
    pub motion: Motion,
    pub shadows: bool,
    pub light_shadow: &'static [ShadowLayer],
    pub dark_shadow: &'static [ShadowLayer],
}

pub const DESIGN: Design = Design {
    kind: "serein.design",
    version: 1,
    theme: "sunset",
    mode: "system",
    density: "standard",
    light: Colors {
        accent: 0xC04417FF,
        on_accent: 0xFFFFFFFF,
        base: 0xFFFFFFFF,
        panel: 0xF8F8F9FF,
        rail: 0xF5F5F6FF,
        stroke: 0xE7E7EBFF,
        ink: 0x1F2025FF,
        muted: 0x67686FFF,
        field: 0xB4B5BDFF,
        separator: 0xE7E7EAFF,
        nav_ink: 0x494B53FF,
        elevated: 0xFFFFFFFF,
        soft: 0xF1F1F3FF,
        fill: 0xEDEDF0FF,
        wash: 0xFFEADDFF,
        hovered: 0x1515210D,
        positive: 0x116951FF,
        negative: 0xB52E36FF,
        warning: 0x8F5400FF,
    },
    dark: Colors {
        accent: 0xFF9867FF,
        on_accent: 0x1C181BFF,
        base: 0x19191BFF,
        panel: 0x222225FF,
        rail: 0x232326FF,
        stroke: 0x36363BFF,
        ink: 0xF3F3F5FF,
        muted: 0xB2B2BDFF,
        field: 0x666671FF,
        separator: 0x38383EFF,
        nav_ink: 0xD2D2DBFF,
        elevated: 0x2A2A2EFF,
        soft: 0x303034FF,
        fill: 0x343438FF,
        wash: 0x3E2D27FF,
        hovered: 0xFFFFFF0E,
        positive: 0x75D3B0FF,
        negative: 0xFF989EFF,
        warning: 0xFFCF80FF,
    },
    typography: Typography {
        fonts: &["Segoe UI Variable Text","Segoe UI","Microsoft YaHei UI","system-ui","sans-serif"],
        mono_fonts: &["Cascadia Mono","Consolas","monospace"],
        body_px: 14,
        body_line_height: 1.5,
        caption_px: 13,
        title_px: 27,
        title_weight: 690,
        heading_px: 17,
        heading_weight: 650,
    },
    radius: Radius {
        card_px: 14,
        control_px: 10,
        sidebar_px: 16,
        tag_px: 6,
        window_px: 18,
    },
    spacing: Spacing {
        row_px: 50,
        button_px: 34,
        padding_px: 20,
        gap_px: 32,
        icon_px: 16,
    },
    motion: Motion {
        preset: "lively",
        duration_ms: 320,
        soft_ms: 176,
        easing: [0.2, 0.75, 0.23, 1.0],
    },
    shadows: true,
    light_shadow: &[ShadowLayer {
        x_px: 0,
        y_px: 8,
        blur_px: 24,
        color: 0x1717250C,
    }, ShadowLayer {
        x_px: 0,
        y_px: 2,
        blur_px: 5,
        color: 0x17172508,
    }],
    dark_shadow: &[ShadowLayer {
        x_px: 0,
        y_px: 10,
        blur_px: 24,
        color: 0x00000022,
    }, ShadowLayer {
        x_px: 0,
        y_px: 2,
        blur_px: 6,
        color: 0x00000022,
    }],
};

#[derive(Clone, Copy, Debug)]
pub struct Appearance {
    pub dark: bool,
    pub colors: Colors,
    pub motion: Motion,
    pub shadow: &'static [ShadowLayer],
}

impl Design {
    pub fn resolve(&self, system_dark: bool, reduce_motion: bool) -> Appearance {
        let dark = match self.mode { "system" => system_dark, "dark" => true, _ => false };
        Appearance {
            dark,
            colors: if dark { self.dark } else { self.light },
            motion: if reduce_motion {
                Motion { preset: "off", duration_ms: 0, soft_ms: 0, ..self.motion }
            } else { self.motion },
            shadow: if !self.shadows { &[] } else if dark { self.dark_shadow } else { self.light_shadow },
        }
    }
}
