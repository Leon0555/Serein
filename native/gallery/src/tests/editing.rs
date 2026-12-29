use super::*;
use egui::{Event, Key, Modifiers, accesskit::Role};

fn key(key: Key) -> Event {
    Event::Key {
        key,
        physical_key: None,
        pressed: true,
        repeat: false,
        modifiers: Modifiers::NONE,
    }
}
fn visible(tree: &TreeUpdate, label: &str) -> bool {
    tree.nodes
        .iter()
        .any(|(_, n)| n.label() == Some(label) && !n.is_disabled())
}
fn focused(tree: &TreeUpdate, label: &str) -> bool {
    tree.nodes
        .iter()
        .any(|(id, n)| *id == tree.focus && n.label() == Some(label))
}
fn editor() -> Screen {
    let mut s = Screen::default();
    s.click("创建与编辑");
    s.click("新建记录");
    s.tree();
    assert!(focused(&s.tree(), "名称"));
    s
}

#[test]
fn cancel_discard_resumes_the_chinese_draft_and_save_returns_to_the_trigger() {
    let mut s = editor();
    s.paint(vec![Event::Text("晚风".into())]);
    s.paint(vec![key(Key::Escape)]);
    s.tree();
    let confirm = s.tree();
    assert!(focused(&confirm, "继续编辑"));
    assert!(!visible(&confirm, "保存"));
    s.click("继续编辑");
    s.tree();
    assert!(focused(&s.tree(), "名称"));
    s.paint(vec![Event::Text("吹过".into())]);
    s.click("保存");
    s.tree();
    let done = s.tree();
    assert!(visible(&done, "晚风吹过"));
    assert!(focused(&done, "新建记录"));
    assert!(!done.nodes.iter().any(|(_, n)| n.role() == Role::Dialog));
}
fn compose(s: &mut Screen, text: &str) {
    s.paint(vec![Event::Ime(egui::ImeEvent::Preedit {
        text: text.into(),
        active_range_chars: None,
    })]);
}
#[test]
fn ime_can_cancel_and_commit_a_candidate_without_closing_or_submitting_the_editor() {
    let mut s = editor();
    compose(&mut s, "pin");
    s.paint(vec![
        key(Key::Escape),
        Event::Ime(egui::ImeEvent::Preedit {
            text: String::new(),
            active_range_chars: None,
        }),
    ]);
    assert!(focused(&s.tree(), "名称"));
    compose(&mut s, "yun");
    s.paint(vec![
        key(Key::Enter),
        Event::Ime(egui::ImeEvent::Commit("云".into())),
    ]);
    assert!(focused(&s.tree(), "名称"));
    compose(&mut s, "hai");
    s.paint(vec![
        Event::Ime(egui::ImeEvent::Commit("海".into())),
        key(Key::Enter),
    ]);
    assert!(focused(&s.tree(), "名称"));
    s.paint(vec![key(Key::Enter)]);
    s.tree();
    assert!(visible(&s.tree(), "云海"));
}

impl Screen {
    pub(super) fn focus_on(&mut self, label: &str) {
        let tree = self.tree();
        let id = tree
            .nodes
            .iter()
            .find(|(_, n)| n.label() == Some(label) && !n.is_disabled())
            .unwrap_or_else(|| panic!("missing {label}"))
            .0;
        self.paint(vec![Event::AccessKitActionRequest(ActionRequest {
            action: Action::Focus,
            target_node: id,
            target_tree: TreeId::ROOT,
            data: None,
        })]);
        assert!(focused(&self.tree(), label), "could not focus {label}");
    }
    pub(super) fn replace(&mut self, label: &str, value: &str) {
        self.focus_on(label);
        self.paint(vec![shortcut(Key::A), Event::Text(value.to_owned())]);
    }
}
fn shortcut(key: Key) -> Event {
    Event::Key {
        key,
        physical_key: None,
        pressed: true,
        repeat: false,
        modifiers: Modifiers {
            ctrl: true,
            command: true,
            ..Default::default()
        },
    }
}

