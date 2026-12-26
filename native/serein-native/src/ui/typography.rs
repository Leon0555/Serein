//! Use installed Windows faces without shipping font files in the executable.
use super::Appearance;
use eframe::egui::{self, FontDefinitions, FontFamily, FontId, TextStyle};

pub(super) fn install(ctx: &egui::Context, a: Appearance) {
    let mut defs = FontDefinitions::default();
    let emphasis = FontFamily::Name("Serein heading".into());
    let fallback = defs.families[&FontFamily::Proportional].clone();
    defs.families.insert(emphasis.clone(), fallback);
    #[cfg(windows)]
    windows_faces(&mut defs, a, &emphasis);
    ctx.set_fonts(defs);
    ctx.all_styles_mut(|s| {
        for (role, size) in [
            (TextStyle::Body, a.body),
            (TextStyle::Button, a.body),
            (TextStyle::Small, a.caption),
        ] {
            s.text_styles
                .insert(role, FontId::proportional(size as f32));
        }
        s.text_styles.insert(
            TextStyle::Heading,
            FontId::new(a.heading as f32, emphasis.clone()),
        );
    });
}

#[cfg(windows)]
fn windows_faces(defs: &mut FontDefinitions, a: Appearance, emphasis: &FontFamily) {
    use fontique::{
        Attributes, Collection, CollectionOptions, FontWeight, QueryStatus, SourceCache,
        SourceCacheOptions,
    };

    let mut collection = Collection::new(CollectionOptions {
        system_fonts: true,
        shared: false,
    });
    let mut cache = SourceCache::new(SourceCacheOptions::default());
    // Use static faces so the chosen weight also applies to CJK collections (.ttc).
    // Prepend Latin, then Chinese, retaining egui's built-in fonts and system fallback.
    for (family, weight) in [
        (&FontFamily::Proportional, 400),
        (emphasis, a.heading_weight),
        (&FontFamily::Monospace, 400),
    ] {
        let mut names = Vec::new();
        let faces: &[&str] = if *family == FontFamily::Monospace {
            crate::catalog::DESIGN.typography.mono_fonts
        } else {
            &[a.latin_font, a.font]
        };
        for &face in faces {
            let mut query = collection.query(&mut cache);
            query.set_families([face]);
            query.set_attributes(Attributes {
                weight: FontWeight::new(weight as f32),
                ..Default::default()
            });
            query.matches_with(|font| {
                let name = format!("{face}-{weight}");
                let (blob, _) = font.blob.clone().into_raw_parts();
                let mut data = egui::FontData::from_blob(blob, font.index);
                // Center the visible strokes in the line box without moving baselines,
                // the text caret, hit targets or focus rings.
                data.tweak.y_offset_factor = -0.065;
                defs.font_data.insert(name.clone(), data.into());
                names.push(name);
                QueryStatus::Stop
            });
        }
        defs.families.get_mut(family).unwrap().splice(0..0, names);
    }
}
