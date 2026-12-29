use serein_native::{
    Appearance,
    egui::{self, FontId, Rect, Sense, Ui, vec2},
    ui::{self as kit, Icon, color},
};

#[derive(Default, Clone, Copy, Debug, PartialEq, Eq, Hash)]
pub enum Page {
    #[default]
    Appearance,
    Controls,
    Tokens,
    Editor,
    Manager,
    Preview,
    Assets,
    Trends,
    Monitoring,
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
            Self::Trends => "指标与趋势",
            Self::Monitoring => "实时监控",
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
    let compact = ui.available_height() < 548.;
    let mut a = a;
    if compact {
        a.row = 46;
    }
    ui.spacing_mut().item_spacing.y = if compact { 1. } else { 5. };
    let (head, _) = ui.allocate_exact_size(vec2(ui.available_width(), 48.), Sense::hover());
    let at = if small {
        head.center()
    } else {
        head.left_center() + vec2(22., 0.)
    };
    egui::Image::from_texture(brand).paint_at(ui, Rect::from_center_size(at, vec2(28., 28.)));
    if !small {
        let font = FontId::new(17., egui::TextStyle::Heading.resolve(ui.style()).family);
        kit::Workspace::sidebar_label(ui, head, "Serein Native", font, color(a.ink));
    }
    ui.add_space(if compact { 4. } else { 12. });
    // Read one selection throughout a pass, including when clicking an earlier
    // row. Otherwise no row paints the marker on the frame that reverses it.
    let current = *page;
    for (i, (entry, icon)) in [
        (Page::Appearance, Icon::Paint),
        (Page::Controls, Icon::Grid),
        (Page::Tokens, Icon::Type),
        (Page::Editor, Icon::Pencil),
        (Page::Manager, Icon::Table),
        (Page::Preview, Icon::Layers),
        (Page::Assets, Icon::Folder),
        (Page::Trends, Icon::Bolt),
        (Page::Monitoring, Icon::Clock),
    ]
    .into_iter()
    .enumerate()
    {
        let nav = kit::navigation_item(ui, a, icon, entry.title(), current == entry, small);
        if !small {
            kit::tooltip(&nav, |ui| {
                kit::shortcut(ui, a, &format!("Ctrl + {}", i + 1));
            });
        }
        if nav.clicked() {
            *page = entry;
        }
    }
    if !narrow && ui.available_height() >= 40. {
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
