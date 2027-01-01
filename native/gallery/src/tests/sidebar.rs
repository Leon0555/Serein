use super::*;

#[test]
fn complete_themes_follow_mode_and_keep_layout() {
    let mut s = Screen::default();
    s.tree();
    s.click("窗口外观");
    assert!(
        !s.tree()
            .nodes
            .iter()
            .any(|(_, n)| n.label() == Some("侧栏配色"))
    );
    for name in ["悬浮侧栏", "沉浸侧栏", "流动凹槽", "嵌入式内容区"] {
        s.click(name);
        assert!(s.selected(name));
    }
    s.click("外观设置");
    s.click("雾影");
    for name in ["浅色", "深色"] {
        s.click(name);
        assert!(s.selected("雾影"));
        let tone = kit::SidebarStyle::themed(
            s.gallery.sidebar.layout,
            s.gallery.prefs.theme,
            name == "深色",
        )
        .tone;
        assert_eq!(tone == kit::SidebarTone::Midnight, name == "深色");
    }
    s.click("深邃");
    assert_eq!(s.gallery.prefs.theme, serein_native::Preset::Mist);
    for name in ["宝石", "橙光", "紫霭", "星海"] {
        s.click(name);
        assert!(s.selected(name));
        assert_eq!(s.gallery.sidebar.layout, kit::SidebarLayout::Inset);
    }
    s.click("经典");
    s.click("海洋");
    assert_eq!(s.gallery.prefs.theme, serein_native::Preset::Ocean);
    s.click("恢复默认");
    assert!(s.selected("落日"));
}
#[test]
fn preview_rail_migrates_without_overwriting_mode() {
    let tmp = tempfile::tempdir().unwrap();
    let path = tmp.path().join("appearance.json");
    for (old, next) in [
        ("midnight", "雾影"),
        ("ocean", "星海"),
        ("iris", "紫霭"),
        ("theme", "海洋"),
    ] {
        let data = serde_json::json!({"appearance":{"theme":"ocean","mode":"light"},"sidebar":{"tone":old,"layout":"groove"}});
        std::fs::write(&path, data.to_string()).unwrap();
        let (_, profile) = Store::open(path.clone());
        assert_eq!(profile.appearance.theme.label(), next);
        assert_eq!(profile.appearance.mode, serein_native::Mode::Light);
        assert_eq!(profile.sidebar.layout, kit::SidebarLayout::Groove);
        assert_eq!(profile.sidebar.tone, kit::SidebarTone::Theme);
    }
}
