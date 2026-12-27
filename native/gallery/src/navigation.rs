use serein_native::{
    Appearance,
    egui::{self, Align2, FontId, Rect, Sense, Ui, vec2},
    ui::{self as kit, Icon, color},
};

#[derive(Default, Clone, Copy, PartialEq, Eq)]
pub enum Page {
    #[default]
    Appearance,
    Controls,
    Tokens,
    Editor,
    Manager,
    Preview,
    Assets,
}
impl Page {
    pub fn title(self) -> &'static str {
        match self {
            Self::Appearance => "外观设置",
            Self::Controls => "基础组件",
            Self::Tokens => "颜色与排版",
            Self::Editor => "创建与编辑",
            Self::Manager => "记录管理",
            Self::Preview => "设计预览",
            Self::Assets => "素材库",
        }
    }
}

pub fn sidebar(
    ui: &mut Ui,
    a: Appearance,
    small: bool,
    narrow: bool,
    brand: &egui::TextureHandle,
    collapsed: &mut bool,
    page: &mut Page,
) {
    ui.spacing_mut().item_spacing.y = 5.;
    let (head, _) = ui.allocate_exact_size(vec2(ui.available_width(), 48.), Sense::hover());
    let at = if small {
        head.center()
    } else {
        head.left_center() + vec2(22., 0.)
    };
    egui::Image::from_texture(brand).paint_at(ui, Rect::from_center_size(at, vec2(28., 28.)));
    if !small {
        let font = FontId::new(17., egui::TextStyle::Heading.resolve(ui.style()).family);
        ui.painter().text(
            at + vec2(22., 0.),
            Align2::LEFT_CENTER,
            "Serein Native",
            font,
            color(a.ink),
        );
    }
    ui.add_space(12.);
    for (i, (entry, icon)) in [
        (Page::Appearance, Icon::Paint),
        (Page::Controls, Icon::Grid),
        (Page::Tokens, Icon::Type),
        (Page::Editor, Icon::Pencil),
        (Page::Manager, Icon::Table),
        (Page::Preview, Icon::Layers),
        (Page::Assets, Icon::Folder),
    ]
    .into_iter()
    .enumerate()
    {
        let nav = kit::navigation_item(ui, a, icon, entry.title(), *page == entry, small);
        if !small {
            kit::tooltip(&nav, |ui| {
                kit::shortcut(ui, a, &format!("Ctrl + {}", i + 1));
            });
        }
        if nav.clicked() {
            *page = entry;
        }
    }
    if !narrow {
        ui.add_space((ui.available_height() - 50.).max(0.));
        let label = if *collapsed {
            "展开侧栏"
        } else {
            "收起侧栏"
        };
        if kit::navigation_item(ui, a, Icon::Sidebar, label, false, small).clicked() {
            *collapsed = !*collapsed;
        }
    }
}
