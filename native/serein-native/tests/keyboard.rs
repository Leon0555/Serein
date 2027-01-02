#![cfg(feature = "egui")]

use serein_native::{
    Preferences,
    egui::{self, Event, Key, Modifiers},
    ui::{self, Icon},
};

#[test]
fn a_keyboard_user_can_identify_a_button_without_a_pointer() {
    let ctx = egui::Context::default();
    let a = Preferences::default().resolve(false, true);
    let show = |key: Option<Key>| {
        let mut input = egui::RawInput::default();
        if let Some(key) = key {
            input.events.push(Event::Key {
                key,
                physical_key: None,
                pressed: true,
                repeat: false,
                modifiers: Modifiers::NONE,
            });
        }
        let mut state = (false, false);
        let mut out = ctx.run_ui(input, |root| {
            let response = ui::icon_button(root, a, "添加项目", Icon::Plus);
            state = (response.has_focus(), response.is_tooltip_open());
        });
        out.textures_delta.clear();
        state
    };
    show(None);
    show(Some(Key::Tab));
    let (focus, open) = show(None);
    assert!(focus, "Tab should focus the icon button");
    assert!(open, "A keyboard-only user needs the button name");
    show(Some(Key::Escape));
    assert!(!show(None).1, "Escape dismisses the hint");
}

#[test]
fn segments_share_the_longest_label_width_and_stay_put_across_selection() {
    let ctx = egui::Context::default();
    let a = Preferences::default().resolve(false, true);
    let measure = |width: f32, mut selected: u8| {
        let mut cells = Vec::new();
        let mut out = ctx.run_ui(Default::default(), |root| {
            root.set_width(width);
            let id = root.scope_id().with("segments");
            let group = ui::segments(
                root,
                a,
                "segments",
                &mut selected,
                &[
                    ui::Segment::new(0, "Compact"),
                    ui::Segment::new(1, "Standard"),
                    ui::Segment::new(2, "Comfortable").icon(Icon::Sun),
                ],
            );
            cells = (0_usize..3)
                .map(|i| root.ctx().read_response(id.with(i)).unwrap().rect)
                .collect();
            assert!(group.rect.width() <= width + 0.01);
            assert!(
                cells
                    .iter()
                    .all(|r| (r.height() - cells[0].height()).abs() < 0.01)
            );
            if width >= 600. {
                let name = root.painter().layout_no_wrap(
                    "Comfortable".into(),
                    egui::FontId::proportional(a.body as f32),
                    egui::Color32::WHITE,
                );
                assert!(cells[0].width() >= name.size().x + 20.);
            }
            assert!(cells.iter().all(|r| group.rect.contains_rect(*r)));
            assert!(
                cells
                    .iter()
                    .all(|r| (r.width() - cells[0].width()).abs() < 0.01)
            );
            assert!((cells[2].right() - group.rect.right() + 4.).abs() < 0.01);
        });
        out.textures_delta.clear();
        cells
    };
    let wide = measure(600., 0);
    assert_eq!(wide, measure(600., 2));
    let narrow = measure(252., 1);
    assert!(wide[0].width() > narrow[0].width());
}

#[test]
fn a_localized_group_moves_below_its_label_before_any_choice_is_squeezed() {
    let ctx = egui::Context::default();
    let a = Preferences::default().resolve(false, true);
    let show = |width| {
        let mut group = egui::Rect::NOTHING;
        let mut out = ctx.run_ui(Default::default(), |root| {
            root.set_width(width);
            group = ui::segment_row(
                root,
                a,
                "density",
                (Icon::Sliders, "Interface density"),
                false,
                &mut 0,
                &[
                    ui::Segment::new(0, "Compact"),
                    ui::Segment::new(1, "Standard"),
                    ui::Segment::new(2, "Comfortable"),
                ],
            )
            .rect;
        });
        out.textures_delta.clear();
        group
    };
    let wide = show(600.);
    let narrow = show(wide.width() + 8.);
    assert!((wide.width() - narrow.width()).abs() < 0.1);
    assert!(narrow.top() > wide.top() + 12.);
}