#[test]
fn first_error_is_focused_and_notes_keep_line_breaks_when_reopened() {
    let mut s = editor();
    s.click("保存");
    let tree = s.tree();
    assert!(focused(&tree, "名称"));
    assert!(
        tree.nodes
            .iter()
            .any(|(_, n)| n.label() == Some("名称") && n.description() == Some("请输入名称"))
    );
    s.replace("名称", "观云");
    s.replace("预计时长", "-5");
    s.click("保存");
    assert!(focused(&s.tree(), "预计时长"));
    s.replace("预计时长", "45");
    s.replace("备注", "山顶");
    s.paint(vec![key(Key::Enter)]);
    s.paint(vec![Event::Text("见。".into())]);
    assert!(focused(&s.tree(), "备注"));
    s.paint(vec![shortcut(Key::S)]);
    s.tree();
    assert!(visible(&s.tree(), "观云"));
    s.click("编辑记录");
    s.tree();
    let tree = s.tree();
    assert!(
        tree.nodes
            .iter()
            .any(|(_, n)| n.label() == Some("预计时长") && n.value() == Some("45"))
    );
    assert!(
        tree.nodes
            .iter()
            .any(|(_, n)| n.label() == Some("备注") && n.value() == Some("山顶\n见。"))
    );
}

fn value(tree: &TreeUpdate, label: &str) -> String {
    tree.nodes
        .iter()
        .find(|(_, n)| n.label() == Some(label))
        .and_then(|(_, n)| n.value())
        .unwrap_or("")
        .to_owned()
}

#[test]
fn search_and_simple_menus_close_before_the_form_and_never_submit_it() {
    let mut s = editor();
    s.paint(vec![Event::Text("笔记".into())]);
    s.click("分类");
    s.tree();
    assert!(focused(&s.tree(), "搜索分类"));
    s.paint(vec![Event::Text("不存在".into())]);
    let tree = s.tree();
    assert!(visible(&tree, "没有匹配的分类"));
    s.paint(vec![key(Key::Escape)]);
    let tree = s.tree();
    assert!(focused(&tree, "分类") && visible(&tree, "保存"));
    assert_eq!(value(&tree, "分类"), "");
    s.click("分类");
    s.tree();
    s.paint(vec![Event::Text("摄".into())]);
    key_press(&mut s, Key::Enter);
    let tree = s.tree();
    assert!(focused(&tree, "分类"));
    assert_eq!(value(&tree, "分类"), "摄影");
    s.click("状态");
    s.tree();
    key_press(&mut s, Key::ArrowDown);
    key_press(&mut s, Key::Enter);
    let tree = s.tree();
    assert_eq!(value(&tree, "状态"), "进行中");
    assert!(visible(&tree, "保存"));
    s.paint(vec![shortcut(Key::Num1)]);
    assert!(visible(&s.tree(), "保存"));
    s.click("保存");
    s.tree();
    s.click("编辑记录");
    s.tree();
    assert_eq!(value(&s.tree(), "分类"), "摄影");
    assert_eq!(value(&s.tree(), "状态"), "进行中");
}

fn open_gallery(path: &std::path::Path) -> Screen {
    let mut s = Screen {
        gallery: Gallery::open(path.join("appearance.json")),
        ..Default::default()
    };
    s.click("创建与编辑");
    s
}

#[test]
fn failed_writes_keep_the_draft_and_retry_saves_exactly_one_record() {
    let temp = tempfile::tempdir().unwrap();
    let path = temp.path();
    let mut s = open_gallery(path);
    s.click("新建记录");
    s.tree();
    s.tree();
    s.replace("名称", "海风手记");
    let occupied = path.join("records.json");
    std::fs::create_dir(&occupied).unwrap();
    s.click("保存");
    let failed = s.tree();
    assert_eq!(value(&failed, "名称"), "海风手记");
    assert!(visible(&failed, "重试保存"));
    std::fs::remove_dir(&occupied).unwrap();
    s.click("重试保存");
    assert!(visible(&s.tree(), "海风手记"));
    drop(s);
    let mut reopened = open_gallery(path);
    let count = reopened
        .tree()
        .nodes
        .iter()
        .filter(|(_, n)| n.label() == Some("海风手记") && n.role() != Role::Label)
        .count();
    assert_eq!(count, 1);
}

