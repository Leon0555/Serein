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
