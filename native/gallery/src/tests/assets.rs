use super::*;
use egui::{Event, Key, Modifiers};

fn open() -> Screen {
    let mut s = Screen::default();
    s.click("素材库");
    s.tree();
    s
}

fn shows(s: &mut Screen, text: &str) -> bool {
    s.tree()
        .nodes
        .iter()
        .any(|(_, n)| n.label() == Some(text) || n.value() == Some(text))
}

#[test]
fn assets_held_trigger_preserves_selection_and_commands_move_focus() {
    let mut s = open();
    for key in [Key::Enter, Key::Space] {
        s.focus_on("文件类型");
        for (pressed, repeat) in [(true, false), (true, true), (true, true), (false, false)] {
            s.paint(vec![Event::Key {
                key,
                physical_key: None,
                pressed,
                repeat,
                modifiers: Modifiers::NONE,
            }]);
        }
        assert!(shows(&mut s, "搜索文件类型"));
        assert!(shows(&mut s, "共 7 项"));
        key_press(&mut s, Key::Escape);
    }
    s.click("命令面板");
    s.tree();
    key_press(&mut s, Key::ArrowDown);
    let expected_target = s.tree();
    assert!(
        expected_target
            .nodes
            .iter()
            .any(|(_, n)| n.label() == Some("设置更新时间") && n.is_selected() == Some(true))
    );
    key_press(&mut s, Key::Enter);
    s.tree();
    let focused = |s: &mut Screen, name: &str| {
        let t = s.tree();
        t.nodes
            .iter()
            .any(|(id, n)| *id == t.focus && n.label() == Some(name))
    };
    assert!(focused(&mut s, "更新不早于"));
    s.click("命令面板");
    s.tree();
    key_press(&mut s, Key::Enter);
    s.tree();
    assert!(focused(&mut s, "搜索文件类型"));
    key_press(&mut s, Key::ArrowDown);
    key_press(&mut s, Key::Enter);
    key_press(&mut s, Key::Escape);
    assert!(shows(&mut s, "共 2 项"));
    assert!(shows(&mut s, "旧字标.svg"));
}

#[test]
fn assets_keyboard_opens_the_other_brand_directory() {
    let mut s = open();
    assert!(shows(&mut s, "角标.png"));
    s.click("归档");
    key_press(&mut s, Key::ArrowRight);
    key_press(&mut s, Key::ArrowRight);
    key_press(&mut s, Key::Enter);
    assert!(shows(&mut s, "旧版标识.svg"));
    assert!(!shows(&mut s, "角标.png"));
    for _ in 0..4 {
        key_press(&mut s, Key::ArrowUp);
    }
    key_press(&mut s, Key::Enter);
    assert!(shows(&mut s, "角标.png"));
}

#[test]
fn assets_paging_resets_on_folder_change() {
    let mut s = open();
    assert!(shows(&mut s, "落霞.svg"));
    assert!(!shows(&mut s, "启动画面.png"));
    assert!(
        s.tree()
            .nodes
            .iter()
            .any(|(_, n)| n.label() == Some("第 1 页")
                && n.aria_current() == Some(egui::accesskit::AriaCurrent::Page))
    );
    assert!(shows(&mut s, "文件名"));
    s.click("下一页");
    assert!(shows(&mut s, "启动画面.png"));
    s.click("第 3 页");
    assert!(shows(&mut s, "说明.txt"));
    assert!(
        s.tree()
            .nodes
            .iter()
            .any(|(_, n)| n.label() == Some("下一页") && n.is_disabled())
    );
    s.click("待整理");
    assert!(shows(&mut s, "此目录为空"));
    assert!(!shows(&mut s, "下一页"));
    s.click("品牌");
    assert!(shows(&mut s, "角标.png"));
}

#[test]
fn assets_ancestors_have_a_return_focus_and_preserve_identity() {
    let mut s = open();
    s.size = Some(egui::vec2(740., 540.));
    s.tree();
    let more = "显示上级目录";
    s.click(more);
    assert!(
        s.tree().nodes.iter().any(
            |(_, n)| n.role() == egui::accesskit::Role::MenuItem && n.label() == Some("Serein")
        )
    );
    key_press(&mut s, Key::Escape);
    let restored = s.tree();
    assert!(
        restored
            .nodes
            .iter()
            .any(|(id, n)| *id == restored.focus && n.label() == Some(more))
    );
    s.click(more);
    s.tree();
    key_press(&mut s, Key::ArrowDown);
    key_press(&mut s, Key::Enter);
    assert!(shows(&mut s, "此目录为空"));
    assert!(
        s.tree()
            .nodes
            .iter()
            .any(|(_, n)| n.role() == egui::accesskit::Role::TreeItem
                && n.label() == Some("Serein")
                && n.is_selected() == Some(true))
    );
}