#[test]
fn window_close_is_cancelled_for_a_dirty_form_even_while_a_picker_is_open() {
    let mut s = editor();
    s.paint(vec![Event::Text("未完成的画".into())]);
    s.click("分类");
    s.tree();
    s.tree();
    let mut input = egui::RawInput::default();
    input
        .viewports
        .get_mut(&egui::ViewportId::ROOT)
        .unwrap()
        .events
        .push(egui::ViewportEvent::Close);
    s.gallery.prepare_input(&mut input);
    let mut out = s.ctx.run_ui(input, |ui| s.gallery.show(ui));
    out.textures_delta.clear();
    assert!(
        out.viewport_output[&egui::ViewportId::ROOT]
            .commands
            .iter()
            .any(|c| matches!(c, egui::ViewportCommand::CancelClose))
    );
    s.tree();
    assert!(focused(&s.tree(), "继续编辑"));
    s.click("继续编辑");
    s.tree();
    let text = s.tree();
    assert_eq!(value(&text, "名称"), "未完成的画");
    assert!(!visible(&text, "搜索分类"));
    s.click("取消");
    s.tree();
    s.click("放弃修改");
    s.tree();
    let tree = s.tree();
    assert!(!visible(&tree, "未完成的画"));
    assert!(focused(&tree, "新建记录"));
}

#[test]
fn the_list_controls_the_detail_and_stacks_in_a_narrow_window() {
    let mut s = Screen::default();
    s.click("创建与编辑");
    s.click("海上来信");
    let tree = s.tree();
    let bounds = |tree: &TreeUpdate, label: &str| {
        tree.nodes
            .iter()
            .find(|(_, n)| n.label() == Some(label) && n.role() != Role::Label)
            .unwrap_or_else(|| panic!("missing {label}"))
            .1
            .bounds()
            .unwrap()
    };
    assert!(bounds(&tree, "海上来信").x1 < bounds(&tree, "调整列表宽度").x0);
    assert!(bounds(&tree, "编辑记录").x0 > bounds(&tree, "调整列表宽度").x1);
    s.size = Some(egui::vec2(690., 490.));
    s.tree();
    let tree = s.tree();
    assert!(!visible(&tree, "调整列表宽度"));
    assert!(bounds(&tree, "编辑记录").y0 > bounds(&tree, "海上来信").y1);
    s.click("编辑记录");
    s.tree();
    let dialog = s.tree();
    assert_eq!(value(&dialog, "名称"), "海上来信");
    assert!(bounds(&dialog, "保存").y1 < 490.);
}
#[test]
fn keyboard_and_more_button_offer_the_same_actions_and_target_the_right_row() {
    let mut s = Screen::default();
    s.click("创建与编辑");
    s.focus_on("海上来信");
    s.paint(vec![Event::Key {
        key: Key::F10,
        physical_key: None,
        pressed: true,
        repeat: false,
        modifiers: Modifiers::SHIFT,
    }]);
    s.tree();
    let menu = s.tree();
    let commands = |tree: &TreeUpdate| {
        let mut items: Vec<_> = tree
            .nodes
            .iter()
            .filter(|(_, n)| n.role() == Role::MenuItem)
            .collect();
        items.sort_by(|(_, a), (_, b)| a.bounds().unwrap().y0.total_cmp(&b.bounds().unwrap().y0));
        items
            .iter()
            .filter_map(|(_, n)| n.label().map(str::to_owned))
            .collect::<Vec<_>>()
    };
    assert_eq!(commands(&menu), ["编辑", "创建副本", "标为完成"]);
    s.paint(vec![key(Key::Enter)]);
    s.tree();
    assert_eq!(value(&s.tree(), "名称"), "海上来信");
    s.click("取消");
    s.tree();
    assert!(focused(&s.tree(), "海上来信"));
    s.click("松林散步");
    s.click("更多操作");
    s.tree();
    let second = s.tree();
    assert_eq!(commands(&menu), commands(&second));
    assert!(
        second
            .nodes
            .iter()
            .any(|(_, n)| n.label() == Some("标为完成") && n.is_disabled())
    );
    s.paint(vec![key(Key::Escape)]);
    assert!(focused(&s.tree(), "更多操作"));
    s.click("更多操作");
    s.tree();
    s.paint(vec![key(Key::ArrowDown)]);
    s.paint(vec![key(Key::Enter)]);
    s.tree();
    let draft = s.tree();
    assert_eq!(value(&draft, "名称"), "松林散步 · 副本");
    assert!(visible(&draft, "保存"));
}

