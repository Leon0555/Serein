use serein_native::{Density, Mode, Motion, Preferences, Preset};

#[test]
fn changing_a_theme_never_resets_size_mode_or_motion() {
    let mut saved = Preferences::default();
    assert_eq!(saved.theme, Preset::Sunset);
    assert_eq!(saved.resolve(false, false).row, 50);
    assert_eq!(saved.resolve(false, false).field, 0x868791ff);
    saved.density = Density::Relaxed;
    saved.mode = Mode::Dark;
    saved.motion = Motion::Soft;
    saved.card = 19;
    saved.control = 7;
    for (theme, accent) in [
        (Preset::Ocean, 0x80b7ffff),
        (Preset::Turquoise, 0x57ddc0ff),
        (Preset::Iris, 0xc6a0ffff),
        (Preset::Nocturne, 0xadc6f0ff),
        (Preset::Sunset, 0xff9867ff),
    ] {
        saved.theme = theme;
        let a = saved.resolve(false, false);
        assert!(a.dark);
        assert_eq!(a.accent, accent);
        assert_eq!(a.field, 0x7d7e87ff);
        assert_eq!(
            (a.button, a.row, a.card_radius, a.control_radius),
            (38, 58, 19, 7)
        );
        assert_eq!(a.duration_ms, 180);
        assert_eq!(saved.resolve(false, true).duration_ms, 0);
        assert_eq!(saved.motion, Motion::Soft);
    }
}
