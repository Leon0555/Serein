use super::*;
#[test]
fn missing_values_and_zero_are_different() {
    let values = [Some(4.), None, Some(0.), Some(6.)];
    let parts = segments(&values);
    assert_eq!(parts, vec![vec![[0., 4.]], vec![[2., 0.], [3., 6.]]]);
    assert_eq!(number(None, 0), "缺测");
    assert_eq!(number(Some(0.), 0), "0");
    assert_eq!(number(Some(1048.), 0), "1,048");
    assert_eq!(change(Some(10.), Some(0.)), None);
    assert_eq!(change(Some(0.), Some(4.)), Some(-100.));
}
#[test]
fn stable_keys_and_visibility() {
    let mut cursor = Cursor::default();
    cursor.toggle("a", "b");
    cursor.toggle("b", "a");
    assert!(cursor.visible("b"));
    assert!(!cursor.visible("a"));
    cursor.key = Some("14:01".into());
    assert_eq!(cursor.index(&["14:00".into(), "14:01".into()]), 1);
    assert_eq!(cursor.index(&["14:01".into(), "14:02".into()]), 0);
}

#[test]
fn curves_stay_in_their_bucket_and_pass_through_the_measured_samples() {
    for run in segments(&[Some(83.), Some(0.), Some(43.), None, Some(8.), Some(10.)]) {
        let points = geometry::curve(&run, 12);
        for v in &run {
            assert!(points.contains(v))
        }
        for pair in points.windows(2) {
            assert!(pair[0][0] < pair[1][0]);
            let i = (pair[0][0] - run[0][0]).floor() as usize;
            let (a, b) = (run[i][1], run[i + 1][1]);
            assert!((a.min(b)..=a.max(b)).contains(&pair[1][1]));
        }
    }
    assert_eq!(geometry::curve(&[[0., 5.]], 4), vec![[0., 5.]]);
}
#[test]
fn labels_separate_at_edges_and_scales_favour_sparse_ticks() {
    assert_eq!(geometry::scale(1048., 0), 1200.);
    assert!(geometry::scale(0., 0) > 0.);
    for pair in [[0., 0.], [178., 180.], [96., 90.], [160., 20.]] {
        let [a, b] = geometry::labels(pair, 180.);
        assert!((13.0..=167.0).contains(&a) && (13.0..=167.0).contains(&b));
        assert!((a - b).abs() >= 29.);
        if pair[0] > pair[1] {
            assert!(a > b)
        }
    }
}

#[test]
fn pointer_can_inspect_pin_and_release_a_bucket() {
    use egui::{Event, Modifiers, PointerButton};
    let ctx = egui::Context::default();
    let a = serein_native::Preferences::default().resolve(false, true);
    let mut cursor = Cursor::default();
    let times = ["first".to_owned(), "middle".to_owned(), "last".to_owned()];
    let chart = Trend {
        title: "Requests",
        times: &times,
        unit: "/min",
        precision: 0,
        series: [
            Series {
                id: "main",
                label: "Main",
                values: &[Some(5.), Some(0.), Some(2.)],
            },
            Series {
                id: "other",
                label: "Other",
                values: &[Some(1.), Some(3.), Some(4.)],
            },
        ],
    };
    let mut frame = |events: Vec<Event>| {
        let mut out = ctx.run_ui(
            egui::RawInput {
                events,
                screen_rect: Some(Rect::from_min_size(Pos2::ZERO, vec2(850., 680.))),
                ..Default::default()
            },
            |ui| {
                chart.show_with_summary(
                    ui,
                    a,
                    &mut cursor,
                    Summary {
                        labels: ["Main", "Other", "Goal"],
                        comparison: "vs prior",
                        goal: 10.,
                    },
                )
            },
        );
        out.textures_delta.clear();
        (cursor.key.clone(), cursor.pinned)
    };
    let middle = pos2(430., 327.);
    let other = pos2(690., 330.);
    let click = |pressed| Event::PointerButton {
        pos: middle,
        button: PointerButton::Primary,
        pressed,
        modifiers: Modifiers::NONE,
    };
    frame(vec![]);
    assert_eq!(
        frame(vec![Event::PointerMoved(middle)]),
        (Some(times[1].clone()), false)
    );
    assert_eq!(frame(vec![Event::PointerGone]), (None, false));
    frame(vec![Event::PointerMoved(middle)]);
    frame(vec![click(true)]);
    assert_eq!(frame(vec![click(false)]), (Some(times[1].clone()), true));
    assert_eq!(
        frame(vec![Event::PointerMoved(other)]),
        (Some(times[1].clone()), true)
    );
    assert_eq!(
        frame(vec![Event::PointerGone]),
        (Some(times[1].clone()), true)
    );
    frame(vec![Event::PointerMoved(middle), click(true)]);
    assert_eq!(frame(vec![click(false)]), (None, false));
}

#[test]
fn legend_labels_and_readings_have_room_on_small_and_large_surfaces() {
    for (dark, width) in [(false, 340.), (true, 760.)] {
        let ctx = egui::Context::default();
        let a = serein_native::Preferences::default().resolve(dark, true);
        let chart = Trend {
            title: "延迟 (ms)",
            times: &["12:34:56".into()],
            unit: "ms",
            precision: 0,
            series: [
                Series {
                    id: "main",
                    label: "接口延迟",
                    values: &[Some(1234.)],
                },
                Series {
                    id: "goal",
                    label: "Threshold",
                    values: &[Some(5678.)],
                },
            ],
        };
        let mut state = Cursor::default();
        kit::Surface::default().install(&ctx, serein_native::Preferences::default());
        let mut output = ctx.run_ui(
            egui::RawInput {
                screen_rect: Some(Rect::from_min_size(Pos2::ZERO, vec2(width, 650.))),
                ..Default::default()
            },
            |ui| chart.show(ui, a, &mut state),
        );
        output.textures_delta.clear();
        let painted = |key: &str| {
            output
                .shapes
                .iter()
                .find_map(|s| match &s.shape {
                    Shape::Text(t) if t.galley.text() == key => {
                        Some(Rect::from_min_size(t.pos, t.galley.size()))
                    }
                    _ => None,
                })
                .unwrap_or_else(|| panic!("Missing {key}"))
        };
        for (name, value) in [("接口延迟", 1234.), ("Threshold", 5678.)] {
            let label = painted(name);
            let reading = painted(&number(Some(value), 0));
            assert!(
                label.right() + 5. <= reading.left(),
                "{label:?} overlaps {reading:?}"
            );
            assert!((label.center().y - reading.center().y).abs() < 1.);
            assert!(
                reading.right() <= width - 16.,
                "{reading:?} outside {width}"
            );
        }
    }
}