#[test]
fn assets_narrow_tree_keeps_key_navigation_after_window_reactivation() {
    let mut s = open();
    s.size = Some(egui::vec2(740., 540.));
    s.click("显示上级目录");
    s.tree();
    key_press(&mut s, Key::ArrowDown);
    key_press(&mut s, Key::Enter);
    assert!(shows(&mut s, "此目录为空"));
    s.focus_on("归档");
    s.paint_with_focus(vec![Event::WindowFocused(false)], false);
    s.paint(vec![Event::WindowFocused(true)]);
    for label in ["归档", "品牌"] {
        key_press(&mut s, Key::ArrowRight);
        let tree = s.tree();
        assert!(
            tree.nodes.iter().any(|(id, n)| {
                *id == tree.focus
                    && n.role() == egui::accesskit::Role::TreeItem
                    && n.label() == Some(label)
            }),
            "expected focus on {label}"
        );
    }
    key_press(&mut s, Key::Enter);
    assert!(shows(&mut s, "旧版标识.svg"));
    assert!(!shows(&mut s, "角标.png"));
}

#[test]
fn assets_shortening_a_result_corrects_the_page_once() {
    use serein_native::ui::Pagination;
    let mut paging = Pagination::new(3);
    paging.go_to(3, 7);
    assert_eq!(paging.range(7), 6..7);
    assert_eq!(paging.range(4), 3..4);
    assert_eq!(paging.page(), 2);
    assert_eq!(paging.range(0), 0..0);
    assert_eq!(paging.page(), 1);
    assert_eq!(paging.range(7), 0..3);
}

#[test]
fn assets_types_keep_hidden_selections_and_restart_at_page_one() {
    let mut s = open();
    s.click("第 3 页");
    s.click("文件类型");
    s.tree();
    s.click("PNG");
    assert!(shows(&mut s, "共 3 项"));
    s.paint(vec![Event::Text("sv".into())]);
    assert!(
        !s.tree()
            .nodes
            .iter()
            .any(|(_, node)| node.label() == Some("PNG"))
    );
    s.click("SVG");
    key_press(&mut s, Key::Escape);
    let tree = s.tree();
    assert!(
        tree.nodes
            .iter()
            .any(|(id, node)| *id == tree.focus && node.label() == Some("文件类型"))
    );
    for label in ["共 5 项", "角标.png", "旧字标.svg", "落霞.svg"] {
        assert!(shows(&mut s, label), "{label}");
    }
    s.click("文件类型");
    s.tree();
    s.click("PNG");
    assert!(shows(&mut s, "共 2 项"));
    s.click("清空文件类型");
    assert!(shows(&mut s, "共 7 项"));
}

#[test]
fn assets_since_is_inclusive_and_invalid_drafts_pause_results() {
    let mut s = open();
    s.click("文件类型");
    s.tree();
    s.click("PNG");
    s.click("SVG");
    key_press(&mut s, Key::Escape);
    let field = "更新不早于";
    s.replace(field, "00:00");
    key_press(&mut s, Key::Enter);
    assert!(shows(&mut s, "共 5 项"));
    s.replace(field, "09:30");
    key_press(&mut s, Key::Tab);
    for name in ["共 3 项", "落霞.svg", "启动画面.png", "托盘.png"] {
        assert!(shows(&mut s, name), "{name}");
    }
    for invalid in ["24:00", "12:60", "09:", "19"] {
        s.replace(field, invalid);
        key_press(
            &mut s,
            if invalid == "12:60" {
                Key::Enter
            } else {
                Key::Tab
            },
        );
        assert!(s.tree().nodes.iter().any(|(_, n)| n.label() == Some(field)
            && n.value() == Some(invalid)
            && n.invalid() == Some(egui::accesskit::Invalid::True)));
        assert!(shows(&mut s, "请修正时间后查看结果"));
        assert!(!shows(&mut s, "落霞.svg"));
        s.replace(field, "23:59");
        key_press(&mut s, Key::Enter);
        assert!(shows(&mut s, "没有匹配的文件"));
        assert!(!shows(&mut s, "此目录为空"));
    }
    s.click("清空时间");
    assert!(shows(&mut s, "共 5 项"));
}