#[test]
fn mouse_selects_appearance_without_an_outline_and_arrows_restore_it() {
    let ctx = egui::Context::default();
    let a = Preferences::default().resolve(false, true);
    let mut choice = 0;
    let mut draw = |events: Vec<Event>| {
        let mut bounds = egui::Rect::NOTHING;
        let mut out = ctx.run_ui(
            egui::RawInput {
                events,
                ..Default::default()
            },
            |root| {
                bounds = ui::segments(
                    root,
                    a,
                    "mode",
                    &mut choice,
                    &[
                        ui::Segment::new(0, "跟随系统"),
                        ui::Segment::new(1, "浅色"),
                        ui::Segment::new(2, "深色"),
                    ],
                )
                .rect;
            },
        );
        out.textures_delta.clear();
        let ring = out.shapes.iter().any(|item| matches!(&item.shape,
            egui::Shape::Rect(rect) if rect.stroke.width > 0.0 && bounds.contains(rect.rect.center())));
        (bounds, choice, ring)
    };
    let bounds = draw(vec![]).0;
    let click = |pressed| Event::PointerButton {
        pos: bounds.center(),
        button: egui::PointerButton::Primary,
        pressed,
        modifiers: Modifiers::NONE,
    };
    draw(vec![Event::PointerMoved(bounds.center()), click(true)]);
    draw(vec![click(false)]);
    let (_, selected, ring) = draw(vec![]);
    assert_eq!(selected, 1);
    assert!(!ring, "Mouse selection left a keyboard outline on Light");
    draw(vec![Event::Key {
        key: Key::ArrowRight,
        physical_key: None,
        pressed: true,
        repeat: false,
        modifiers: Modifiers::NONE,
    }]);
    let (_, selected, ring) = draw(vec![]);
    assert_eq!(
        selected, 2,
        "The mouse click must preserve arrow-key navigation"
    );
    assert!(ring, "Dark should have a visible keyboard focus indicator");
    assert!(
        draw(vec![Event::PointerMoved(bounds.left_top())]).2,
        "Movement alone must not hide keyboard focus"
    );
    draw(vec![Event::PointerMoved(bounds.center()), click(true)]);
    draw(vec![click(false)]);
    assert!(!draw(vec![]).2, "A new mouse click hides the outline again");
    draw(vec![Event::Key {
        key: Key::Tab,
        physical_key: None,
        pressed: true,
        repeat: false,
        modifiers: Modifiers::NONE,
    }]);
    let (_, selected, ring) = draw(vec![]);
    assert_eq!(selected, 1, "Moving focus must not change the selection");
    assert!(
        ring,
        "Tab must show where the next keyboard action will land"
    );
}

#[test]
fn multiselect_skips_locked_options_and_preserves_them_when_cleared() {
    let ctx = egui::Context::default();
    ctx.enable_accesskit();
    let options = [(1, "A"), (2, "B"), (3, "C")];
    let selector = ui::MultiSelector {
        id: egui::Id::unique("formats"),
        label: "Type",
        placeholder: "All",
        options: &options,
        disabled: &[1, 2],
    };
    let a = Preferences::default().resolve(false, true);
    let mut selected = vec![1];
    let mut frame = |events| {
        let mut out = ctx.run_ui(
            egui::RawInput {
                events,
                ..Default::default()
            },
            |root| {
                selector.inline(root, a, &mut selected);
            },
        );
        out.textures_delta.clear();
        (
            selected.clone(),
            out.platform_output.accesskit_update.unwrap(),
        )
    };
    frame(vec![]);
    selector.open(&ctx);
    frame(vec![]);
    let (_, nodes) = frame(vec![]);
    for label in ["A", "B"] {
        assert!(
            nodes
                .nodes
                .iter()
                .any(|(_, n)| n.label() == Some(label) && n.is_disabled())
        );
    }
    let enter = |pressed| Event::Key {
        key: Key::Enter,
        physical_key: None,
        pressed,
        repeat: false,
        modifiers: Modifiers::NONE,
    };
    assert_eq!(frame(vec![enter(true)]).0, [1, 3]);
    frame(vec![enter(false)]);
    frame(vec![Event::Text("B".into())]);
    assert_eq!(frame(vec![enter(true)]).0, [1, 3]);
    let (_, tree) = frame(vec![enter(false)]);
    let (id, _) = tree
        .nodes
        .iter()
        .find(|(_, n)| n.label() == Some("清空Type"))
        .unwrap();
    let clear = egui::accesskit::ActionRequest {
        action: egui::accesskit::Action::Click,
        target_tree: egui::accesskit::TreeId::ROOT,
        target_node: *id,
        data: None,
    };
    assert_eq!(frame(vec![Event::AccessKitActionRequest(clear)]).0, [1]);
}

#[test]
fn reorder_focus_is_not_painted_over_by_the_next_row() {
    let ctx = egui::Context::default();
    let a = Preferences::default().resolve(false, true);
    let mut items = ["封面", "正文", "附录"].map(|name| (name.to_owned(), name.to_owned()));
    let mut draw = |events: Vec<Event>| {
        let mut out = ctx.run_ui(
            egui::RawInput {
                events,
                ..Default::default()
            },
            |root| {
                ui::settings_card(root, a, |root| {
                    ui::reorder_list(root, a, &mut items);
                });
            },
        );
        out.textures_delta.clear();
        out.shapes
    };
    draw(vec![]);
    draw(vec![Event::Key {
        key: Key::Tab,
        physical_key: None,
        pressed: true,
        repeat: false,
        modifiers: Modifiers::NONE,
    }]);
    let frame = draw(vec![]);
    let (index, edge) = frame
        .iter()
        .enumerate()
        .find_map(|(i, item)| {
            if let egui::Shape::Rect(rect) = &item.shape
                && rect.stroke.color == ui::color(a.accent)
                && rect.stroke.width > 0.0
            {
                return Some((i, rect.rect.center_bottom()));
            }
            None
        })
        .expect("the first row needs a visible focus indicator");
    for item in &frame[index + 1..] {
        if let egui::Shape::Rect(rect) = &item.shape
            && rect.fill.a() == 255
            && item.clip_rect.contains(edge)
        {
            assert!(
                !rect.rect.contains(edge),
                "a later row covers the lower focus edge"
            );
        }
    }
}
