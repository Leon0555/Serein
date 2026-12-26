#![cfg(feature = "egui")]

use eframe::egui::{
    self, Event, Key, Modifiers, RawInput,
    accesskit::{Role, TreeUpdate},
};
use serein_native_lab::Desktop;

fn frame(app: &mut Desktop, ctx: &egui::Context, events: Vec<Event>) -> TreeUpdate {
    paint(app, ctx, events)
        .platform_output
        .accesskit_update
        .unwrap()
}

fn paint(app: &mut Desktop, ctx: &egui::Context, events: Vec<Event>) -> egui::FullOutput {
    let mut input = RawInput {
        screen_rect: Some(egui::Rect::from_min_size(
            egui::Pos2::ZERO,
            egui::vec2(720.0, 520.0),
        )),
        events,
        ..Default::default()
    };
    app.prepare_input(&mut input);
    let mut output = ctx.run_ui(input, |ui| app.show(ui));
    // We inspect shapes and accessibility nodes without a GPU consuming the textures.
    output.textures_delta.clear();
    output
}

fn press(key: Key) -> Event {
    Event::Key {
        key,
        physical_key: Some(key),
        pressed: true,
        repeat: false,
        modifiers: Modifiers::NONE,
    }
}

#[test]
fn keyboard_opens_an_accessible_dialog_with_a_named_focused_input() {
    let dir = tempfile::tempdir().unwrap();
    let mut app = Desktop::open(dir.path(), false).unwrap();
    let ctx = egui::Context::default();
    ctx.enable_accesskit();
    frame(&mut app, &ctx, vec![]);
    frame(&mut app, &ctx, vec![press(Key::Enter)]);
    frame(&mut app, &ctx, vec![]);
    let tree = frame(&mut app, &ctx, vec![]);
    assert!(tree.nodes.iter().any(|(id, node)| *id == tree.focus
        && node.role() == Role::TextInput
        && node.label() == Some("事项名称")));
    for caption in ["取消", "添加"] {
        assert!(
            tree.nodes
                .iter()
                .any(|(_, node)| node.role() == Role::Button
                    && node.label() == Some(caption)
                    && !node.is_disabled())
        );
    }
}

fn click(tree: &TreeUpdate, label: &str) -> Event {
    use egui::accesskit::{Action, ActionRequest, TreeId};
    let (id, _) = tree
        .nodes
        .iter()
        .find(|(_, node)| node.label() == Some(label) && !node.is_disabled())
        .unwrap_or_else(|| panic!("No accessible action: {label}"));
    Event::AccessKitActionRequest(ActionRequest {
        action: Action::Click,
        target_node: *id,
        target_tree: TreeId::ROOT,
        data: None,
    })
}

#[test]
fn list_actions_have_distinct_names_and_can_be_invoked_through_accesskit() {
    use egui::accesskit::Toggled;
    let dir = tempfile::tempdir().unwrap();
    std::fs::write(
        dir.path().join("items.json"),
        r#"[{"id":"r1","title":"提交设计","done":false}]"#,
    )
    .unwrap();
    let mut app = Desktop::open(dir.path(), false).unwrap();
    let ctx = egui::Context::default();
    ctx.enable_accesskit();
    let initial = frame(&mut app, &ctx, vec![]);
    frame(&mut app, &ctx, vec![click(&initial, "提交设计")]);
    let complete = frame(&mut app, &ctx, vec![]);
    assert!(
        complete
            .nodes
            .iter()
            .any(|(_, node)| node.role() == Role::CheckBox
                && node.label() == Some("提交设计")
                && node.toggled() == Some(Toggled::True))
    );
    frame(&mut app, &ctx, vec![click(&complete, "删除 提交设计")]);
    let deleted = frame(&mut app, &ctx, vec![]);
    frame(&mut app, &ctx, vec![click(&deleted, "撤销")]);
    let restored = frame(&mut app, &ctx, vec![]);
    frame(&mut app, &ctx, vec![click(&restored, "编辑 提交设计")]);
    frame(&mut app, &ctx, vec![]);
    let edit = frame(&mut app, &ctx, vec![]);
    assert!(
        edit.nodes
            .iter()
            .any(|(_, node)| node.role() == Role::Dialog && node.label() == Some("编辑事项"))
    );
    let reopened = serein_native_lab::Workspace::open(dir.path()).unwrap();
    assert!(reopened.items()[0].done);
}

