use serein_native_lab::Workspace;
use std::fs;
use tempfile::tempdir;

#[test]
fn opening_the_compact_list_preserves_its_order_and_completion() {
    let profile = tempdir().unwrap();
    fs::write(
        profile.path().join("items.json"),
        r#"[{"id":"b","title":"准备项目 A","done":true},{"id":"a","title":"核对清单","done":false}]"#,
    )
    .unwrap();

    let list = Workspace::open(profile.path()).unwrap();
    let rows: Vec<_> = list
        .items()
        .iter()
        .map(|item| (item.id.as_str(), item.title.as_str(), item.done))
        .collect();
    assert_eq!(rows, [("b", "准备项目 A", true), ("a", "核对清单", false)]);
}

use serein_native_lab::{Control, Screen};

#[test]
fn adding_a_name_saves_once_at_the_top_and_survives_reopening() {
    let profile = tempdir().unwrap();
    let mut app = Workspace::open(profile.path()).unwrap();
    for title in ["初稿", "  准备项目 A  "] {
        app.activate(Control::Add);
        assert_eq!(app.screen(), Screen::Add);
        assert_eq!(app.focus(), &Control::Name);
        app.input(title);
        app.activate(Control::Save);
        assert_eq!(app.screen(), Screen::List);
        assert_eq!(app.focus(), &Control::Add);
    }
    let reopened = Workspace::open(profile.path()).unwrap();
    let items = reopened.items();
    assert_eq!(items.len(), 2);
    assert_eq!(items[0].title, "准备项目 A");
    assert!(!items[0].done);
    assert_eq!(items[1].title, "初稿");
    assert_ne!(items[0].id, items[1].id);
}

#[test]
fn an_invalid_or_duplicate_name_stays_visible_until_fixed() {
    let profile = tempdir().unwrap();
    let mut app = Workspace::open(profile.path()).unwrap();
    app.activate(Control::Add);
    let valid = format!("{}🦀", "文".repeat(78));
    let too_long = format!("{}🦀", "文".repeat(79));
    for invalid in [" \u{feff} ", too_long.as_str()] {
        app.input(invalid);
        app.activate(Control::Save);
        assert_eq!(app.error(), Some("请输入 1 至 80 个字符"));
        assert_eq!(app.draft(), invalid);
        assert_eq!(app.focus(), &Control::Name);
        assert!(app.items().is_empty());
    }
    app.input(&valid);
    assert_eq!(app.error(), None);
    app.activate(Control::Save);
    app.activate(Control::Add);
    app.input(&format!("  {valid}  "));
    app.activate(Control::Save);
    assert_eq!(app.error(), Some("已有同名事项"));
    assert_eq!(app.screen(), Screen::Add);
    assert_eq!(app.items().len(), 1);
}

use serein_native_lab::Key;

#[test]
fn candidate_selection_never_saves_or_moves_focus_then_enter_saves_once() {
    let profile = tempdir().unwrap();
    let mut app = Workspace::open(profile.path()).unwrap();
    app.key(Key::Enter);
    app.input("准备");
    app.composition(true);
    for key in [Key::Enter, Key::Space, Key::Tab, Key::Escape, Key::Settings] {
        app.key(key);
        assert_eq!(app.focus(), &Control::Name);
        assert_eq!(app.screen(), Screen::Add);
        assert!(app.items().is_empty());
    }
    app.input("准备项目 A");
    app.composition(false);
    app.key(Key::Enter);
    assert_eq!(app.screen(), Screen::List);
    assert_eq!(app.items()[0].title, "准备项目 A");
    assert_eq!(app.items().len(), 1);
}

#[test]
fn keyboard_stays_in_the_dialog_and_dirty_cancellation_defaults_to_keep_editing() {
    let profile = tempdir().unwrap();
    let mut app = Workspace::open(profile.path()).unwrap();
    app.key(Key::Settings);
    assert_eq!(app.screen(), Screen::Settings);
    app.key(Key::Escape);
    app.key(Key::New);
    app.input("仍在准备");
    app.key(Key::Settings);
    assert_eq!(app.screen(), Screen::Add);
    for (key, focus) in [
        (Key::BackTab, Control::Save),
        (Key::Tab, Control::Name),
        (Key::Tab, Control::Cancel),
    ] {
        app.key(key);
        assert_eq!(app.focus(), &focus);
    }
    app.key(Key::Space);
    assert_eq!(app.screen(), Screen::Discard);
    assert_eq!(app.focus(), &Control::Keep);
    app.key(Key::Enter);
    assert_eq!(app.draft(), "仍在准备");
    assert_eq!(app.focus(), &Control::Cancel);
    app.key(Key::Escape);
    app.key(Key::BackTab);
    assert_eq!(app.focus(), &Control::Discard);
    app.key(Key::Enter);
    assert_eq!(app.focus(), &Control::Add);
    assert_eq!(app.screen(), Screen::List);
    assert!(app.items().is_empty());
    app.key(Key::Enter);
    assert_eq!(app.draft(), "");
    app.key(Key::Escape);
    assert_eq!(app.screen(), Screen::List);
}

