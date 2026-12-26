#![cfg(feature = "egui")]

use serein_native::egui::{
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
    paint_at(app, ctx, events, None)
}

fn paint_at(
    app: &mut Desktop,
    ctx: &egui::Context,
    events: Vec<Event>,
    time: Option<f64>,
) -> egui::FullOutput {
    let mut input = RawInput {
        time,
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
            ("清单", "设置"),
            ("0 待办", "添加"),
        ] {
            let dy = (center(text) - center(action)).abs();
            assert!(
                dy <= 1.0,
                "{theme} {text} / {action}: {dy} pt vertical drift"
            );
        }
    }
}

#[test]
fn undo_does_not_move_the_list_or_the_add_button() {
    for theme in ["sunset", "ocean"] {
        let dir = tempfile::tempdir().unwrap();
        std::fs::write(
            dir.path().join("preferences.json"),
            format!(r#"{{"theme":"{theme}"}}"#),
        )
        .unwrap();
        std::fs::write(dir.path().join("items.json"),
            r#"[{"id":"r1","title":"保留位置","done":false},{"id":"r2","title":"移除","done":false}]"#).unwrap();
        let mut app = Desktop::open(dir.path(), false).unwrap();
        let ctx = egui::Context::default();
        ctx.enable_accesskit();
        let position = |tree: &TreeUpdate, name: &str| {
            tree.nodes
                .iter()
                .find(|(_, node)| node.label() == Some(name))
                .unwrap()
                .1
                .bounds()
                .unwrap()
        };
        frame(&mut app, &ctx, vec![]);
        let before = frame(&mut app, &ctx, vec![]);
        frame(&mut app, &ctx, vec![click(&before, "删除 移除")]);
        let during = frame(&mut app, &ctx, vec![]);
        frame(&mut app, &ctx, vec![click(&during, "撤销")]);
        let after = frame(&mut app, &ctx, vec![]);
        for name in ["保留位置", "添加", "设置"] {
            assert_eq!(
                position(&before, name),
                position(&during, name),
                "{theme} {name} moved on delete"
            );
            assert_eq!(
                position(&before, name),
                position(&after, name),
                "{theme} {name} moved on undo"
            );
        }
    }
}

#[test]
fn mouse_clicks_keep_focus_without_a_keyboard_ring_then_tab_shows_one() {
    let dir = tempfile::tempdir().unwrap();
    std::fs::write(
        dir.path().join("items.json"),
        r#"[{"id":"r1","title":"核对配色","done":false}]"#,
    )
    .unwrap();
    let mut app = Desktop::open(dir.path(), false).unwrap();
    let ctx = egui::Context::default();
    ctx.enable_accesskit();
    frame(&mut app, &ctx, vec![]);
    let tree = frame(&mut app, &ctx, vec![]);
    let bounds = tree
        .nodes
        .iter()
        .find(|(_, n)| n.label() == Some("核对配色"))
        .unwrap()
        .1
        .bounds()
        .unwrap();
    let pos = egui::pos2(
        (bounds.x0 + bounds.x1) as f32 * 0.5,
        (bounds.y0 + bounds.y1) as f32 * 0.5,
    );
    for pressed in [true, false] {
        frame(
            &mut app,
            &ctx,
            vec![
                Event::PointerMoved(pos),
                Event::PointerButton {
                    pos,
                    pressed,
                    button: egui::PointerButton::Primary,
                    modifiers: Modifiers::NONE,
                },
            ],
        );
    }
    let has_ring = |output: &egui::FullOutput| {
        output.shapes.iter().any(|s|
        matches!(&s.shape,egui::Shape::Rect(r) if r.stroke_kind==egui::StrokeKind::Outside && r.stroke.width>=1.5))
    };
    let mouse = paint(&mut app, &ctx, vec![]);
    assert_eq!(
        focused_label(mouse.platform_output.accesskit_update.as_ref().unwrap()),
        Some("核对配色")
    );
    assert!(
        !has_ring(&mouse),
        "Pointer clicks should not leave a keyboard outline"
    );
    frame(&mut app, &ctx, vec![press(Key::Tab)]);
    let keyboard = paint(&mut app, &ctx, vec![]);
    assert_eq!(
        focused_label(keyboard.platform_output.accesskit_update.as_ref().unwrap()),
        Some("编辑 核对配色")
    );
    assert!(
        has_ring(&keyboard),
        "Tab must restore a visible focus indicator"
    );
    let hovered = paint(
        &mut app,
        &ctx,
        vec![Event::PointerMoved(pos + egui::vec2(1.0, 0.0))],
    );
    assert!(
        has_ring(&hovered),
        "A mouse drift cannot cancel keyboard focus"
    );
}

#[test]
fn arrows_keep_the_column_and_f2_returns_to_the_original_cell() {
    let dir = tempfile::tempdir().unwrap();
    std::fs::write(
        dir.path().join("items.json"),
        r#"[{"id":"a","title":"第一项","done":false},{"id":"b","title":"第二项","done":true}]"#,
    )
    .unwrap();
    let mut app = Desktop::open(dir.path(), false).unwrap();
    let ctx = egui::Context::default();
    ctx.enable_accesskit();
    frame(&mut app, &ctx, vec![]);
    let mut step = |key| {
        frame(&mut app, &ctx, vec![press(key)]);
        frame(&mut app, &ctx, vec![]);
        frame(&mut app, &ctx, vec![])
    };
    use Key::*;
    for (key, label) in [
        (ArrowDown, "第一项"),
        (ArrowUp, "第一项"),
        (ArrowDown, "第二项"),
        (ArrowDown, "第二项"),
        (F2, "事项名称"),
        (ArrowUp, "事项名称"),
        (Escape, "第二项"),
        (Tab, "编辑 第二项"),
        (ArrowUp, "编辑 第一项"),
        (Tab, "删除 第一项"),
        (ArrowDown, "删除 第二项"),
    ] {
        let tree = step(key);
        assert_eq!(focused_label(&tree), Some(label), "{key:?}");
    }
    let list = serein_native_lab::Workspace::open(dir.path()).unwrap();
    assert_eq!(list.items().len(), 2);
    assert!(list.items()[1].done);
}

#[test]
fn long_titles_end_in_an_ellipsis_and_keep_the_full_accessible_name() {
    let dir = tempfile::tempdir().unwrap();
    let title = "确认新版桌面体验".repeat(10);
    let list = serde_json::json!([{"id":"long","title":title,"done":true}]);
    std::fs::write(dir.path().join("items.json"), list.to_string()).unwrap();
    let mut app = Desktop::open(dir.path(), false).unwrap();
    let ctx = egui::Context::default();
    ctx.enable_accesskit();
    frame(&mut app, &ctx, vec![]);
    let output = paint(&mut app, &ctx, vec![]);
    let tree = output.platform_output.accesskit_update.unwrap();
    let label = tree
        .nodes
        .iter()
        .find(|(_, n)| n.label() == Some(&title) && n.role() == Role::CheckBox)
        .unwrap();
    let text = output
        .shapes
        .iter()
        .find_map(|s| match &s.shape {
            egui::Shape::Text(t) if t.galley.text() == title => Some(t),
            _ => None,
        })
        .unwrap();
    assert!(text.galley.elided);
    assert_eq!(text.galley.rows.len(), 1);
    assert!(text.pos.x + text.galley.size().x <= label.1.bounds().unwrap().x1 as f32 + 0.5);
}

#[test]
fn preset_cards_name_the_density_and_expose_the_saved_selection() {
    use egui::accesskit::Toggled;
    let dir = tempfile::tempdir().unwrap();
    let mut app = Desktop::open(dir.path(), false).unwrap();
    let ctx = egui::Context::default();
    ctx.enable_accesskit();
    let home = frame(&mut app, &ctx, vec![]);
    frame(&mut app, &ctx, vec![click(&home, "设置")]);
    let settings = frame(&mut app, &ctx, vec![]);
    let selected = |tree: &TreeUpdate, label: &str| {
        tree.nodes
            .iter()
            .find(|(_, n)| n.role() == Role::RadioButton && n.label() == Some(label))
            .unwrap_or_else(|| panic!("Missing choice {label}"))
            .1
            .toggled()
            == Some(Toggled::True)
    };
    assert!(selected(&settings, "落日 · 标准"));
    assert!(!selected(&settings, "海洋 · 紧凑"));
    frame(&mut app, &ctx, vec![click(&settings, "海洋 · 紧凑")]);
    let ocean = frame(&mut app, &ctx, vec![]);
    assert!(!selected(&ocean, "落日 · 标准"));
    assert!(selected(&ocean, "海洋 · 紧凑"));
    assert_eq!(focused_label(&ocean), Some("海洋 · 紧凑"));
    let list = serein_native_lab::Workspace::open(dir.path()).unwrap();
    assert_eq!(list.appearance(false, false).theme, "ocean");
}

#[test]
fn discard_dialog_keeps_the_action_row_close_to_its_bottom_edge() {
    let dir = tempfile::tempdir().unwrap();
    let mut app = Desktop::open(dir.path(), false).unwrap();
    let ctx = egui::Context::default();
    ctx.enable_accesskit();
    ctx.all_styles_mut(|style| style.animation_time = 0.0);
    frame(&mut app, &ctx, vec![]);
    for events in [
        vec![press(Key::Enter)],
        vec![Event::Text("草稿".into())],
        vec![press(Key::Escape)],
    ] {
        frame(&mut app, &ctx, events);
        frame(&mut app, &ctx, vec![]);
        frame(&mut app, &ctx, vec![]);
    }
    let output = paint(&mut app, &ctx, vec![]);
    let tree = output.platform_output.accesskit_update.unwrap();
    let keep = tree
        .nodes
        .iter()
        .find(|(_, n)| n.label() == Some("继续编辑"))
        .expect("Keep editing")
        .1
        .bounds()
        .expect("Button bounds");
    let dialog = output
        .shapes
        .iter()
        .flat_map(|s| match &s.shape {
            egui::Shape::Vec(children) => children.as_slice(),
            single => std::slice::from_ref(single),
        })
        .find_map(|shape| match shape {
            egui::Shape::Rect(r)
                if r.rect.width() > 360.0 && r.rect.width() < 420.0 && r.stroke.width > 0.0 =>
            {
                Some(r.rect)
            }
            _ => None,
        })
        .expect("Visible modal frame");
    let gap = dialog.bottom() - keep.y1 as f32;
    assert!(
        (14.0..=23.0).contains(&gap),
        "Unexpected gap under actions: {gap}, {dialog:?}, {keep:?}"
    );
    assert_eq!(focused_label(&tree), Some("继续编辑"));
}

#[test]
fn f2_replaces_the_name_once_and_discard_preserves_the_new_draft() {
    let dir = tempfile::tempdir().unwrap();
    std::fs::write(
        dir.path().join("items.json"),
        r#"[{"id":"r1","title":"原始事项","done":false}]"#,
    )
    .unwrap();
    let mut app = Desktop::open(dir.path(), false).unwrap();
    let ctx = egui::Context::default();
    ctx.enable_accesskit();
    frame(&mut app, &ctx, vec![]);
    for events in [
        vec![press(Key::ArrowDown), press(Key::F2)],
        vec![Event::Text("新名称".into())],
        vec![press(Key::Escape)],
        vec![press(Key::Escape)],
        vec![Event::Text(" A".into())],
        vec![press(Key::Enter)],
    ] {
        frame(&mut app, &ctx, events);
        frame(&mut app, &ctx, vec![]);
        frame(&mut app, &ctx, vec![]);
    }
    let list = serein_native_lab::Workspace::open(dir.path()).unwrap();
    assert_eq!(list.items()[0].title, "新名称 A");
    assert_eq!(
        focused_label(&frame(&mut app, &ctx, vec![])),
        Some("新名称 A")
    );
}

#[test]
fn window_icon_uses_the_active_preset_and_is_only_sent_when_it_changes() {
    let dir = tempfile::tempdir().unwrap();
    let mut app = Desktop::open(dir.path(), false).unwrap();
    let ctx = egui::Context::default();
    ctx.enable_accesskit();
    let icon = |frame: &egui::FullOutput| {
        frame.viewport_output[&egui::ViewportId::ROOT]
            .commands
            .iter()
            .find_map(|command| match command {
                egui::ViewportCommand::Icon(Some(icon)) => Some(icon.clone()),
                _ => None,
            })
    };
    let initial_accent = serein_native_lab::Workspace::open(dir.path())
        .unwrap()
        .appearance(false, false)
        .accent;
    let mut initial = ctx.run_ui(RawInput::default(), |ui| app.show(ui));
    let sunset = icon(&initial).expect("Native window icon");
    let texture = initial
        .textures_delta
        .set
        .iter()
        .flat_map(|(_, deltas)| deltas.iter())
        .find_map(|delta| {
            let egui::ImageData::Color(image) = &delta.image;
            (image.resolution() == [sunset.width as usize, sunset.height as usize])
                .then_some(image.pixels()[0])
        });
    initial.textures_delta.clear();
    assert_eq!(
        texture.expect("Appearance texture matches native icon"),
        egui::Color32::TRANSPARENT,
        "No additive square at rounded corners"
    );
    assert_eq!(sunset.rgba[3], 0);
    assert_eq!(sunset.width, sunset.height);
    let home = paint(&mut app, &ctx, vec![]);
    assert!(icon(&home).is_none());
    frame(
        &mut app,
        &ctx,
        vec![click(
            &home.platform_output.accesskit_update.unwrap(),
            "设置",
        )],
    );
    let settings = frame(&mut app, &ctx, vec![]);
    frame(&mut app, &ctx, vec![click(&settings, "海洋 · 紧凑")]);
    let ocean = icon(&paint(&mut app, &ctx, vec![])).expect("Updated window icon");
    assert_ne!(sunset.rgba, ocean.rgba);
    for (icon, accent) in [
        (sunset, initial_accent),
        (
            ocean,
            serein_native_lab::Workspace::open(dir.path())
                .unwrap()
                .appearance(false, false)
                .accent,
        ),
    ] {
        assert!(
            icon.rgba
                .chunks_exact(4)
                .any(|px| px == accent.to_be_bytes())
        );
    }
}

#[test]
fn list_and_settings_have_one_clear_page_title_below_the_native_caption() {
    let dir = tempfile::tempdir().unwrap();
    let mut app = Desktop::open(dir.path(), false).unwrap();
    let ctx = egui::Context::default();
    ctx.enable_accesskit();
    let mut output = paint(&mut app, &ctx, vec![]);
    for heading in ["清单", "外观"] {
        let labels = output
            .shapes
            .iter()
            .filter_map(|s| match &s.shape {
                egui::Shape::Text(t) => Some((
                    t.galley.text(),
                    t.galley.job.sections[0].format.font_id.size,
                )),
                _ => None,
            })
            .collect::<Vec<_>>();
        assert!(
            !labels.iter().any(|(s, _)| *s == "拾光"),
            "The title bar already names the app"
        );
        let titles: Vec<_> = labels
            .iter()
            .filter(|(_, size)| *size >= 22.0)
            .map(|(s, _)| *s)
            .collect();
        assert_eq!(titles, [heading]);
        if heading == "清单" {
            let settings = click(
                output.platform_output.accesskit_update.as_ref().unwrap(),
                "设置",
            );
            frame(&mut app, &ctx, vec![settings]);
            output = paint(&mut app, &ctx, vec![]);
        }
    }
}

#[test]
fn the_app_uses_distinct_type_for_titles_body_and_secondary_text() {
    let dir = tempfile::tempdir().unwrap();
    std::fs::write(
        dir.path().join("items.json"),
        r#"[{"id":"a","title":"复核 Serein 12:45","done":false}]"#,
    )
    .unwrap();
    let mut app = Desktop::open(dir.path(), false).unwrap();
    let ctx = egui::Context::default();
    app.configure(&ctx);
    let home = paint(&mut app, &ctx, vec![]);
    let font = |label: &str| {
        home.shapes
            .iter()
            .find_map(|s| match &s.shape {
                egui::Shape::Text(t) if t.galley.text().starts_with(label) => {
                    Some(t.galley.job.sections[0].format.font_id.clone())
                }
                _ => None,
            })
            .unwrap_or_else(|| panic!("No text for {label}"))
    };
    let title = font("清单");
    let body = font("复核 Serein");
    let count = font("1 待办");
    assert_ne!(title.family, body.family);
    assert_eq!([title.size, body.size, count.size], [27.0, 14.0, 13.0]);
}

#[test]
fn completing_a_row_animates_only_the_paint_and_respects_reduced_motion() {
    for reduced in [false, true] {
        let dir = tempfile::tempdir().unwrap();
        std::fs::write(
            dir.path().join("items.json"),
            r#"[{"id":"a","title":"归档本周所有设计记录","done":false}]"#,
        )
        .unwrap();
        let mut app = Desktop::open(dir.path(), false).unwrap();
        let ctx = egui::Context::default();
        ctx.enable_accesskit();
        if reduced {
            ctx.all_styles_mut(|s| s.animation_time = 0.0);
        }
        let mut render = |t, events| paint_at(&mut app, &ctx, events, Some(t));
        let measure = |out: &egui::FullOutput| {
            let label = out
                .shapes
                .iter()
                .find_map(|s| match &s.shape {
                    egui::Shape::Text(t) if t.galley.text() == "归档本周所有设计记录" => {
                        Some(t)
                    }
                    _ => None,
                })
                .unwrap();
            let start = label.pos + egui::vec2(0.0, label.galley.size().y / 2.0);
            let length = out
                .shapes
                .iter()
                .find_map(|s| match &s.shape {
                    egui::Shape::LineSegment { points, .. }
                        if (points[0] - start).length() < 1.0
                            && (points[1].y - start.y).abs() < 1.0 =>
                    {
                        Some(points[1].x - points[0].x)
                    }
                    _ => None,
                })
                .unwrap_or(0.0);
            (label.pos, length)
        };
        let before = render(0.0, vec![]);
        let activate = click(
            before.platform_output.accesskit_update.as_ref().unwrap(),
            "归档本周所有设计记录",
        );
        render(1.0, vec![activate]);
        let first = render(1.01, vec![]);
        let middle = render(1.06, vec![]);
        let near = render(1.17, vec![]);
        let last = render(1.21, vec![]);
        let (origin, zero) = measure(&before);
        let (_, start) = measure(&first);
        let (pos, part) = measure(&middle);
        let (end, full) = measure(&last);
        assert_eq!(zero, 0.0);
        assert_eq!((origin, origin), (pos, end));
        assert!(full > 0.0);
        // A fully opaque outline behind the expanding disk would snap off on the last frame.
        let edge_alpha = near
            .shapes
            .iter()
            .filter_map(|s| match &s.shape {
                egui::Shape::Circle(c) if (c.center.y - origin.y).abs() < 16.0 => {
                    Some(c.stroke.color.a())
                }
                _ => None,
            })
            .max()
            .unwrap_or_default();
        assert!(
            edge_alpha < 16,
            "Completion ring still opaque at 160 ms: {edge_alpha}"
        );
        if reduced {
            assert_eq!((start, part), (full, full));
        } else {
            assert!(
                start < part && part < full,
                "Expected an intermediate strike: {start} {part} {full}"
            );
        }
    }
}

#[test]
fn pointer_feedback_reverses_without_jumping_or_moving_the_add_target() {
    let dir = tempfile::tempdir().unwrap();
    let mut app = Desktop::open(dir.path(), false).unwrap();
    let ctx = egui::Context::default();
    ctx.enable_accesskit();
    let mut render = |t, ev| paint_at(&mut app, &ctx, ev, Some(t));
    let home = render(0.0, vec![]);
    let bounds = |out: &egui::FullOutput| {
        out.platform_output
            .accesskit_update
            .as_ref()
            .unwrap()
            .nodes
            .iter()
            .find(|(_, n)| n.role() == Role::Button && n.label() == Some("添加"))
            .unwrap()
            .1
            .bounds()
            .unwrap()
    };
    let target = bounds(&home);
    let mid = egui::pos2(
        (target.x0 + target.x1) as f32 / 2.0,
        (target.y0 + target.y1) as f32 / 2.0,
    );
    let face = |out: &egui::FullOutput| {
        assert_eq!(bounds(out), target);
        out.shapes
            .iter()
            .find_map(|s| match &s.shape {
                egui::Shape::Rect(r) if r.rect.center().distance(mid) < 1.0 => {
                    Some((r.rect.width(), r.fill))
                }
                _ => None,
            })
            .unwrap()
    };
    let rest = face(&home);
    render(1.0, vec![Event::PointerMoved(mid)]);
    let part = face(&render(1.03, vec![]));
    let reverse = face(&render(
        1.03,
        vec![Event::PointerMoved(egui::pos2(1.0, 1.0))],
    ));
    assert_ne!(part, rest);
    assert_eq!(part, reverse);
    assert_eq!(face(&render(1.3, vec![])), rest);
    render(1.4, vec![Event::PointerMoved(mid)]);
    let open = click(
        home.platform_output.accesskit_update.as_ref().unwrap(),
        "设置",
    );
    render(1.6, vec![open]);
    render(1.7, vec![Event::PointerMoved(egui::pos2(1.0, 1.0))]);
    render(1.8, vec![press(Key::Escape)]);
    assert_eq!(
        face(&render(1.9, vec![])),
        rest,
        "Hidden buttons must not replay their former hover on return"
    );
    render(
        2.0,
        vec![
            Event::PointerMoved(mid),
            Event::PointerButton {
                pos: mid,
                pressed: true,
                button: egui::PointerButton::Primary,
                modifiers: Modifiers::NONE,
            },
        ],
    );
    let down = face(&render(2.1, vec![]));
    assert!(down.0 < rest.0);
}