#[test]
fn probe_distinguishes_the_background_window_from_the_selected_text_control() {
    let dir = tempfile::tempdir().unwrap();
    let mut app = Desktop::open(dir.path(), true).unwrap();
    let ctx = egui::Context::default();
    ctx.enable_accesskit();
    frame(&mut app, &ctx, vec![]);
    frame(&mut app, &ctx, vec![press(Key::Enter)]);
    frame(&mut app, &ctx, vec![]);
    frame(&mut app, &ctx, vec![]);
    let status = || {
        serde_json::from_slice::<serde_json::Value>(
            &std::fs::read(dir.path().join("progress.json")).unwrap(),
        )
        .unwrap()
    };
    assert_eq!(status()["input_focused"], true);
    let mut inactive = RawInput {
        focused: false,
        ..Default::default()
    };
    app.prepare_input(&mut inactive);
    let mut output = ctx.run_ui(inactive, |ui| app.show(ui));
    output.textures_delta.clear();
    let background = status();
    assert_eq!(background["window_focused"], false);
    assert_eq!(background["input_selected"], true);
    assert_eq!(background["input_focused"], false);
    frame(&mut app, &ctx, vec![]);
    assert_eq!(status()["input_focused"], true);
}

#[test]
fn the_real_text_widget_commits_chinese_once_without_saving_the_candidate() {
    use egui::ImeEvent;
    let dir = tempfile::tempdir().unwrap();
    let mut app = Desktop::open(dir.path(), true).unwrap();
    let ctx = egui::Context::default();
    ctx.enable_accesskit();
    frame(&mut app, &ctx, vec![]);
    frame(&mut app, &ctx, vec![press(Key::Enter)]);
    frame(&mut app, &ctx, vec![]);
    frame(&mut app, &ctx, vec![]);
    let preedit = |text: &str| {
        Event::Ime(ImeEvent::Preedit {
            text: text.into(),
            active_range_chars: None,
        })
    };
    frame(&mut app, &ctx, vec![preedit("zhunbei")]);
    frame(
        &mut app,
        &ctx,
        vec![
            press(Key::Enter),
            preedit(""),
            Event::Ime(ImeEvent::Commit("准备项目".into())),
        ],
    );
    assert!(
        serein_native_lab::Workspace::open(dir.path())
            .unwrap()
            .items()
            .is_empty()
    );
    frame(&mut app, &ctx, vec![Event::Text(" A".into())]);
    frame(&mut app, &ctx, vec![press(Key::Enter)]);
    let reopened = serein_native_lab::Workspace::open(dir.path()).unwrap();
    assert_eq!(reopened.items().len(), 1);
    assert_eq!(reopened.items()[0].title, "准备项目 A");
    let report = std::fs::read_to_string(dir.path().join("progress.json")).unwrap();
    assert!(!report.contains("准备") && !report.contains("zhunbei"));
}

fn focused_label(tree: &TreeUpdate) -> Option<&str> {
    tree.nodes
        .iter()
        .find(|(id, _)| *id == tree.focus)
        .and_then(|(_, node)| node.label())
}

#[test]
fn dirty_escape_returns_to_the_named_field_and_tabs_wrap_without_losing_text() {
    let dir = tempfile::tempdir().unwrap();
    let mut app = Desktop::open(dir.path(), false).unwrap();
    let ctx = egui::Context::default();
    ctx.enable_accesskit();
    frame(&mut app, &ctx, vec![]);
    let mut step = |events| {
        frame(&mut app, &ctx, events);
        frame(&mut app, &ctx, vec![]);
        frame(&mut app, &ctx, vec![])
    };
    step(vec![press(Key::Enter)]);
    step(vec![Event::Text("保留".into())]);
    assert_eq!(
        focused_label(&step(vec![press(Key::Escape)])),
        Some("继续编辑")
    );
    assert_eq!(
        focused_label(&step(vec![press(Key::Enter)])),
        Some("事项名称")
    );
    for name in ["取消", "添加", "事项名称"] {
        assert_eq!(focused_label(&step(vec![press(Key::Tab)])), Some(name));
    }
    assert_eq!(focused_label(&step(vec![press(Key::Enter)])), Some("添加"));
    let list = serein_native_lab::Workspace::open(dir.path()).unwrap();
    assert_eq!(list.items()[0].title, "保留");
}

