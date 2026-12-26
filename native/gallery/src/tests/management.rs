use super::*;
use egui::{
    Event, Key, Modifiers,
    accesskit::{Rect, Role},
};

fn has(t: &TreeUpdate, label: &str) -> bool {
    t.nodes
        .iter()
        .any(|(_, n)| n.label() == Some(label) || n.value() == Some(label))
}
fn focus(t: &TreeUpdate, label: &str) -> bool {
    t.nodes
        .iter()
        .any(|(id, n)| *id == t.focus && n.label() == Some(label))
}
fn bounds(t: &TreeUpdate, label: &str) -> Rect {
    t.nodes
        .iter()
        .find(|(_, n)| n.label() == Some(label) && n.bounds().is_some())
        .unwrap_or_else(|| panic!("missing {label}"))
        .1
        .bounds()
        .unwrap()
}
fn manager() -> Screen {
    let mut s = Screen::default();
    s.click("记录管理");
    s.tree();
    s
}
fn press(key: Key, modifiers: Modifiers) -> Event {
    Event::Key {
        key,
        modifiers,
        physical_key: None,
        pressed: true,
        repeat: false,
    }
}
impl Screen {
    fn target(&mut self, label: &str) {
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
        assert!(focus(&self.tree(), label), "could not focus {label}");
    }
}

#[test]
fn grid_reaches_the_last_record_with_a_fixed_header_and_bounded_rows() {
    let mut s = manager();
    let first = s.tree();
    assert!(has(&first, "记录 001"));
    assert!(has(&first, "已选 0 / 180 条"));
    let header = bounds(&first, "名称");
    let rows = |t: &TreeUpdate| {
        t.nodes
            .iter()
            .filter(|(_, n)| n.role() == Role::Row)
            .count()
    };
    assert!((2..40).contains(&rows(&first)));
    assert!(!has(&first, "记录 180"));
    s.target("记录 001");
    s.paint(vec![press(Key::End, Modifiers::NONE)]);
    s.tree();
    let last = s.tree();
    assert!(has(&last, "记录 180"));
    assert!(!has(&last, "记录 001"));
    assert!((2..40).contains(&rows(&last)));
    assert_eq!(bounds(&last, "名称").y0, header.y0);
    assert!(focus(&last, "记录 180"));
}

#[test]
fn the_header_sorts_records_and_keyboard_resize_does_not_sort_again() {
    let mut s = manager();
    s.click("名称");
    s.click("名称");
    let t = s.tree();
    assert!(bounds(&t, "记录 180").y0 < bounds(&t, "记录 179").y0);
    let before = bounds(&t, "项目").x0;
    s.target("调整名称列宽");
    s.paint(vec![press(Key::ArrowRight, Modifiers::NONE)]);
    let t = s.tree();
    assert!(bounds(&t, "项目").x0 > before + 5.);
    assert!(bounds(&t, "记录 180").y0 < bounds(&t, "记录 179").y0);
    s.paint(vec![press(Key::Home, Modifiers::NONE)]);
    assert_eq!(bounds(&s.tree(), "项目").x0, before);
    s.click("项目");
    let t = s.tree();
    assert!(has(&t, "记录 002") && has(&t, "记录 005") && !has(&t, "记录 001"));
}
impl Screen {
    fn fill(&mut self, name: &str, text: &str) {
        self.target(name);
        let mut keys = vec![press(Key::A, Modifiers::COMMAND)];
        keys.push(if text.is_empty() {
            press(Key::Backspace, Modifiers::NONE)
        } else {
            Event::Text(text.to_owned())
        });
        self.paint(keys);
        self.tree();
    }
    fn find(&mut self, text: &str) {
        self.fill("搜索记录", text);
    }
}

#[test]
fn selection_uses_stable_keys_and_select_all_includes_unmounted_matches_only() {
    let mut s = manager();
    s.click("选择记录 001");
    assert!(has(&s.tree(), "已选 1 / 180 条"));
    s.click("名称");
    s.click("名称");
    assert!(!s.selected("选择记录 180"));
    s.click("选择记录 180");
    s.click("名称");
    assert!(s.selected("选择记录 001"));
    assert!(has(&s.tree(), "已选 2 / 180 条"));
    s.find("城市影像");
    assert!(has(&s.tree(), "已选 0 / 60 条"));
    assert!(!has(&s.tree(), "记录 001"));
    s.click("全选筛选结果");
    assert!(has(&s.tree(), "已选 60 / 60 条"));
    s.target("记录 002");
    s.paint(vec![press(Key::End, Modifiers::NONE)]);
    s.tree();
    assert!(s.selected("选择记录 179"));
    s.click("清除筛选");
    s.tree();
    assert!(has(&s.tree(), "已选 0 / 180 条"));
    assert!(has(&s.tree(), "记录 001"));
    assert!(!s.selected("选择记录 002"));
}