#[test]
fn assets_pick_hour_and_minute_or_cancel_draft() {
    let mut s = open();
    s.click("选择时间");
    s.tree();
    s.click("09 时");
    s.click("30 分");
    s.click("确定");
    assert!(shows(&mut s, "09:30"));
    assert!(shows(&mut s, "共 5 项"));
    s.click("选择时间");
    s.tree();
    s.click("21 时");
    key_press(&mut s, Key::Escape);
    assert!(shows(&mut s, "共 5 项"));
    s.click("选择时间");
    s.tree();
    s.click("23 时");
    s.click("59 分");
    s.click("确定");
    assert!(shows(&mut s, "没有匹配的文件"));
    s.click("清空时间");
    assert!(shows(&mut s, "共 7 项"));
}

#[test]
fn assets_commands_exclude_unavailable_actions_respect_ime_and_restore_focus() {
    let mut s = open();
    let open_menu = |s: &mut Screen| {
        let mut key = Event::Key {
            key: Key::K,
            physical_key: None,
            pressed: true,
            repeat: false,
            modifiers: Modifiers {
                ctrl: true,
                command: true,
                ..Default::default()
            },
        };
        s.paint(vec![key.clone()]);
        if let Event::Key { pressed, .. } = &mut key {
            *pressed = false;
        }
        s.paint(vec![key]);
        assert!(s.tree().nodes.iter().any(
            |(_, n)| n.role() == egui::accesskit::Role::Dialog && n.label() == Some("命令面板")
        ));
    };
    s.focus_on("文件类型");
    open_menu(&mut s);
    let offered = |s: &mut Screen| {
        s.tree().nodes.iter().any(|(_, n)| {
            n.role() == egui::accesskit::Role::ListBoxOption && n.label() == Some("清除筛选")
        })
    };
    assert!(!offered(&mut s));
    s.paint(vec![Event::Text("zzzz".into())]);
    assert!(shows(&mut s, "没有匹配的操作"));
    key_press(&mut s, Key::Escape);
    s.tree();
    let tree = s.tree();
    assert!(
        tree.nodes
            .iter()
            .any(|(id, n)| *id == tree.focus && n.label() == Some("文件类型"))
    );
    s.replace("更新不早于", "24:00");
    key_press(&mut s, Key::Enter);
    s.click("命令面板");
    s.tree();
    s.paint(vec![Event::Text("clear filters".into())]);
    assert!(offered(&mut s));
    assert!(!shows(&mut s, "设置更新时间"));
    key_press(&mut s, Key::Escape);
    s.tree();
    open_menu(&mut s);
    s.paint(vec![Event::Ime(egui::ImeEvent::Preedit {
        text: "qing".into(),
        active_range_chars: None,
    })]);
    let enter = |repeat| Event::Key {
        key: Key::Enter,
        physical_key: None,
        pressed: true,
        repeat,
        modifiers: Modifiers::NONE,
    };
    s.paint(vec![
        enter(false),
        Event::Ime(egui::ImeEvent::Commit("清除筛选".into())),
    ]);
    assert!(shows(&mut s, "搜索操作"));
    assert!(offered(&mut s));
    s.paint(vec![enter(true)]);
    assert!(shows(&mut s, "搜索操作"));
    s.paint(vec![Event::Key {
        key: Key::Enter,
        physical_key: None,
        pressed: false,
        repeat: false,
        modifiers: Modifiers::NONE,
    }]);
    key_press(&mut s, Key::Enter);
    s.tree();
    assert!(!shows(&mut s, "搜索操作"));
    for label in ["共 7 项", "角标.png", "落霞.svg"] {
        assert!(shows(&mut s, label), "{label}");
    }
}

#[test]
fn assets_footer_keeps_total_and_page_buttons_aligned() {
    let mut s = open();
    let tree = s.tree();
    let middle = |text: &str| {
        let bounds = tree
            .nodes
            .iter()
            .find(|(_, n)| n.label() == Some(text) || n.value() == Some(text))
            .and_then(|(_, n)| n.bounds())
            .unwrap();
        (bounds.y0 + bounds.y1) / 2.
    };
    let difference = (middle("共 7 项") - middle("第 1 页")).abs();
    assert!(difference < 2.0, "footer offset {difference}");
}