#[test]
fn feedback_tab_exposes_the_recovery_action_and_progress_without_touching_records() {
    let mut s = Screen::default();
    s.click("创建与编辑");
    s.click("状态反馈");
    let tree = s.tree();
    assert!(tree.nodes.iter().any(|(_, n)| n.label() == Some("状态反馈")
        && n.role() == Role::Tab
        && n.is_selected() == Some(true)));
    assert!(!visible(&tree, "新建记录"));
    s.click("出错");
    let tree = s.tree();
    assert!(
        tree.nodes
            .iter()
            .any(|(_, n)| n.role() == Role::Alert && n.label() == Some("加载失败"))
    );
    s.click("重试");
    assert!(
        s.tree()
            .nodes
            .iter()
            .any(|(_, n)| n.role() == Role::ProgressIndicator)
    );
    s.click("无匹配");
    s.click("清空筛选");
    assert!(visible(&s.tree(), "查看记录"));
    s.click("查看记录");
    assert!(visible(&s.tree(), "湖畔日落"));
    s.focus_on("我的记录");
    s.paint(vec![key(Key::ArrowRight)]);
    assert!(visible(&s.tree(), "出错"));
}

#[test]
fn finishing_a_record_offers_an_undo_without_moving_the_list() {
    let mut s = Screen::default();
    s.click("创建与编辑");
    let location = |t: &TreeUpdate| {
        t.nodes
            .iter()
            .find(|(_, n)| n.role() == Role::ListBoxOption && n.label() == Some("湖畔日落"))
            .unwrap()
            .1
            .bounds()
            .unwrap()
    };
    let before = location(&s.tree());
    s.click("更多操作");
    s.tree();
    s.click("标为完成");
    s.tree();
    let shown = s.tree();
    assert!(visible(&shown, "撤销"));
    let center = |label: &str| {
        shown
            .nodes
            .iter()
            .find(|(_, n)| {
                matches!(n.role(), Role::Label | Role::Button)
                    && (n.label() == Some(label) || n.value() == Some(label))
            })
            .and_then(|(_, n)| n.bounds())
            .map(|r| (r.y0 + r.y1) * 0.5)
            .unwrap_or_else(|| panic!("missing notice text {label}"))
    };
    assert!(
        (center("已标为完成") - center("撤销")).abs() < 1.5,
        "the notice and its action should share one center line"
    );
    assert_eq!(before, location(&shown));
    s.click("撤销");
    s.tree();
    assert!(!visible(&s.tree(), "撤销"));
    assert!(focused(&s.tree(), "更多操作"));
    s.click("编辑记录");
    s.tree();
    assert_eq!(value(&s.tree(), "状态"), "进行中");
}

