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
    assert!(shows(&mut s, "按文件名排序"));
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

#[test]
fn accessible_asset_toggles_preserve_other_files_and_remove_only_checked_items() {
    let mut s = open();
    for (target, expected, count) in [
        ("角标.png", false, "已选 1 项"),
        ("落霞.svg", true, "已选 2 项"),
        ("落霞.svg", false, "已选 1 项"),
    ] {
        s.click(target);
        assert!(
            s.selected("角标.png"),
            "toggling {target} lost the first file"
        );
        assert_eq!(s.selected("落霞.svg"), expected);
        assert!(!s.selected("旧字标.svg"));
        assert!(shows(&mut s, count));
    }
    s.click("移出素材库");
    assert!(shows(&mut s, "共 6 项"));
    assert!(!shows(&mut s, "角标.png") && shows(&mut s, "落霞.svg"));
    s.click("撤销移出");
    assert!(shows(&mut s, "共 7 项") && shows(&mut s, "角标.png"));
}

#[test]
fn page_selection_targets_and_cancel_are_observable() {
    let mut s = open();
    s.click("角标.png");
    assert!(s.selected("角标.png"));
    assert!(shows(&mut s, "已选 1 项"));
    s.click("更多操作");
    s.tree();
    s.click("全选本页");
    s.tree();
    assert!(shows(&mut s, "已选 3 项"));
    s.focus_on("旧字标.svg");
    key_press(&mut s, Key::Space);
    assert!(!s.selected("旧字标.svg"));
    assert!(s.selected("角标.png") && s.selected("落霞.svg"));
    let out = s.click("复制名称");
    assert!(
        out.commands
            .iter()
            .any(|c| matches!(c,egui::OutputCommand::CopyText(s) if s=="角标.png\n落霞.svg"))
    );
    s.click("取消选择");
    assert!(!s.selected("落霞.svg"));
    s.click("角标.png");
    s.click("图标");
    s.click("品牌");
    assert!(!s.selected("角标.png"));
}

#[test]
fn selection_keys_keep_scope_and_escape_closes_the_menu_first() {
    fn chord(s: &mut Screen, key: Key, modifiers: Modifiers) {
        for pressed in [true, false] {
            s.paint(vec![Event::Key {
                key,
                pressed,
                physical_key: None,
                repeat: false,
                modifiers,
            }]);
        }
        s.tree();
    }
    let mut s = open();
    s.size = Some(egui::vec2(900., 680.));
    s.tree();
    s.click("角标.png");
    s.focus_on("角标.png");
    chord(&mut s, Key::ArrowDown, Modifiers::SHIFT);
    assert!(s.selected("旧字标.svg") && s.selected("角标.png"));
    chord(&mut s, Key::F10, Modifiers::SHIFT);
    assert!(shows(&mut s, "全选本页"));
    key_press(&mut s, Key::Escape);
    assert!(!shows(&mut s, "全选本页"));
    assert!(s.selected("角标.png") && s.selected("旧字标.svg"));
    key_press(&mut s, Key::Escape);
    assert!(!s.selected("角标.png"));
    chord(&mut s, Key::A, Modifiers::CTRL | Modifiers::COMMAND);
    assert!(shows(&mut s, "已选 3 项"));
    s.click("下一页");
    s.tree();
    assert!(!shows(&mut s, "已选 3 项"));
    s.click("第 1 页");
    assert!(!s.selected("角标.png"));
}

