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
        let out = ctx.run_ui(
            egui::RawInput {
                events,
                ..Default::default()
            },
            |root| {
                selector.inline(root, a, &mut selected);
            },
        );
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
