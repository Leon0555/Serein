use super::*;
mod sidebar;
use egui::accesskit::{Action, ActionRequest, Toggled, TreeId, TreeUpdate};

#[derive(Default)]
struct Screen {
    ctx: egui::Context,
    gallery: Gallery,
    size: Option<egui::Vec2>,
}

// A full keystroke releases the key before focus moves to the next control.
fn key_press(s: &mut Screen, key: egui::Key) {
    for pressed in [true, false] {
        s.paint(vec![egui::Event::Key {
            key,
            physical_key: None,
            pressed,
            repeat: false,
            modifiers: egui::Modifiers::NONE,
        }]);
    }
}

impl Screen {
    fn paint(&mut self, events: Vec<egui::Event>) -> egui::PlatformOutput {
        self.paint_with_focus(events, true)
    }
    fn paint_with_focus(
        &mut self,
        events: Vec<egui::Event>,
        focused: bool,
    ) -> egui::PlatformOutput {
        self.ctx.enable_accesskit();
        let mut input = egui::RawInput {
            focused,
            events,
            screen_rect: Some(egui::Rect::from_min_size(
                egui::Pos2::ZERO,
                self.size.unwrap_or(egui::vec2(1160.0, 736.0)),
            )),
            ..Default::default()
        };
        self.gallery.prepare_input(&mut input);
        let mut output = self.ctx.run_ui(input, |ui| self.gallery.show(ui));
        output.textures_delta.clear();
        output.platform_output
    }
    fn tree(&mut self) -> TreeUpdate {
        self.paint(vec![]).accesskit_update.unwrap()
    }
    fn click(&mut self, label: &str) -> egui::PlatformOutput {
        let tree = self.tree();
        let (id, _) = tree
            .nodes
            .iter()
            .find(|(_, n)| n.label() == Some(label) && !n.is_disabled())
            .unwrap_or_else(|| panic!("missing {label}"));
        self.paint(vec![egui::Event::AccessKitActionRequest(ActionRequest {
            action: Action::Click,
            target_node: *id,
            target_tree: TreeId::ROOT,
            data: None,
        })])
    }
    fn selected(&mut self, label: &str) -> bool {
        self.tree()
            .nodes
            .iter()
            .any(|(_, n)| n.label() == Some(label) && n.toggled() == Some(Toggled::True))
    }
}

#[test]
fn appearance_switches_are_independent_and_reset_together() {
    let mut s = Screen::default();
    s.tree();
    s.click("海洋");
    s.click("舒适");
    s.click("深色");
    s.click("轻盈");
    s.click("卡片阴影");
    s.click("落日");
    for choice in ["落日", "舒适", "深色", "轻盈"] {
        assert!(s.selected(choice), "{choice}");
    }
    assert!(!s.selected("卡片阴影"));
    s.click("恢复默认");
    for choice in ["落日", "标准", "跟随系统", "灵动", "卡片阴影"] {
        assert!(s.selected(choice), "{choice}");
    }
}

#[test]
fn preview_copies_the_palette_actually_in_use() {
    let mut s = Screen::default();
    s.click("海洋");
    s.click("深色");
    let out = s.click("复制配色");
    assert!(out.commands.iter().any(|c|matches!(c,egui::OutputCommand::CopyText(s) if s.contains("#80B7FF") && s.contains("#19191B") && s.contains("#F3F3F5"))));
    s.click("RGB");
    let out = s.click("复制配色");
    assert!(
        out.commands
            .iter()
            .any(|c| matches!(c,egui::OutputCommand::CopyText(s) if s.contains("128, 183, 255")))
    );
}