#[test]
fn at_minimum_height_the_note_and_footer_are_reachable_at_comfortable_density() {
    let mut s = Screen {
        size: Some(egui::vec2(690., 490.)),
        ..Default::default()
    };
    s.click("舒适");
    s.click("创建与编辑");
    s.click("新建记录");
    s.tree();
    let tree = s.tree();
    let bounds = |label: &str| {
        tree.nodes
            .iter()
            .find(|(_, n)| n.label() == Some(label) && !n.is_disabled())
            .unwrap()
            .1
            .bounds()
            .unwrap()
    };
    let note = bounds("备注");
    let save = bounds("保存");
    assert!(
        note.y1 + 8. <= save.y0 && save.y1 < 490.,
        "notes={note:?}, save={save:?}"
    );
    s.replace("名称", "旅行");
    s.replace("备注", &"徒步日记 ".repeat(105));
    s.click("保存");
    let tree = s.tree();
    assert!(focused(&tree, "备注"));
    assert!(
        tree.nodes
            .iter()
            .any(|(_, n)| n.label() == Some("备注") && n.description() == Some("最多 500 个字"))
    );
}

#[test]
fn an_unchanged_editor_does_not_ask_for_confirmation_and_never_reuses_an_old_undo_buffer() {
    let mut s = editor();
    s.paint(vec![Event::Text("不会保存的草稿".into())]);
    s.click("取消");
    s.tree();
    s.click("放弃修改");
    s.tree();
    s.click("新建记录");
    s.tree();
    s.tree();
    s.paint(vec![shortcut(Key::Z)]);
    assert_eq!(value(&s.tree(), "名称"), "");
    s.click("取消");
    assert!(!visible(&s.tree(), "继续编辑"));
    s.click("海上来信");
    s.click("编辑记录");
    s.tree();
    s.tree();
    s.paint(vec![shortcut(Key::Z)]);
    assert_eq!(value(&s.tree(), "名称"), "海上来信");
}

#[test]
fn keyboard_save_moves_focus_away_from_a_valid_field_to_the_invalid_field() {
    let mut s = editor();
    s.replace("名称", "晨光");
    s.replace("预计时长", "0");
    s.focus_on("名称");
    s.paint(vec![shortcut(Key::S)]);
    s.tree();
    assert!(focused(&s.tree(), "预计时长"));
    s.replace("预计时长", "90");
    s.paint(vec![key(Key::ArrowUp)]);
    assert_eq!(value(&s.tree(), "预计时长"), "91");
    s.paint(vec![key(Key::Escape)]);
    s.tree();
    s.click("继续编辑");
    s.tree();
    assert!(focused(&s.tree(), "预计时长"));
    assert_eq!(value(&s.tree(), "预计时长"), "91");
}

#[test]
fn a_changed_or_unreadable_file_never_gets_replaced_by_an_open_draft() {
    let temp = tempfile::tempdir().unwrap();
    let path = temp.path();
    let file = path.join("records.json");
    let mut s = open_gallery(path);
    s.click("新建记录");
    s.tree();
    s.tree();
    s.replace("名称", "海边的木屋");
    std::fs::write(&file, b"[]").unwrap();
    s.click("保存");
    assert_eq!(std::fs::read(&file).unwrap(), b"[]");
    let failed = s.tree();
    assert_eq!(value(&failed, "名称"), "海边的木屋");
    assert!(visible(&failed, "重试保存"));
    std::fs::write(&file, b"{").unwrap();
    s.click("重试保存");
    assert_eq!(std::fs::read(&file).unwrap(), b"{");
    drop(s);
    let mut reopened = open_gallery(path);
    assert!(!visible(&reopened.tree(), "新建记录"));
    std::fs::remove_file(file).unwrap();
    reopened.click("重新读取");
    assert!(visible(&reopened.tree(), "湖畔日落"));
}

