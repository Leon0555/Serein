use serein_native::{Density, Design, Motion, Preferences, Preset};

const ATELIER: &[u8] = include_bytes!("atelier.tokens.json");

#[test]
fn atelier_export_resolves_the_same_actual_dark_and_light_values_as_builtins() {
    let design = Design::from_json(ATELIER).unwrap();
    let expected = Preferences {
        theme: Preset::Ocean,
        card: 22,
        control: 12,
        density: Density::Relaxed,
        motion: Motion::Soft,
        ..Preferences::default()
    };
    assert_eq!(design.preferences(), expected);
    for dark in [false, true] {
        for reduce in [false, true] {
            let a = design.resolve(dark, reduce);
            let reference = expected.resolve(dark, reduce);
            assert_eq!(a.accent, reference.accent);
            assert_eq!((a.dark, a.card_radius, a.control_radius), (dark, 22, 12));
            assert_eq!(a.row, reference.row);
            assert_eq!(a.layers[0].blur_px, reference.layers[0].blur_px);
            assert_eq!(a.duration_ms, if reduce { 0 } else { 180 });
        }
    }
}

#[test]
fn custom_palettes_and_explicit_mode_survive_transfer_without_changing_defaults() {
    let mut value: serde_json::Value = serde_json::from_slice(ATELIER).unwrap();
    value["mode"] = "dark".into();
    value["shadow"]["enabled"] = false.into();
    value["colors"]["light"]["accent"] = "#a02412".into();
    value["colors"]["dark"]["accent"] = "#bcbef1".into();
    value["colors"]["dark"]["wash"] = "#234567".into();
    let a = Design::from_json(value.to_string().as_bytes())
        .unwrap()
        .resolve(false, false);
    assert!(a.dark && a.layers.is_empty());
    assert_eq!((a.accent, a.wash), (0xbcbef1ff, 0x234567ff));
    assert_ne!(a.accent, Preset::Ocean.resolve(true, false).accent);
}

#[test]
fn reject_broken_or_incompatible_values_rather_than_silently_substituting_defaults() {
    use serde_json::{Value, json};
    use serein_native::DesignError;
    assert_eq!(
        Design::from_json(&vec![b' '; Design::MAX_BYTES + 1]).unwrap_err(),
        DesignError::TooLarge
    );
    assert_eq!(
        Design::from_json(br#"{"kind":"serein.theme"}"#).unwrap_err(),
        DesignError::Kind
    );
    for (key, bad) in [
        ("/version", json!(2)),
        ("/radius/cardPx", json!(40)),
        ("/colors/light/accent", json!("#zzabcd")),
        ("/colors/dark/hovered", json!("#001122")),
        ("/typography/bodyPx", json!(27)),
        ("/spacing/rowPx", json!(0)),
        ("/motion/easing", json!([1, 2, 3, 4])),
        ("/shadow/light/1/blurPx", json!(65535)),
        ("/shadow/enabled", Value::Null),
    ] {
        let mut doc: Value = serde_json::from_slice(ATELIER).unwrap();
        *doc.pointer_mut(key).unwrap() = bad;
        assert!(
            Design::from_json(doc.to_string().as_bytes()).is_err(),
            "{key}"
        );
    }
}