#[test]
fn saved_changes_reopen_and_an_unwritable_directory_can_be_retried() {
    use std::fs;
    let temp = tempfile::tempdir().unwrap();
    let folder = temp.path().join("preferences");
    let file = folder.join("appearance.json");
    let mut g = Gallery::open(file.clone());
    fs::write(&folder, "occupied").unwrap();
    let mut s = Screen {
        gallery: g,
        ..Default::default()
    };
    s.click("松石");
    s.click("深色");
    s.gallery.flush();
    for _ in 0..80 {
        if s.tree()
            .nodes
            .iter()
            .any(|(_, n)| n.label() == Some("重试"))
        {
            break;
        }
        std::thread::sleep(std::time::Duration::from_millis(10));
    }
    assert!(s.selected("松石"));
    assert_eq!(fs::read_to_string(&folder).unwrap(), "occupied");
    fs::rename(&folder, temp.path().join("moved")).unwrap();
    s.click("重试");
    for _ in 0..80 {
        s.tree();
        if file.is_file() {
            break;
        }
        std::thread::sleep(std::time::Duration::from_millis(10));
    }
    g = Gallery::open(file);
    let mut reopened = Screen {
        gallery: g,
        ..Default::default()
    };
    assert!(reopened.selected("松石"));
    assert!(reopened.selected("深色"));
}

#[test]
fn sidebar_can_collapse_and_open_the_controls_by_keyboard_name() {
    let mut s = Screen::default();
    s.click("收起侧栏");
    s.click("基础组件");
    assert!(
        s.tree()
            .nodes
            .iter()
            .any(|(_, n)| n.label() == Some("主要按钮") && !n.is_disabled())
    );
    s.click("禁用按钮");
    assert!(
        s.tree()
            .nodes
            .iter()
            .any(|(_, n)| n.label() == Some("主要按钮") && n.is_disabled())
    );
    s.click("展开侧栏");
    s.click("外观设置");
    assert!(s.selected("落日"));
}

#[test]
fn formats_remain_on_one_line_at_minimum_width() {
    let mut s = Screen {
        size: Some(egui::vec2(690., 490.)),
        ..Default::default()
    };
    s.tree();
    s.click("基础组件");
    let tree = s.tree();
    let bounds = |label: &str| {
        tree.nodes
            .iter()
            .find(|(_, n)| n.label() == Some(label))
            .unwrap()
            .1
            .bounds()
            .unwrap()
    };
    let png = bounds("PNG");
    let svg = bounds("SVG");
    assert_eq!(
        png.y0, svg.y0,
        "no radio option should wrap into the next setting"
    );
    assert!(svg.y1 <= bounds("列表").y0);
    assert!(svg.x1 < 690.);
}

#[test]
fn inspector_uses_the_current_tokens_and_page_shortcuts_preserve_preferences() {
    let mut s = Screen::default();
    s.click("鸢尾");
    s.click("浅色");
    s.click("颜色与排版");
    let output = s.click("复制主题色");
    assert!(
        output
            .commands
            .iter()
            .any(|c| matches!(c,egui::OutputCommand::CopyText(s) if s=="#7644B9"))
    );
    let modifiers = egui::Modifiers {
        ctrl: true,
        command: true,
        ..Default::default()
    };
    s.paint(vec![egui::Event::Key {
        key: egui::Key::Num1,
        physical_key: Some(egui::Key::Num1),
        pressed: true,
        repeat: false,
        modifiers,
    }]);
    assert!(s.selected("鸢尾"));
}

#[test]
fn disabling_shadows_changes_the_rendered_preview_and_restoring_brings_it_back() {
    let mut s = Screen::default();
    s.tree();
    let layers = |s: &mut Screen| {
        let input = egui::RawInput {
            screen_rect: Some(egui::Rect::from_min_size(
                egui::Pos2::ZERO,
                egui::vec2(1160., 760.),
            )),
            ..Default::default()
        };
        let mut out = s.ctx.run_ui(input, |ui| s.gallery.show(ui));
        out.textures_delta.clear();
        fn shadows(shape: &egui::Shape, blurs: &mut Vec<u32>) {
            match shape {
                egui::Shape::Vec(children) => {
                    for child in children {
                        shadows(child, blurs);
                    }
                }
                egui::Shape::Rect(rect) if rect.blur_width > 0. => {
                    blurs.push(rect.blur_width as u32)
                }
                _ => {}
            }
        }
        let mut blurs = Vec::new();
        for item in &out.shapes {
            shadows(&item.shape, &mut blurs);
        }
        blurs.sort();
        blurs
    };
    s.click("浅色");
    assert_eq!(layers(&mut s), vec![5, 24]);
    s.click("卡片阴影");
    assert!(layers(&mut s).is_empty());
    s.click("卡片阴影");
    s.click("深色");
    assert_eq!(layers(&mut s), vec![6, 24]);
}

mod editing;
mod management;

