use super::*;
#[test]
fn time_presets_freeze_custom_ranges_keep_their_keys_and_resume_catches_up() {
    let mut w = TimeWindow::default();
    assert_eq!(w.bounds(899), (885, 899));
    w.pause(899);
    assert_eq!(w.bounds(903), (885, 899));
    w.preset(30);
    assert_eq!(w.bounds(903), (870, 899));
    assert!(w.select("14:40", "14:19", 903).is_err());
    assert_eq!(w.bounds(905), (870, 899));
    w.select("14:09", "14:09", 905).unwrap();
    assert_eq!(w.bounds(912), (849, 849));
    w.resume();
    assert_eq!(w.bounds(912), (883, 912));
}
#[test]
fn donut_hits_skip_the_hole_and_empty_and_zero_slices() {
    let values = [0., 75., 25.];
    assert_eq!(donut::hit(&values, egui::vec2(0., 0.), 50.), None);
    assert_eq!(donut::hit(&values, egui::vec2(42., 0.), 50.), Some(1));
    assert_eq!(donut::hit(&values, egui::vec2(-32., -30.), 50.), Some(2));
    assert_eq!(donut::hit(&[0., 0.], egui::vec2(42., 0.), 50.), None);
}
