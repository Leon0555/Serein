use super::*;
use egui::accesskit::{Action, ActionRequest, Role, TreeId, TreeUpdate};

#[derive(Default)]
struct Screen {
    size: Option<egui::Vec2>,
    app: Palette,
    ctx: egui::Context,
}

impl Screen {
    fn paint(&mut self, events: Vec<egui::Event>) -> egui::PlatformOutput {
        self.ctx.enable_accesskit();
        let mut input = egui::RawInput {
            events,
            screen_rect: Some(egui::Rect::from_min_size(
                egui::Pos2::ZERO,
                self.size.unwrap_or(egui::vec2(800.0, 500.0)),
            )),
            ..Default::default()
        };
        self.app.prepare_input(&mut input);
        let mut out = self.ctx.run_ui(input, |ui| self.app.show(ui));
        out.textures_delta.clear();
        out.platform_output
    }
    fn tree(&mut self) -> TreeUpdate {
        self.paint(vec![]).accesskit_update.unwrap()
    }
    fn click(&mut self, label: &str) -> egui::PlatformOutput {
        let tree = self.tree();
        let (id, _) = tree
            .nodes
            .iter()
            .find(|(_, node)| node.label() == Some(label) && !node.is_disabled())
            .unwrap_or_else(|| panic!("Missing action {label}"));
        self.paint(vec![egui::Event::AccessKitActionRequest(ActionRequest {
            action: Action::Click,
            target_node: *id,
            target_tree: TreeId::ROOT,
            data: None,
        })])
    }
}

#[test]
fn choosing_a_swatch_changes_the_color_sent_to_the_clipboard() {
    let mut screen = Screen::default();
    screen.click("潮汐");
    let tree = screen.tree();
    assert!(tree.nodes.iter().any(|(_, n)| n.role() == Role::RadioButton
        && n.label() == Some("潮汐")
        && n.toggled() == Some(egui::accesskit::Toggled::True)));
    let output = screen.click("复制色值");
    assert!(
        output
            .commands
            .iter()
            .any(|c| matches!(c, egui::OutputCommand::CopyText(s) if s == "#3977C6"))
    );
}

fn press(key: egui::Key) -> egui::Event {
    egui::Event::Key {
        key,
        physical_key: Some(key),
        pressed: true,
        repeat: false,
        modifiers: egui::Modifiers::NONE,
    }
}

#[test]
fn a_bad_color_stays_in_the_named_field_and_a_valid_color_is_selected() {
    let mut screen = Screen::default();
    screen.click("添加颜色");
    screen.tree();
    let form = screen.tree();
    assert!(
        form.nodes
            .iter()
            .any(|(_, n)| n.role() == Role::Dialog && n.label() == Some("添加颜色"))
    );
    assert!(form.nodes.iter().any(|(id, n)| *id == form.focus
        && n.role() == Role::TextInput
        && n.label() == Some("HEX 色值")));
    screen.paint(vec![egui::Event::Text("#ee".into())]);
    screen.click("添加");
    let invalid = screen.tree();
    assert!(invalid.nodes.iter().any(|(id, n)| *id == invalid.focus
        && n.role() == Role::TextInput
        && n.invalid() == Some(egui::accesskit::Invalid::True)
        && n.description().is_some()));
    screen.paint(vec![
        egui::Event::Text("aa00".into()),
        press(egui::Key::Enter),
    ]);
    let selected = screen.tree();
    assert!(!selected.nodes.iter().any(|(_, n)| n.role() == Role::Dialog));
    assert!(
        selected
            .nodes
            .iter()
            .any(|(_, n)| n.role() == Role::RadioButton
                && n.label() == Some("#EEAA00")
                && n.toggled() == Some(egui::accesskit::Toggled::True))
    );
    let output = screen.click("复制色值");
    assert!(
        output
            .commands
            .iter()
            .any(|c| matches!(c, egui::OutputCommand::CopyText(s) if s == "#EEAA00"))
    );
}