#[test]
fn native_item_field_paints_one_rounded_frame() {
    let dir = tempfile::tempdir().unwrap();
    let mut app = Desktop::open(dir.path(), false).unwrap();
    let ctx = egui::Context::default();
    ctx.enable_accesskit();
    // Sample final theme colors rather than the modal fade-in.
    ctx.all_styles_mut(|style| style.animation_time = 0.0);
    frame(&mut app, &ctx, vec![]);
    frame(&mut app, &ctx, vec![press(Key::Enter)]);
    frame(&mut app, &ctx, vec![]);
    let style = serein_native_lab::Workspace::open(dir.path())
        .unwrap()
        .appearance(false, false);
    for (events, stroke) in [
        (vec![], style.accent),
        (vec![press(Key::Tab)], style.field),
        (
            vec![press(Key::Tab), press(Key::Tab), press(Key::Enter)],
            style.negative,
        ),
    ] {
        frame(&mut app, &ctx, events);
        frame(&mut app, &ctx, vec![]);
        let output = paint(&mut app, &ctx, vec![]);
        let tree = output.platform_output.accesskit_update.unwrap();
        let (_, input) = tree
            .nodes
            .iter()
            .find(|(_, n)| n.role() == Role::TextInput)
            .unwrap();
        if stroke == style.negative {
            let message = input.description().unwrap();
            let copies = output
                .shapes
                .iter()
                .filter(|s| matches!(&s.shape, egui::Shape::Text(t) if t.galley.text() == message))
                .count();
            assert_eq!(
                copies, 1,
                "Editor errors must not also shift the list behind it"
            );
        }
        let field = input.bounds().unwrap();
        let outlines: Vec<_> = output
            .shapes
            .iter()
            .filter_map(|s| match &s.shape {
                egui::Shape::Rect(r)
                    if r.stroke.width > 0.0
                        && (r.rect.width() - field.width() as f32).abs() < 5.0
                        && (r.rect.center().y - (field.y0 + field.y1) as f32 * 0.5).abs() < 2.0 =>
                {
                    Some(r)
                }
                _ => None,
            })
            .collect();
        assert_eq!(
            outlines.len(),
            1,
            "Conflicting text field outlines: {outlines:?}"
        );
        let field = outlines[0];
        assert_eq!(
            field.corner_radius,
            egui::CornerRadius::same(style.control_radius as u8)
        );
        assert_eq!(field.stroke.color.to_array(), stroke.to_be_bytes());
        assert_eq!(field.fill.to_array(), style.base.to_be_bytes());
    }
}

#[test]
fn native_action_rows_center_text_and_buttons_in_both_densities() {
    for theme in ["sunset", "ocean"] {
        let dir = tempfile::tempdir().unwrap();
        std::fs::write(
            dir.path().join("preferences.json"),
            format!(r#"{{"theme":"{theme}"}}"#),
        )
        .unwrap();
        std::fs::write(
            dir.path().join("items.json"),
            r#"[{"id":"r1","title":"记录 001","done":false}]"#,
        )
        .unwrap();
        let mut app = Desktop::open(dir.path(), false).unwrap();
        let ctx = egui::Context::default();
        ctx.enable_accesskit();
        let initial = frame(&mut app, &ctx, vec![]);
        frame(&mut app, &ctx, vec![click(&initial, "删除 记录 001")]);
        let output = paint(&mut app, &ctx, vec![]);
        let center = |label: &str| {
            output
                .shapes
                .iter()
                .find_map(|s| match &s.shape {
                    egui::Shape::Text(t) if t.galley.text().starts_with(label) => {
                        Some(t.pos.y + t.galley.size().y * 0.5)
                    }
                    _ => None,
                })
                .unwrap_or_else(|| panic!("Missing text: {label}"))
        };
        for (text, action) in [
            ("已删除 1 条事项", "撤销"),
            ("清单", "添加"),
            ("0 待办", "添加"),
            ("拾光", "设置"),
        ] {
            let dy = (center(text) - center(action)).abs();
            assert!(
                dy <= 1.0,
                "{theme} {text} / {action}: {dy} pt vertical drift"
            );
        }
    }
}