#[test]
fn opening_and_reloading_an_atelier_file_keeps_bad_inputs_out_of_the_preview_and_profile() {
    use std::{fs, io, path::PathBuf};
    struct Chooser(Option<PathBuf>);
    impl kit::FilePicker for Chooser {
        fn pick_file(&mut self, kind: kit::FileKind) -> io::Result<Option<PathBuf>> {
            assert_eq!(kind, kit::FileKind::Design);
            Ok(self.0.take())
        }
    }
    let folder = tempfile::tempdir().unwrap();
    let file = folder.path().join("海洋.tokens.json");
    let bytes = include_bytes!("../../serein-native/tests/atelier.tokens.json");
    fs::write(&file, bytes).unwrap();
    let mut s = Screen::default();
    s.click("松石");
    let original = s.gallery.prefs;
    s.click("设计预览");
    let mut chooser = Chooser(Some(file.clone()));
    let open = |s: &mut Screen, chooser: &mut Chooser| {
        let input = egui::RawInput {
            events: vec![egui::Event::Key {
                key: egui::Key::O,
                physical_key: None,
                pressed: true,
                repeat: false,
                modifiers: egui::Modifiers::COMMAND,
            }],
            ..Default::default()
        };
        s.ctx
            .run_ui(input, |ui| s.gallery.show_with(ui, Some(chooser)))
            .textures_delta
            .clear();
    };
    open(&mut s, &mut chooser);
    assert!(chooser.0.is_none());
    let loaded = |s: &mut Screen, code: &str| {
        let copied = s.click("复制配色");
        assert!(
            copied
                .commands
                .iter()
                .any(|c| matches!(c,egui::OutputCommand::CopyText(s) if s.contains(code))),
            "{code}"
        );
    };
    s.click("浅色");
    loaded(&mut s, "#1A60BD");
    open(&mut s, &mut chooser);
    s.click("深色");
    loaded(&mut s, "#80B7FF");
    fs::write(&file, "{").unwrap();
    s.click("重新载入");
    s.click("浅色");
    loaded(&mut s, "#1A60BD");
    let mut doc: serde_json::Value = serde_json::from_slice(bytes).unwrap();
    doc["colors"]["light"]["accent"] = "#514ABC".into();
    doc["mode"] = "light".into();
    fs::write(file, doc.to_string()).unwrap();
    s.click("重新载入");
    loaded(&mut s, "#514ABC");
    s.click("关闭文件");
    assert_eq!(s.gallery.prefs, original);
    assert_eq!(s.gallery.page.title(), "设计预览");
    s.click("外观设置");
    assert!(s.selected("松石"));
}

mod assets;
mod motion;

#[test]
fn busy_button_keeps_its_bounds_and_action_name_without_accepting_input() {
    let mut s = Screen::default();
    s.click("基础组件");
    let read = |s: &mut Screen| {
        let tree = s.tree();
        let (id, node) = tree
            .nodes
            .iter()
            .find(|(_, node)| {
                node.role() == egui::accesskit::Role::Button
                    && node
                        .label()
                        .is_some_and(|name| name.starts_with("主要按钮"))
            })
            .unwrap();
        (
            *id,
            node.bounds().unwrap(),
            node.is_busy(),
            node.is_disabled(),
            node.label().unwrap().to_owned(),
        )
    };
    let (_, original, _, _, _) = read(&mut s);
    s.click("主按钮加载中");
    let (id, busy, working, disabled, name) = read(&mut s);
    assert!(working && disabled && name.contains("处理中"));
    assert_eq!(busy, original);
    s.paint(vec![egui::Event::AccessKitActionRequest(ActionRequest {
        action: Action::Click,
        target_node: id,
        target_tree: TreeId::ROOT,
        data: None,
    })]);
    s.click("主按钮加载中");
    s.click("禁用按钮");
    let (_, unavailable, working, disabled, name) = read(&mut s);
    assert_eq!(unavailable, original);
    assert!(disabled && !working && name == "主要按钮");
    s.click("禁用按钮");
    s.click("主要按钮");
    assert!(s.tree().nodes.iter().any(|(_, node)| {
        node.role() == egui::accesskit::Role::Label
            && node.value() == Some("主要按钮 · 已触发 1 次")
    }));
}