#[test]
fn palette_choices_stack_and_actions_fit_at_minimum_and_default_sizes() {
    for (width, height) in [(660.0, 420.0), (800.0, 500.0)] {
        let mut screen = Screen::default();
        screen.size = Some(egui::vec2(width, height));
        screen.tree();
        let tree = screen.tree();
        let bounds = |name: &str| {
            tree.nodes
                .iter()
                .find(|(_, n)| {
                    n.label() == Some(name) && matches!(n.role(), Role::RadioButton | Role::Button)
                })
                .unwrap()
                .1
                .bounds()
                .unwrap()
        };
        let first = bounds("余晖");
        let next = bounds("潮汐");
        let last = bounds("夜航");
        let copy = bounds("复制色值");
        assert!(
            first.y1 <= next.y0 && first.x0 == next.x0,
            "rows overlap {first:?}, {next:?}"
        );
        assert!(
            last.y1 <= height as f64
                && last.x1 < copy.x0
                && copy.x1 <= width as f64
                && copy.y1 <= height as f64,
            "off screen {last:?}, {copy:?}"
        );
    }
}

#[test]
fn keyboard_selection_moves_the_preview_and_escape_restores_the_add_button() {
    let mut screen = Screen::default();
    screen.tree();
    screen.paint(vec![press(egui::Key::Tab)]);
    screen.paint(vec![press(egui::Key::Tab)]);
    screen.paint(vec![press(egui::Key::ArrowDown)]);
    screen.tree();
    let tree = screen.tree();
    assert!(
        tree.nodes.iter().any(|(id, n)| *id == tree.focus
            && n.label() == Some("潮汐")
            && n.toggled() == Some(egui::accesskit::Toggled::True)),
        "radio focus and value diverged"
    );
    screen.click("添加颜色");
    screen.tree();
    screen.tree();
    screen.paint(vec![egui::Event::Text("abc".into())]);
    screen.paint(vec![press(egui::Key::Escape)]);
    screen.tree();
    let back = screen.tree();
    assert!(back.nodes.iter().any(|(id, n)| *id == back.focus
        && n.label() == Some("添加颜色")
        && n.role() == Role::Button));
    let output = screen.click("复制色值");
    assert!(
        output
            .commands
            .iter()
            .any(|c| matches!(c, egui::OutputCommand::CopyText(s) if s == "#3977C6"))
    );
}

#[test]
fn duplicate_color_restores_the_existing_row_and_copy_feedback_stays_in_place() {
    let mut screen = Screen::default();
    screen.click("添加颜色");
    screen.tree();
    screen.tree();
    screen.paint(vec![
        egui::Event::Text("3977c6".into()),
        press(egui::Key::Enter),
    ]);
    screen.tree();
    let tree = screen.tree();
    assert_eq!(
        tree.nodes
            .iter()
            .filter(|(_, n)| n.role() == Role::RadioButton)
            .count(),
        5
    );
    assert!(tree.nodes.iter().any(|(id, n)| *id == tree.focus
        && n.label() == Some("潮汐")
        && n.toggled() == Some(egui::accesskit::Toggled::True)));
    let initial = tree
        .nodes
        .iter()
        .find(|(_, n)| n.label() == Some("复制色值"))
        .unwrap()
        .1
        .bounds();
    screen.click("复制色值");
    let copied = screen.tree();
    assert!(
        copied
            .nodes
            .iter()
            .any(|(_, n)| n.label() == Some("复制成功") && n.bounds() == initial)
    );
    screen.click("余晖");
    assert!(
        screen
            .tree()
            .nodes
            .iter()
            .any(|(_, n)| n.label() == Some("复制色值"))
    );
}

#[test]
fn accepting_an_ime_candidate_does_not_also_submit_the_color() {
    let mut screen = Screen::default();
    screen.click("添加颜色");
    screen.tree();
    screen.tree();
    let preedit = |text: &str| {
        egui::Event::Ime(egui::ImeEvent::Preedit {
            text: text.into(),
            active_range_chars: None,
        })
    };
    screen.paint(vec![preedit("aabbcc")]);
    screen.paint(vec![
        press(egui::Key::Enter),
        preedit(""),
        egui::Event::Ime(egui::ImeEvent::Commit("aabbcc".into())),
    ]);
    let editing = screen.tree();
    assert!(
        editing.nodes.iter().any(|(_, n)| n.role() == Role::Dialog),
        "candidate closed the dialog"
    );
    screen.paint(vec![press(egui::Key::Enter)]);
    let saved = screen.tree();
    assert!(
        saved
            .nodes
            .iter()
            .any(|(_, n)| n.label() == Some("#AABBCC") && n.role() == Role::RadioButton)
    );
}