#[test]
fn pointer_selection_and_context_share_the_same_target_set() {
    use egui::PointerButton::{Primary, Secondary};
    let mut s = open();
    let click = |s: &mut Screen, label: &str, button, modifiers| {
        let r = s
            .tree()
            .nodes
            .iter()
            .find(|(_, n)| n.label() == Some(label) && n.role() == egui::accesskit::Role::CheckBox)
            .and_then(|(_, n)| n.bounds())
            .unwrap();
        let pos = egui::pos2((r.x0 + 60.) as f32, ((r.y0 + r.y1) * 0.5) as f32);
        s.paint(vec![Event::PointerMoved(pos)]);
        for pressed in [true, false] {
            s.paint(vec![Event::PointerButton {
                pos,
                button,
                pressed,
                modifiers,
            }]);
        }
        s.tree();
    };
    click(&mut s, "角标.png", Primary, Modifiers::NONE);
    click(&mut s, "落霞.svg", Primary, Modifiers::SHIFT);
    assert!(shows(&mut s, "已选 3 项"));
    click(
        &mut s,
        "旧字标.svg",
        Primary,
        Modifiers::CTRL | Modifiers::COMMAND,
    );
    assert!(shows(&mut s, "已选 2 项"));
    click(&mut s, "角标.png", Secondary, Modifiers::NONE);
    assert!(shows(&mut s, "全选本页") && shows(&mut s, "已选 2 项"));
    key_press(&mut s, Key::Escape);
    click(&mut s, "旧字标.svg", Secondary, Modifiers::NONE);
    assert!(shows(&mut s, "全选本页") && shows(&mut s, "已选 1 项"));
    assert!(s.selected("旧字标.svg"));
    key_press(&mut s, Key::Escape);
    s.replace("更新不早于", "08:00");
    key_press(&mut s, Key::Enter);
    assert!(!s.selected("旧字标.svg"));
}

#[test]
fn rename_validates_ime_and_restores_focus() {
    let mut s = open();
    s.focus_on("角标.png");
    key_press(&mut s, Key::F2);
    s.replace("新文件名", "旧字标.svg");
    key_press(&mut s, Key::Enter);
    assert!(shows(&mut s, "此目录已有同名文件"));
    assert!(
        s.tree()
            .nodes
            .iter()
            .any(|(_, n)| n.label() == Some("新文件名") && n.value() == Some("旧字标.svg"))
    );
    key_press(&mut s, Key::Escape);
    let tree = s.tree();
    assert!(
        tree.nodes
            .iter()
            .any(|(id, n)| *id == tree.focus && n.label() == Some("角标.png"))
    );
    assert!(s.selected("角标.png"));
    s.click("重命名");
    s.replace("新文件名", "新");
    s.paint(vec![Event::Ime(egui::ImeEvent::Preedit {
        text: "biao".into(),
        active_range_chars: None,
    })]);
    s.paint(vec![
        Event::Ime(egui::ImeEvent::Commit("标".into())),
        Event::Key {
            key: Key::Enter,
            physical_key: None,
            pressed: true,
            repeat: false,
            modifiers: Modifiers::NONE,
        },
    ]);
    assert!(shows(&mut s, "新文件名"));
    s.replace("新文件名", "新标.png");
    s.click("落霞.svg");
    assert!(s.selected("落霞.svg"));
    assert!(shows(&mut s, "新标.png"));
    assert!(!shows(&mut s, "角标.png"));
}
#[test]
fn removal_undo_restores_exact_order_and_last_page() {
    let mut s = open();
    s.click("更多操作");
    s.tree();
    s.click("全选本页");
    s.tree();
    s.focus_on("旧字标.svg");
    key_press(&mut s, Key::Space);
    s.click("移出素材库");
    assert!(shows(&mut s, "已移出 2 项"));
    assert!(!shows(&mut s, "角标.png") && !shows(&mut s, "落霞.svg"));
    s.click("收起提示");
    s.click("按更新时间排序");
    s.click("更多操作");
    s.tree();
    s.click("撤销移出");
    let mut visible: Vec<_> = s
        .tree()
        .nodes
        .iter()
        .filter(|(_, n)| n.role() == egui::accesskit::Role::CheckBox)
        .map(|(_, n)| (n.bounds().unwrap().y0, n.label().unwrap().to_owned()))
        .collect();
    visible.sort_by(|a, b| a.0.total_cmp(&b.0));
    let names = visible
        .into_iter()
        .map(|(_, name)| name)
        .collect::<Vec<_>>();
    assert_eq!(names, ["角标.png", "旧字标.svg", "落霞.svg"]);
    s.click("第 3 页");
    s.click("说明.txt");
    s.click("移出素材库");
    assert!(shows(&mut s, "共 6 项"));
    s.click("撤销移出");
    assert!(shows(&mut s, "说明.txt"));
}
#[test]
fn reorder_buttons_and_drag_change_visible_positions() {
    let mut s = open();
    s.size = Some(egui::vec2(1160., 1080.));
    s.click("基础组件");
    s.tree();
    s.tree();
    assert!(shows(&mut s, "第 1 位，封面"));
    s.click("下移 封面");
    assert!(shows(&mut s, "第 2 位，封面"));
    s.focus_on("上移 封面");
    key_press(&mut s, Key::Enter);
    assert!(shows(&mut s, "第 1 位，封面"));
    let tree = s.tree();
    let point = |label: &str| {
        let r = tree
            .nodes
            .iter()
            .find(|(_, n)| n.label() == Some(label))
            .and_then(|(_, n)| n.bounds())
            .unwrap();
        egui::pos2((r.x0 + 18.) as f32, ((r.y0 + r.y1) * 0.5) as f32)
    };
    let start = point("第 1 位，封面");
    let end = point("第 3 位，附录");
    let button = |pos, pressed| Event::PointerButton {
        pos,
        button: egui::PointerButton::Primary,
        pressed,
        modifiers: Modifiers::NONE,
    };
    s.paint(vec![Event::PointerMoved(start)]);
    s.paint(vec![button(start, true)]);
    s.paint(vec![Event::PointerMoved(end)]);
    s.paint(vec![button(end, false)]);
    assert!(shows(&mut s, "第 3 位，封面"));
    s.click("撤销排序");
    assert!(shows(&mut s, "第 1 位，封面"));
}
#[test]
fn header_sort_precedes_paging_and_resets() {
    let mut s = open();
    s.click("按大小排序");
    assert!(shows(&mut s, "说明.txt"));
    assert!(!shows(&mut s, "角标.png"));
    s.click("按大小排序");
    assert!(shows(&mut s, "启动画面.png"));
    s.click("按大小排序");
    assert!(shows(&mut s, "角标.png"));
    s.click("按更新时间排序");
    s.click("按更新时间排序");
    assert!(shows(&mut s, "说明.txt"));
    s.click("按文件名排序");
    assert!(shows(&mut s, "按文件名排序"));
}