#[test]
fn an_untouched_dialog_does_not_skip_flushing_changed_preferences_on_window_close() {
    let temp = tempfile::tempdir().unwrap();
    let mut s = open_gallery(temp.path());
    s.click("新建记录");
    s.tree();
    let mut input = egui::RawInput::default();
    s.gallery.editor.width = 336;
    input
        .viewports
        .get_mut(&egui::ViewportId::ROOT)
        .unwrap()
        .events
        .push(egui::ViewportEvent::Close);
    let output = s.ctx.run_ui(input, |ui| s.gallery.show(ui));
    assert!(
        output.viewport_output[&egui::ViewportId::ROOT]
            .commands
            .iter()
            .any(|c| matches!(c, egui::ViewportCommand::CancelClose))
    );
    assert!(!visible(&s.tree(), "放弃修改"));
    for _ in 0..100 {
        let frame = s
            .ctx
            .run_ui(egui::RawInput::default(), |ui| s.gallery.show(ui));
        if frame.viewport_output[&egui::ViewportId::ROOT]
            .commands
            .iter()
            .any(|c| matches!(c, egui::ViewportCommand::Close))
        {
            let reopened = open_gallery(temp.path());
            assert_eq!(reopened.gallery.editor.width, 336);
            return;
        }
        std::thread::sleep(std::time::Duration::from_millis(10));
    }
    panic!("close did not resume after the write");
}

#[test]
fn retry_in_a_short_window_keeps_the_note_visible_above_the_error() {
    let temp = tempfile::tempdir().unwrap();
    let mut s = Screen {
        gallery: Gallery::open(temp.path().join("appearance.json")),
        size: Some(egui::vec2(690., 490.)),
        ..Default::default()
    };
    s.click("舒适");
    s.click("创建与编辑");
    s.click("新建记录");
    s.tree();
    s.tree();
    s.replace("名称", "航线");
    s.replace("备注", "先核对起点");
    std::fs::create_dir(temp.path().join("records.json")).unwrap();
    s.click("保存");
    s.tree();
    s.tree();
    let tree = s.tree();
    let note = tree
        .nodes
        .iter()
        .find(|(_, n)| n.label() == Some("备注") && !n.is_disabled())
        .unwrap()
        .1
        .bounds()
        .unwrap();
    let error = tree
        .nodes
        .iter()
        .find(|(_, n)| {
            n.role() == Role::Label
                && n.value()
                    .or(n.label())
                    .is_some_and(|s| s.starts_with("未能保存"))
        })
        .unwrap()
        .1
        .bounds()
        .unwrap();
    let save = tree
        .nodes
        .iter()
        .find(|(_, n)| n.label() == Some("重试保存"))
        .unwrap()
        .1
        .bounds()
        .unwrap();
    assert!(
        note.y1 + 6. <= error.y0 && error.y1 <= save.y0 && save.y1 < 490.,
        "{note:?} {error:?} {save:?}"
    );
}

#[test]
fn the_feedback_selector_fits_the_small_window_and_a_finished_task_is_not_busy() {
    let mut s = Screen {
        size: Some(egui::vec2(690., 490.)),
        ..Default::default()
    };
    s.click("舒适");
    s.click("创建与编辑");
    s.click("状态反馈");
    let tree = s.tree();
    let bounds = |name: &str| {
        tree.nodes
            .iter()
            .find(|(_, n)| n.label() == Some(name) && n.role() == Role::RadioButton)
            .unwrap()
            .1
            .bounds()
            .unwrap()
    };
    assert_eq!(bounds("首次使用").y0, bounds("已禁用").y0);
    s.focus_on("任务进度");
    s.paint(vec![key(Key::End)]);
    let tree = s.tree();
    let bar = &tree
        .nodes
        .iter()
        .find(|(_, n)| n.label() == Some("任务完成比例"))
        .unwrap()
        .1;
    assert_eq!(bar.numeric_value(), Some(100.0));
    assert!(!bar.is_busy());
    s.paint(vec![key(Key::Home)]);
    assert!(
        s.tree()
            .nodes
            .iter()
            .any(|(_, n)| n.label() == Some("任务完成比例") && n.numeric_value() == Some(0.0))
    );
}