#[test]
fn inclusive_dates_allow_open_ends_and_reject_invalid_ranges_without_stale_rows() {
    let mut s = manager();
    s.fill("结束日期", "2028-02-29");
    assert!(has(&s.tree(), "已选 0 / 60 条"));
    s.fill("开始日期", "2028-02-29");
    let day = s.tree();
    assert!(has(&day, "记录 060") && has(&day, "已选 0 / 1 条"));
    s.click("全选筛选结果");
    s.fill("开始日期", "2028-03-01");
    let invalid = s.tree();
    assert!(has(&invalid, "开始日期不能晚于结束日期"));
    assert!(
        !has(&invalid, "记录 060")
            && !has(&invalid, "全选筛选结果")
            && !has(&invalid, "已选 1 / 1 条")
    );
    s.fill("结束日期", "");
    assert!(has(&s.tree(), "已选 0 / 120 条"));
    s.fill("开始日期", "2027-02-29");
    assert!(has(&s.tree(), "开始日期无效") && !has(&s.tree(), "记录 061"));
    s.fill("开始日期", "2028-04-31");
    assert!(has(&s.tree(), "开始日期无效"));
    s.fill("开始日期", "2028-11-02");
    assert!(has(&s.tree(), "没有匹配的记录"));
    s.click("清除筛选");
    assert!(has(&s.tree(), "记录 001") && has(&s.tree(), "已选 0 / 180 条"));
    s.fill("结束日期", "2028-02-");
    assert!(has(&s.tree(), "结束日期无效"));
    s.click("清除筛选");
    assert!(has(&s.tree(), "记录 001"));
}

#[test]
fn searchable_categories_combine_with_dates_and_text_without_leaking_selection() {
    let mut s = manager();
    s.click("全选筛选结果");
    s.click("分类");
    s.tree();
    s.fill("搜索分类", "设");
    s.paint(vec![press(Key::Enter, Modifiers::NONE)]);
    s.tree();
    assert!(has(&s.tree(), "已选 0 / 90 条"));
    assert!(!has(&s.tree(), "记录 001"));
    s.fill("开始日期", "2028-02-28");
    s.fill("结束日期", "2028-03-01");
    assert!(has(&s.tree(), "已选 0 / 1 条") && has(&s.tree(), "记录 060"));
    s.find("春季画册");
    assert!(has(&s.tree(), "没有匹配的记录"));
    s.click("清除筛选");
    assert!(has(&s.tree(), "记录 001") && has(&s.tree(), "已选 0 / 180 条"));
    s.paint(vec![press(Key::F, Modifiers::COMMAND)]);
    assert!(focus(&s.tree(), "搜索记录"));
}

fn details<'a>(t: &'a TreeUpdate, label: &str) -> &'a str {
    t.nodes
        .iter()
        .find(|(_, n)| n.role() == Role::Row && n.label() == Some(label))
        .and_then(|(_, n)| n.description())
        .unwrap_or_else(|| panic!("missing {label} data"))
}

#[test]
fn rows_expose_file_details_and_named_statuses_without_relying_on_colour() {
    let mut s = manager();
    let t = s.tree();
    for value in ["春季画册", "笔记", "2028-01-01", "在用"] {
        assert!(details(&t, "记录 001").contains(value), "{value}");
    }
    s.click("更新日期");
    s.click("更新日期");
    let t = s.tree();
    assert!(details(&t, "记录 180").contains("2028-06-28"));
    assert!(details(&t, "记录 180").contains("设计"));
}