#[test]
fn pointer_target_survives_rename_resort() {
    let mut s = open();
    s.click("按文件名排序");
    s.focus_on("启动画面.png");
    key_press(&mut s, Key::F2);
    s.replace("新文件名", "高山.png");
    let tree = s.tree();
    let rect = tree
        .nodes
        .iter()
        .find(|(_, n)| n.label() == Some("托盘.png"))
        .unwrap()
        .1
        .bounds()
        .unwrap();
    let pos = egui::pos2(rect.x0 as f32 + 20., ((rect.y0 + rect.y1) / 2.) as f32);
    s.paint(vec![Event::PointerMoved(pos)]);
    for pressed in [true, false] {
        s.paint(vec![Event::PointerButton {
            pos,
            pressed,
            button: egui::PointerButton::Primary,
            modifiers: Modifiers::NONE,
        }]);
    }
    assert!(s.selected("托盘.png"));
    assert!(!s.selected("旧字标.svg"));
    assert!(!shows(&mut s, "新文件名"));
}

#[test]
fn removal_focus_tracks_the_visual_slot_including_empty_results() {
    let mut s = open();
    let focused = |s: &mut Screen, label: &str| {
        s.tree();
        let tree = s.tree();
        assert!(
            tree.nodes
                .iter()
                .any(|(id, node)| *id == tree.focus && node.label() == Some(label)),
            "expected focus on {label}"
        );
    };
    let remove = |s: &mut Screen, name: &str, next: &str| {
        s.focus_on(name);
        key_press(s, Key::Space);
        s.click("移出素材库");
        focused(s, next);
        s.click("撤销移出");
        focused(s, name);
    };
    remove(&mut s, "角标.png", "旧字标.svg");
    remove(&mut s, "旧字标.svg", "落霞.svg");
    s.click("第 3 页");
    remove(&mut s, "说明.txt", "托盘.png");
    s.replace("更新不早于", "17:00");
    key_press(&mut s, Key::Enter);
    assert!(shows(&mut s, "共 1 项"));
    remove(&mut s, "说明.txt", "撤销移出");
}