#[test]
fn choosing_ocean_changes_the_painted_colors_and_spacing_across_restarts() {
    let profile = tempdir().unwrap();
    let mut app = Workspace::open(profile.path()).unwrap();
    let standard = app.appearance(false, false);
    assert_eq!(
        (standard.accent, standard.row, standard.button),
        (0xc04417ff, 50, 34)
    );
    app.key(Key::Settings);
    app.activate(Control::Ocean);
    assert_eq!(app.appearance(false, false).accent, 0x1a60bdff);
    let reopened = Workspace::open(profile.path()).unwrap();
    let night = reopened.appearance(true, false);
    assert_eq!(
        (night.accent, night.row, night.button),
        (0x80b7ffff, 42, 30)
    );
    assert_eq!((night.duration_ms, night.soft_ms), (320, 176));
    let reduced = reopened.appearance(true, true);
    assert_eq!((reduced.duration_ms, reduced.soft_ms), (0, 0));
    assert_eq!(reduced.accent, 0x80b7ffff);
}

#[test]
fn local_save_failure_keeps_the_draft_and_retry_writes_one_item() {
    let profile = tempdir().unwrap();
    let mut app = Workspace::open(profile.path()).unwrap();
    let target = profile.path().join("items.json");
    // A real filesystem conflict with the destination, confined to this test.
    fs::create_dir(&target).unwrap();
    app.key(Key::New);
    app.input("保留草稿");
    app.key(Key::Enter);
    assert_eq!(app.error(), Some("本机保存失败，请重试。"));
    assert_eq!(app.screen(), Screen::Add);
    assert_eq!(app.draft(), "保留草稿");
    assert!(app.items().is_empty());

    fs::remove_dir(target).unwrap();
    app.key(Key::Enter);
    assert_eq!(app.error(), None);
    let reopened = Workspace::open(profile.path()).unwrap();
    assert_eq!(reopened.items().len(), 1);
    assert_eq!(reopened.items()[0].title, "保留草稿");
}

fn two_rows(profile: &std::path::Path) -> Workspace {
    fs::write(
        profile.join("items.json"),
        r#"[{"id":"a","title":"起草","done":false},{"id":"b","title":"复审","done":true}]"#,
    )
    .unwrap();
    Workspace::open(profile).unwrap()
}

#[test]
fn editing_a_completed_item_keeps_identity_and_returns_focus_to_its_row() {
    let profile = tempdir().unwrap();
    let mut app = two_rows(profile.path());
    let edit = Control::Edit("b".into());
    app.activate(edit.clone());
    assert_eq!(app.screen(), Screen::Edit);
    assert_eq!(app.draft(), "复审");
    app.key(Key::Escape);
    assert_eq!(app.focus(), &edit);
    app.key(Key::Enter);
    app.input("起草");
    app.key(Key::Enter);
    assert_eq!(app.error(), Some("已有同名事项"));
    app.input("  复审设计  ");
    app.key(Key::Escape);
    assert_eq!(app.focus(), &Control::Keep);
    app.key(Key::Enter);
    assert_eq!(app.screen(), Screen::Edit);
    app.key(Key::Enter);
    assert_eq!(app.focus(), &edit);
    let reopened = Workspace::open(profile.path()).unwrap();
    let item = &reopened.items()[1];
    assert_eq!(
        (&*item.id, &*item.title, item.done),
        ("b", "复审设计", true)
    );
}

#[test]
fn deleted_items_are_restored_one_at_a_time_with_identity_order_and_completion() {
    let profile = tempdir().unwrap();
    let mut app = two_rows(profile.path());
    app.activate(Control::Toggle("a".into()));
    app.activate(Control::Delete("a".into()));
    app.activate(Control::Delete("b".into()));
    assert!(app.items().is_empty());
    assert_eq!(app.undo_count(), 2);
    assert_eq!(app.focus(), &Control::Undo);
    app.key(Key::Undo);
    assert_eq!(app.items()[0].id, "b");
    app.activate(Control::Undo);
    assert_eq!(app.undo_count(), 0);
    let reopened = Workspace::open(profile.path()).unwrap();
    let rows: Vec<_> = reopened.items().iter().map(|r| (&*r.id, r.done)).collect();
    assert_eq!(rows, [("a", true), ("b", true)]);
}

#[test]
fn undo_never_overwrites_an_existing_name_and_remains_available_for_retry() {
    let profile = tempdir().unwrap();
    let mut app = two_rows(profile.path());
    app.activate(Control::Delete("a".into()));
    app.key(Key::New);
    app.input("起草");
    app.key(Key::Enter);
    app.key(Key::Undo);
    assert_eq!(app.error(), Some("已存在同名事项"));
    assert_eq!(app.items().len(), 2);
    assert_eq!(app.undo_count(), 1);
    app.activate(Control::Edit(app.items()[0].id.clone()));
    app.input("重新起草");
    app.key(Key::Enter);
    app.key(Key::Undo);
    assert_eq!(app.undo_count(), 0);
    let restored: Vec<_> = app.items().iter().map(|r| r.title.as_str()).collect();
    assert_eq!(restored, ["重新起草", "起草", "复审"]);
}