#[test]
fn batches_are_scoped_to_filtered_ids_and_undo_only_the_rows_changed_by_each_operation() {
    let mut s = manager();
    assert!(
        s.tree()
            .nodes
            .iter()
            .any(|(_, n)| n.label() == Some("归档所选") && n.is_disabled())
    );
    s.find("城市影像");
    s.click("全选筛选结果");
    s.click("归档所选");
    let t = s.tree();
    assert!(has(&t, "已归档 60 条记录"));
    assert!(has(&t, "取消归档所选"));
    s.click("清除筛选");
    assert!(details(&s.tree(), "记录 001").contains("在用"));
    assert!(details(&s.tree(), "记录 002").contains("已归档"));
    s.click("选择记录 001");
    s.click("选择记录 002");
    s.click("归档所选");
    let t = s.tree();
    assert!(has(&t, "已归档 1 条记录"));
    assert!(details(&t, "记录 001").contains("已归档"));
    s.click("取消归档所选");
    let t = s.tree();
    assert!(has(&t, "已取消归档 2 条记录"));
    assert!(details(&t, "记录 002").contains("在用"));
    s.click("撤销");
    let t = s.tree();
    assert!(
        details(&t, "记录 001").contains("已归档") && details(&t, "记录 002").contains("已归档")
    );
    s.click("撤销");
    let t = s.tree();
    assert!(details(&t, "记录 001").contains("在用") && details(&t, "记录 002").contains("已归档"));
    s.click("撤销");
    let t = s.tree();
    assert!(details(&t, "记录 002").contains("在用") && !has(&t, "撤销"));
    assert!(has(&t, "已选 2 / 180 条"));
}

#[test]
fn undo_survives_closing_the_notice_but_does_not_steal_text_undo() {
    let mut s = manager();
    s.click("选择记录 001");
    s.click("归档所选");
    s.click("关闭提示");
    let t = s.tree();
    assert!(!has(&t, "撤销") && has(&t, "撤销上次操作"));
    s.target("搜索记录");
    s.paint(vec![press(Key::Z, Modifiers::COMMAND)]);
    assert!(details(&s.tree(), "记录 001").contains("已归档"));
    s.target("记录 001");
    s.paint(vec![press(Key::Z, Modifiers::COMMAND)]);
    assert!(details(&s.tree(), "记录 001").contains("在用"));
    s.click("归档所选");
    s.click("关闭提示");
    s.click("撤销上次操作");
    assert!(details(&s.tree(), "记录 001").contains("在用"));
    assert!(!has(&s.tree(), "撤销上次操作"));
}

impl Screen {
    fn point(&mut self, pos: egui::Pos2, button: egui::PointerButton) {
        self.paint(vec![Event::PointerMoved(pos)]);
        for pressed in [true, false] {
            self.paint(vec![Event::PointerButton {
                pos,
                button,
                pressed,
                modifiers: Modifiers::NONE,
            }]);
        }
        self.tree();
    }
    fn context(&mut self, label: &str) {
        let r = bounds(&self.tree(), label);
        self.point(
            egui::pos2(((r.x0 + r.x1) * 0.5) as f32, ((r.y0 + r.y1) * 0.5) as f32),
            egui::PointerButton::Secondary,
        );
    }
}

#[test]
fn secondary_click_shift_f10_and_the_action_button_share_a_single_row_menu() {
    let mut s = manager();
    s.click("选择记录 001");
    s.context("记录 002");
    let t = s.tree();
    assert!(has(&t, "查看详情") && has(&t, "归档"));
    s.click("归档");
    let t = s.tree();
    assert!(details(&t, "记录 002").contains("已归档"));
    assert!(details(&t, "记录 001").contains("在用"));
    assert!(s.selected("选择记录 001") && !s.selected("选择记录 002"));
    s.target("记录 002");
    s.paint(vec![press(Key::F10, Modifiers::SHIFT)]);
    s.tree();
    let keys = s.tree();
    assert!(has(&keys, "查看详情") && has(&keys, "取消归档") && !has(&keys, "归档"));
    s.paint(vec![press(Key::Escape, Modifiers::NONE)]);
    let closed = s.tree();
    assert!(!has(&closed, "查看详情") && focus(&closed, "更多操作 · 记录 002"));
    s.click("更多操作 · 记录 002");
    let button = s.tree();
    assert!(has(&button, "查看详情") && has(&button, "取消归档"));
    s.paint(vec![press(Key::ArrowDown, Modifiers::NONE)]);
    s.paint(vec![press(Key::Enter, Modifiers::NONE)]);
    assert!(details(&s.tree(), "记录 002").contains("在用"));
    assert!(!has(&s.tree(), "查看详情"));
}

