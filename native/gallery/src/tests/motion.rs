use super::*;

fn sample(s: &mut Screen, dt: f64) -> Vec<egui::epaint::ClippedShape> {
    let mut input = egui::RawInput {
        time: Some(s.ctx.input(|i| i.time) + dt),
        screen_rect: Some(egui::Rect::from_min_size(
            egui::Pos2::ZERO,
            egui::vec2(1160., 736.),
        )),
        ..Default::default()
    };
    s.gallery.prepare_input(&mut input);
    let mut frame = s.ctx.run_ui(input, |ui| s.gallery.show(ui));
    frame.textures_delta.clear();
    frame.shapes
}

fn heading(s: &mut Screen, dt: f64, title: &str) -> (f32, f32) {
    let painted = sample(s, dt);
    painted
        .iter()
        .find_map(|item| match &item.shape {
            egui::Shape::Text(t) if t.pos.x > 200. && t.galley.text() == title => {
                let ink = t.override_text_color.unwrap_or(t.fallback_color);
                Some((t.pos.y, t.opacity_factor * f32::from(ink.a()) / 255.))
            }
            _ => None,
        })
        .unwrap_or_else(|| panic!("missing rendered heading {title}"))
}

#[test]
fn navigation_moves_only_in_lively_and_fades_unless_disabled() {
    let route = |preset: &str| {
        let mut s = Screen::default();
        s.tree();
        s.click(preset);
        assert!(s.selected(preset));
        sample(&mut s, 0.5);
        s.click("基础组件");
        let start = heading(&mut s, 0.032, "基础组件");
        let end = heading(&mut s, 0.6, "基础组件");
        (start.0 - end.0, start.1, end.1)
    };
    let lively = route("灵动");
    let soft = route("轻盈");
    let off = route("关闭");
    assert!(
        lively.0 > 0.5 && lively.0 <= 8.,
        "lively should settle toward the baseline"
    );
    assert!(lively.1 > 0. && lively.1 < 1. && lively.2 == 1.);
    assert!(soft.0.abs() < 0.1 && soft.1 > 0. && soft.1 < 1. && soft.2 == 1.);
    assert_eq!(off, (0., 1., 1.));
}

fn marker(s: &mut Screen, after: f64) -> f32 {
    let ink = kit::color(s.gallery.prefs.resolve(false, false).wash);
    let mut marks = Vec::new();
    for item in sample(s, after) {
        if let egui::Shape::Rect(r) = item.shape
            && r.rect.right() < 215.
            && r.rect.width() > 140.
            && r.fill == ink
        {
            marks.push(r.rect.center().y)
        }
    }
    assert_eq!(
        marks.len(),
        1,
        "expected one solid selection marker, found {marks:?}"
    );
    marks[0]
}

#[test]
fn navigation_glides_and_retargets_from_its_visible_position() {
    let mut s = Screen::default();
    s.tree();
    s.click("浅色");
    s.click("灵动");
    let top = marker(&mut s, 0.5);
    s.click("素材库");
    s.tree();
    let middle = marker(&mut s, 0.045);
    s.click("外观设置");
    let turn = marker(&mut s, 0.016);
    assert!(
        turn >= middle && turn < top + 294.,
        "lost the in-flight marker at {turn}"
    );
    let returned = marker(&mut s, 0.055);
    let landed = marker(&mut s, 0.45);
    assert!(
        middle > top + 10. && middle < top + 260.,
        "marker skipped the in-between rows"
    );
    assert!(
        returned > top && returned < turn,
        "reversal jumped before arriving: {top} -> {middle} -> {returned} -> {landed}"
    );
    assert_eq!(landed, top);
    s.click("关闭");
    s.click("素材库");
    assert!(marker(&mut s, 0.016) > top + 260.);
}

fn text_on_screen(shapes: &[egui::epaint::ClippedShape], label: &str) -> egui::Pos2 {
    shapes
        .iter()
        .rev()
        .find_map(|item| match &item.shape {
            egui::Shape::Text(t) if t.galley.text() == label => {
                Some(item.transform_after_tessellation * t.pos)
            }
            _ => None,
        })
        .unwrap_or_else(|| panic!("missing {label}"))
}

#[test]
fn popups_enter_from_their_anchor_only_with_lively_motion() {
    for preset in ["灵动", "轻盈", "关闭"] {
        let mut s = Screen::default();
        s.tree();
        s.click(preset);
        s.click("素材库");
        sample(&mut s, 0.55);
        s.click("文件类型");
        let start = sample(&mut s, 0.026);
        let finish = sample(&mut s, 0.38);
        let offset = text_on_screen(&finish, "PNG").y - text_on_screen(&start, "PNG").y;
        assert_eq!(
            text_on_screen(&start, "素材目录"),
            text_on_screen(&finish, "素材目录")
        );
        if preset == "灵动" {
            assert!(
                offset > 0.5 && offset <= 7.,
                "menu should open downward, got {offset}"
            );
        } else {
            assert!(offset.abs() < 0.1, "unexpected menu movement for {preset}");
        }
    }
}