#[test]
fn an_empty_collection_offers_a_first_record_without_inventing_examples() {
    let temp = tempfile::tempdir().unwrap();
    let file = temp.path().join("records.json");
    std::fs::write(&file, b"[]").unwrap();
    let mut s = open_gallery(temp.path());
    let tree = s.tree();
    assert!(
        tree.nodes
            .iter()
            .any(|(_, n)| n.label() == Some("还没有记录") && n.role() == Role::Status)
    );
    assert!(!visible(&tree, "湖畔日落"));
    s.click("新建记录");
    s.tree();
    s.tree();
    s.replace("名称", "第一份计划");
    s.click("保存");
    let tree = s.tree();
    assert!(visible(&tree, "第一份计划"));
    assert!(!visible(&tree, "湖畔日落"));
}

#[test]
fn a_failed_undo_reopens_the_previous_status_and_preserves_the_command_origin() {
    let temp = tempfile::tempdir().unwrap();
    let mut s = open_gallery(temp.path());
    s.click("更多操作");
    s.tree();
    s.click("标为完成");
    s.tree();
    let file = temp.path().join("records.json");
    let saved = std::fs::read(&file).unwrap();
    std::fs::write(&file, b"[]").unwrap();
    s.click("撤销");
    s.tree();
    let draft = s.tree();
    assert!(visible(&draft, "重试保存"));
    assert_eq!(value(&draft, "状态"), "进行中");
    std::fs::write(&file, saved).unwrap();
    s.click("重试保存");
    s.tree();
    assert!(focused(&s.tree(), "更多操作"));
}

#[test]
fn feedback_exposes_one_checked_choice_even_after_retry_and_keyboard_changes() {
    const CHOICES: [&str; 8] = [
        "首次使用",
        "加载中",
        "正常",
        "无数据",
        "无匹配",
        "出错",
        "离线",
        "已禁用",
    ];
    let expect = |s: &mut Screen, current: &str| {
        let tree = s.tree();
        for label in CHOICES {
            let (_, node) = tree
                .nodes
                .iter()
                .find(|(_, n)| n.role() == Role::RadioButton && n.label() == Some(label))
                .unwrap();
            let state = if label == current {
                Toggled::True
            } else {
                Toggled::False
            };
            assert_eq!(
                node.toggled(),
                Some(state),
                "{label} while {current} is active"
            );
        }
    };
    let mut s = Screen::default();
    s.click("创建与编辑");
    s.click("状态反馈");
    expect(&mut s, "正常");
    for name in CHOICES {
        s.click(name);
        expect(&mut s, name);
    }
    s.focus_on("离线");
    key_press(&mut s, Key::Space);
    expect(&mut s, "离线");
    key_press(&mut s, Key::ArrowLeft);
    expect(&mut s, "出错");
    s.click("重试");
    expect(&mut s, "加载中");
    let input = egui::RawInput {
        time: Some(s.ctx.input(|i| i.time) + 2.0),
        ..Default::default()
    };
    let _ = s.ctx.run_ui(input, |ui| s.gallery.show(ui));
    expect(&mut s, "正常");
}

#[test]
fn retry_focus_follows_the_task_only_while_the_user_stays_there() {
    let mut s = Screen::default();
    s.click("创建与编辑");
    s.click("状态反馈");
    let focused = |s: &mut Screen, name: &str| {
        let tree = s.tree();
        assert!(
            tree.nodes
                .iter()
                .any(|(id, n)| *id == tree.focus && n.label() == Some(name)),
            "expected focus on {name}"
        );
    };
    for (state, action, leave) in [("离线", "重新连接", false), ("出错", "重试", true)] {
        s.click(state);
        s.focus_on(action);
        key_press(&mut s, Key::Enter);
        focused(&mut s, "加载中");
        if leave {
            s.focus_on("任务进度");
        }
        let input = egui::RawInput {
            time: Some(s.ctx.input(|i| i.time) + 2.0),
            ..Default::default()
        };
        let _ = s.ctx.run_ui(input, |ui| s.gallery.show(ui));
        assert!(visible(&s.tree(), "查看记录"));
        focused(&mut s, if leave { "任务进度" } else { "正常" });
    }
    s.click("无匹配");
    s.click("清空筛选");
    focused(&mut s, "正常");
}