#[test]
fn details_are_modal_and_close_back_to_the_same_filtered_row_and_offset() {
    let mut s = manager();
    s.find("城市影像");
    s.click("全选筛选结果");
    s.target("记录 002");
    s.paint(vec![press(Key::End, Modifiers::NONE)]);
    s.tree();
    let footer = bounds(&s.tree(), "记录 179").y0;
    s.paint(vec![press(Key::F10, Modifiers::SHIFT)]);
    s.tree();
    s.click("查看详情");
    s.tree();
    let d = s.tree();
    assert!(has(&d, "城市影像-179.pdf") && has(&d, "关闭详情"));
    assert!(
        d.nodes
            .iter()
            .any(|(_, n)| n.role() == Role::Dialog && n.is_modal())
    );
    assert!(focus(&d, "关闭详情"));
    assert!(
        d.nodes
            .iter()
            .any(|(_, n)| n.label() == Some("归档所选") && n.is_disabled())
    );
    s.paint(vec![press(Key::Num1, Modifiers::COMMAND)]);
    assert!(has(&s.tree(), "城市影像-179.pdf"));
    s.paint(vec![press(Key::Escape, Modifiers::NONE)]);
    s.tree();
    let t = s.tree();
    assert!(!has(&t, "关闭详情"));
    assert!(focus(&t, "更多操作 · 记录 179"));
    assert_eq!(bounds(&t, "记录 179").y0, footer);
    assert!(has(&t, "已选 60 / 60 条") && s.selected("选择记录 179"));
    s.target("记录 179");
    s.paint(vec![press(Key::Enter, Modifiers::NONE)]);
    s.tree();
    s.click("归档");
    s.tree();
    let t = s.tree();
    assert!(!has(&t, "关闭详情") && focus(&t, "记录 179"));
    assert!(details(&t, "记录 179").contains("已归档") && details(&t, "记录 176").contains("在用"));
    assert_eq!(bounds(&t, "记录 179").y0, footer);
    s.click("记录 176");
    s.tree();
    s.point(egui::pos2(220., 180.), egui::PointerButton::Primary);
    s.tree();
    assert!(focus(&s.tree(), "记录 176") && !has(&s.tree(), "关闭详情"));
}

#[test]
fn archiving_a_sorted_row_restores_focus_to_its_id_even_when_it_moves_out_of_view() {
    let mut s = manager();
    s.click("状态");
    s.click("记录 001");
    s.tree();
    s.click("归档");
    s.tree();
    let t = s.tree();
    assert!(has(&t, "记录 180") && details(&t, "记录 001").contains("已归档"));
    assert!(focus(&t, "记录 001"));
    s.click("更多操作 · 记录 001");
    s.tree();
    s.click("取消归档");
    s.tree();
    let t = s.tree();
    assert!(details(&t, "记录 001").contains("在用") && !has(&t, "记录 180"));
    assert!(focus(&t, "更多操作 · 记录 001"));
}

#[test]
fn a_day_can_be_picked_or_cleared_without_typing_even_in_the_smallest_window() {
    let mut s = manager();
    s.size = Some(egui::vec2(690., 490.));
    s.tree();
    s.click("选择开始日期");
    s.tree();
    assert!(has(&s.tree(), "2028 年 1 月"));
    s.click("下个月");
    s.tree();
    let days = s.tree();
    assert!(has(&days, "2028 年 2 月") && !has(&days, "2028-02-30"));
    let day = bounds(&days, "2028-02-29");
    assert!(day.x0 >= 0. && day.x1 <= 690. && day.y1 <= 490.);
    s.click("2028-02-29");
    s.tree();
    assert!(has(&s.tree(), "已选 0 / 121 条"));
    s.click("选择结束日期");
    s.tree();
    s.click("2028-02-29");
    s.tree();
    assert!(has(&s.tree(), "已选 0 / 1 条"));
    s.click("选择结束日期");
    s.tree();
    s.click("清空结束日期");
    s.tree();
    assert!(has(&s.tree(), "已选 0 / 121 条"));
    s.click("选择开始日期");
    s.tree();
    s.paint(vec![press(Key::Escape, Modifiers::NONE)]);
    assert!(focus(&s.tree(), "选择开始日期"));
    assert!(!has(&s.tree(), "下个月"));
}