#[test]
fn undo_history_reserves_names_and_preserves_later_edits() {
    let mut s = open();
    for label in ["角标.png", "旧字标.svg"] {
        s.focus_on(label);
        key_press(&mut s, Key::Space);
        s.click("移出素材库");
        s.tree();
    }
    assert!(shows(&mut s, "共 5 项"));
    s.focus_on("落霞.svg");
    key_press(&mut s, Key::F2);
    s.replace("新文件名", "角标.png");
    key_press(&mut s, Key::Enter);
    assert!(shows(&mut s, "此目录已有同名文件"));
    s.replace("新文件名", "晨光.svg");
    key_press(&mut s, Key::Enter);
    key_press(&mut s, Key::Escape);
    s.click("撤销移出");
    assert!(shows(&mut s, "共 6 项"));
    assert!(shows(&mut s, "还可恢复「角标.png」"));
    assert!(shows(&mut s, "旧字标.svg"));
    assert!(!shows(&mut s, "角标.png"));
    s.click("撤销移出");
    assert!(shows(&mut s, "共 7 项"));
    assert!(shows(&mut s, "角标.png") && shows(&mut s, "晨光.svg"));
    assert!(!shows(&mut s, "撤销移出"));
}

#[test]
fn undo_other_brand_names_the_destination_and_keeps_the_current_folder() {
    let mut s = open();
    s.click("角标.png");
    s.click("移出素材库");
    s.click("归档");
    for key in [Key::ArrowRight, Key::ArrowRight, Key::Enter] {
        key_press(&mut s, key);
    }
    assert!(shows(&mut s, "旧版标识.svg"));
    assert!(shows(&mut s, "恢复至 Serein / 品牌"));
    s.click("撤销移出");
    assert!(shows(&mut s, "已恢复至 Serein / 品牌"));
    assert!(shows(&mut s, "旧版标识.svg"));
    assert!(!shows(&mut s, "角标.png"));
    let tree = s.tree();
    assert!(
        tree.nodes
            .iter()
            .any(|(id, n)| *id == tree.focus && n.label() == Some("更多操作"))
    );
    // The tree contains two identically labelled Brand rows. Navigate from
    // the adjacent Icons node to address the original folder unambiguously.
    s.click("图标");
    assert!(shows(&mut s, "文件夹.svg"));
    assert!(!shows(&mut s, "已恢复至 Serein / 品牌"));
    key_press(&mut s, Key::ArrowUp);
    key_press(&mut s, Key::Enter);
    assert!(shows(&mut s, "角标.png"));
}

#[test]
fn undo_honors_a_filter_applied_after_removal() {
    let mut s = open();
    for file in ["角标.png", "落霞.svg"] {
        s.focus_on(file);
        key_press(&mut s, Key::Space);
    }
    s.click("移出素材库");
    assert!(shows(&mut s, "共 5 项"));
    s.replace("更新不早于", "09:30");
    key_press(&mut s, Key::Enter);
    s.click("撤销移出");
    assert!(shows(&mut s, "共 5 项"));
    assert!(!shows(&mut s, "角标.png"));
    let tree = s.tree();
    assert!(
        tree.nodes
            .iter()
            .any(|(id, n)| *id == tree.focus && n.label() == Some("落霞.svg"))
    );
    s.click("清除筛选");
    assert!(shows(&mut s, "共 7 项"));
    s.focus_on("角标.png");
    key_press(&mut s, Key::Space);
    s.click("移出素材库");
    s.replace("更新不早于", "23:59");
    key_press(&mut s, Key::Enter);
    s.click("撤销移出");
    assert!(shows(&mut s, "已恢复，不符合当前筛选"));
    assert!(!shows(&mut s, "角标.png"));
    s.click("清除筛选");
    assert!(shows(&mut s, "共 7 项"));
}