#[test]
fn only_lively_scales_the_dialog_and_slides_the_drawer_without_moving_the_backdrop() {
    for preset in ["灵动", "轻盈", "关闭"] {
        let mut s = Screen::default();
        s.tree();
        s.click(preset);
        s.click("素材库");
        sample(&mut s, 0.55);
        s.click("命令面板");
        let start = sample(&mut s, 0.027);
        let finish = sample(&mut s, 0.36);
        let x = text_on_screen(&start, "命令面板").x - text_on_screen(&finish, "命令面板").x;
        let still = |shapes: &[egui::epaint::ClippedShape]| {
            assert!(shapes.iter().any(|item| matches!(&item.shape, egui::Shape::Rect(r)
                if r.rect.width() > 1155. && r.rect.height() > 730. && r.fill.r() == 0 && r.fill.a() > 0
                && item.transform_after_tessellation == egui::emath::TSTransform::IDENTITY)));
        };
        still(&start);
        key_press(&mut s, egui::Key::Escape);
        s.tree();
        s.click("记录管理");
        sample(&mut s, 0.55);
        s.click("更多操作 · 记录 002");
        s.tree();
        s.click("查看详情");
        let start = sample(&mut s, 0.027);
        let finish = sample(&mut s, 0.36);
        let dx = text_on_screen(&start, "记录详情").x - text_on_screen(&finish, "记录详情").x;
        still(&start);
        if preset == "灵动" {
            assert!(
                x > 0.5 && x <= 12. && dx > 0.5 && dx <= 16.,
                "dialog and drawer offsets: {x}, {dx}"
            );
        } else {
            assert!(
                x.abs() < 0.1 && dx.abs() < 0.1,
                "unexpected overlay movement for {preset}"
            );
        }
    }
}

fn rail_width(s: &mut Screen, dt: f64) -> f32 {
    sample(s, dt)
        .iter()
        .find_map(|shape| match &shape.shape {
            egui::Shape::Rect(r) if (r.rect.left() - 12.).abs() < 0.1 && r.rect.height() > 650. => {
                Some(r.rect.width())
            }
            _ => None,
        })
        .expect("sidebar background")
}

#[test]
fn sidebar_interpolates_layout_and_reverses_without_jumps() {
    for preset in ["灵动", "轻盈", "关闭"] {
        let mut s = Screen::default();
        s.tree();
        s.click(preset);
        assert_eq!(rail_width(&mut s, 0.5), 196.);
        s.click("收起侧栏");
        s.tree();
        let during = rail_width(&mut s, 0.032);
        s.click("展开侧栏");
        let turn = rail_width(&mut s, 0.016);
        let after = rail_width(&mut s, 0.034);
        if preset == "关闭" {
            assert_eq!((during, turn, after), (62., 196., 196.));
        } else {
            assert!(
                during > 62. && during < 196. && turn <= during && after > turn && after < 196.,
                "{preset} rail geometry {during} {turn} {after}"
            );
        }
        assert_eq!(rail_width(&mut s, 0.5), 196.);
        s.click("收起侧栏");
        s.tree();
        assert_eq!(rail_width(&mut s, 0.5), 62.);
    }
}

#[test]
fn disabling_motion_mid_transition_finishes_the_page_and_prevents_overlay_travel() {
    let mut s = Screen::default();
    s.tree();
    s.click("浅色");
    s.click("灵动");
    sample(&mut s, 0.5);
    s.click("素材库");
    let partial = heading(&mut s, 0.025, "素材库");
    assert!(partial.1 < 1.);
    s.ctx.all_styles_mut(|style| style.animation_time = 0.);
    let resolved = heading(&mut s, 0.012, "素材库");
    assert_eq!(resolved.1, 1.);
    assert!(partial.0 > resolved.0);
    assert_eq!(resolved, heading(&mut s, 0.6, "素材库"));
    s.click("文件类型");
    let start = text_on_screen(&sample(&mut s, 0.026), "PNG");
    assert_eq!(start, text_on_screen(&sample(&mut s, 0.5), "PNG"));
    key_press(&mut s, egui::Key::Escape);
    s.tree();
    s.click("外观设置");
    assert_eq!(heading(&mut s, 0.012, "外观设置"), resolved);
    s.ctx.all_styles_mut(|style| style.animation_time = 0.18);
    s.click("基础组件");
    assert!(heading(&mut s, 0.016, "基础组件").1 < 1.);
}

#[test]
fn sidebar_never_draws_partial_labels_while_resizing() {
    let mut s = Screen::default();
    s.gallery.surface.install(&s.ctx, s.gallery.prefs);
    s.tree();
    s.click("灵动");
    sample(&mut s, 0.55);
    let mut visible = false;
    for action in ["收起侧栏", "展开侧栏"] {
        s.click(action);
        for _ in 0..24 {
            for paint in sample(&mut s, 1. / 60.) {
                if let egui::Shape::Text(t) = paint.shape
                    && t.pos.x < 195.
                    && matches!(
                        t.galley.text(),
                        "Serein Native"
                            | "外观设置"
                            | "设计预览"
                            | "颜色与排版"
                            | "收起侧栏"
                            | "展开侧栏"
                    )
                {
                    visible = true;
                    let right = t.pos.x + t.galley.size().x;
                    assert!(
                        right <= paint.clip_rect.right() + 0.5,
                        "{} stops at {} but the clip ends at {}",
                        t.galley.text(),
                        right,
                        paint.clip_rect.right()
                    );
                }
            }
        }
    }
    assert!(visible);
}