#[test]
fn month_keyboard_moves_across_leap_day_and_escape_discards_the_cursor() {
    let mut s = manager();
    s.fill("开始日期", "2028-02-28");
    s.paint(vec![press(Key::ArrowDown, Modifiers::ALT)]);
    s.tree();
    assert!(focus(&s.tree(), "2028-02-28"));
    s.paint(vec![press(Key::ArrowRight, Modifiers::NONE)]);
    assert!(focus(&s.tree(), "2028-02-29"));
    s.paint(vec![press(Key::ArrowRight, Modifiers::NONE)]);
    assert!(focus(&s.tree(), "2028-03-01"));
    s.paint(vec![press(Key::Escape, Modifiers::NONE)]);
    assert!(has(&s.tree(), "已选 0 / 122 条"));
    s.click("选择开始日期");
    s.tree();
    s.paint(vec![press(Key::ArrowRight, Modifiers::NONE)]);
    let cursor = s.tree();
    assert!(
        focus(&cursor, "2028-02-29"),
        "focus {:?}",
        cursor
            .nodes
            .iter()
            .find(|(id, _)| *id == cursor.focus)
            .map(|(_, n)| n.label())
    );
    s.paint(vec![press(Key::Enter, Modifiers::NONE)]);
    s.tree();
    let result = s.tree();
    assert!(
        has(&result, "已选 0 / 121 条"),
        "selected {:?} popup {}",
        result
            .nodes
            .iter()
            .find(|(_, n)| n.label() == Some("开始日期"))
            .map(|(_, n)| n.value()),
        has(&result, "下个月")
    );
    assert!(!has(&s.tree(), "下个月"));
}

impl Screen {
    fn tap_target(&mut self, label: &str) {
        let rect = bounds(&self.tree(), label);
        let center = egui::pos2(
            ((rect.x0 + rect.x1) * 0.5) as f32,
            ((rect.y0 + rect.y1) * 0.5) as f32,
        );
        self.point(center, egui::PointerButton::Primary);
    }
}
#[test]
fn compact_pointer_controls_stay_separate_from_the_field_row_and_drawer() {
    let mut s = Screen::default();
    s.tree();
    s.click("舒适");
    s.size = Some(egui::vec2(690., 490.));
    s.paint(vec![press(Key::Num5, Modifiers::COMMAND)]);
    s.tree();
    s.tap_target("选择开始日期");
    let calendar = s.tree();
    let prev = bounds(&calendar, "上个月");
    assert!(
        prev.y0 > bounds(&calendar, "结束日期").y1,
        "month overlaps end date {prev:?}"
    );
    s.tap_target("2028-01-02");
    assert!(has(&s.tree(), "已选 0 / 179 条"));
    s.tap_target("选择记录 002");
    assert!(s.selected("选择记录 002") && !has(&s.tree(), "关闭详情"));
    s.tap_target("更多操作 · 记录 002");
    assert!(has(&s.tree(), "查看详情") && !has(&s.tree(), "关闭详情"));
    s.tap_target("查看详情");
    s.tree();
    assert!(has(&s.tree(), "城市影像-002.pdf"));
    s.tap_target("关闭详情");
    s.tree();
    assert!(s.selected("选择记录 002") && !has(&s.tree(), "关闭详情"));
}

#[test]
fn dragging_a_column_changes_hit_areas_and_respects_minimum_widths() {
    let mut s = manager();
    let start = s.tree();
    let grab = bounds(&start, "调整名称列宽");
    let origin = egui::pos2(
        ((grab.x0 + grab.x1) * 0.5) as f32,
        ((grab.y0 + grab.y1) * 0.5) as f32,
    );
    let pointer = |pos, pressed| Event::PointerButton {
        pos,
        button: egui::PointerButton::Primary,
        pressed,
        modifiers: Modifiers::NONE,
    };
    s.paint(vec![Event::PointerMoved(origin)]);
    s.paint(vec![pointer(origin, true)]);
    let to = origin + egui::vec2(480., 0.);
    s.paint(vec![Event::PointerMoved(to)]);
    s.paint(vec![pointer(to, false)]);
    let moved = s.tree();
    assert!(bounds(&moved, "项目").x0 > bounds(&start, "项目").x0 + 25.);
    assert!(bounds(&moved, "项目").x1 - bounds(&moved, "项目").x0 >= 85.);
    assert!(has(&moved, "记录 001"));
    s.tap_target("项目");
    assert!(has(&s.tree(), "记录 002") && !has(&s.tree(), "记录 001"));
    s.size = Some(egui::vec2(690., 490.));
    s.tree();
    let small = s.tree();
    assert!(bounds(&small, "更多操作 · 记录 002").x1 <= 690.);
    assert!(bounds(&small, "更新日期").x1 < bounds(&small, "状态").x0);
    s.size = None;
    s.tree();
    s.tap_target("调整名称列宽");
    s.tap_target("调整名称列宽");
    assert_eq!(bounds(&s.tree(), "项目").x0, bounds(&start, "项目").x0);
}
