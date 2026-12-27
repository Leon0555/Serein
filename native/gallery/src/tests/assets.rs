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

fn key(s: &mut Screen, key: Key) {
    for pressed in [true, false] {
        s.paint(vec![Event::Key {
            key,
            physical_key: None,
            pressed,
            repeat: false,
            modifiers: Modifiers::NONE,
        }]);
    }
}

#[test]
fn assets_keyboard_opens_the_other_brand_directory() {
    let mut s = open();
    assert!(shows(&mut s, "角标.png"));
    s.click("归档");
    key(&mut s, Key::ArrowRight);
    key(&mut s, Key::ArrowRight);
    key(&mut s, Key::Enter);
    assert!(shows(&mut s, "旧版标识.svg"));
    assert!(!shows(&mut s, "角标.png"));
    for _ in 0..4 {
        key(&mut s, Key::ArrowUp);
    }
    key(&mut s, Key::Enter);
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
    key(&mut s, Key::Escape);
    let restored = s.tree();
    assert!(
        restored
            .nodes
            .iter()
            .any(|(id, n)| *id == restored.focus && n.label() == Some(more))
    );
    s.click(more);
    s.tree();
    key(&mut s, Key::ArrowDown);
    key(&mut s, Key::Enter);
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
