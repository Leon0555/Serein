use serein_native::{
    Appearance,
    egui::{self, FontId, Rect, Sense, Ui, vec2},
    ui::{self as kit, Icon},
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
    Review,
    Window,
}
#[path = "page_titles.rs"]
mod page_titles;

pub fn sidebar(
    ui: &mut Ui,
    a: Appearance,
    sidebar: kit::SidebarStyle,
    small: bool,
    narrow: bool,
    brand: &egui::TextureHandle,
    collapsed: &mut bool,
    page: &mut Page,
) {
    let compact = ui.available_height() < 615.;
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
    if sidebar.tone == kit::SidebarTone::Theme {
        egui::Image::from_texture(brand).paint_at(ui, Rect::from_center_size(at, vec2(28., 28.)));
    } else {
        // Tangent points and radii of the three drops in brand/mark-white.svg.
        for (base, tip, big, small) in [
            ((50.7, 109.0), (80.5, 66.7), 11.8, 4.25),
            ((83.8, 141.35), (123., 67.), 12.65, 4.5),
            ((140.55, 105.), (154.6, 76.7), 11.4, 3.85),
        ] {
            let from = at + vec2(base.0 - 98.5, base.1 - 108.) * 0.25;
            let to = at + vec2(tip.0 - 98.5, tip.1 - 108.) * 0.25;
            let points = (0..32)
                .map(|i| {
                    let n = egui::Vec2::angled(i as f32 * std::f32::consts::TAU / 32.);
                    if n.dot(to - from) > (big - small) * 0.25 {
                        to + n * small * 0.25
                    } else {
                        from + n * big * 0.25
                    }
                })
                .collect();
            ui.painter().add(egui::Shape::convex_polygon(
                points,
                egui::Color32::WHITE,
                egui::Stroke::NONE,
            ));
        }
    }
    if !small {
        let font = FontId::new(17., egui::TextStyle::Heading.resolve(ui.style()).family);
        kit::Workspace::sidebar_label(ui, head, "Serein Native", font, sidebar.ink(a));
    }
    ui.add_space(if compact { 4. } else { 12. });
    // Read one selection throughout a pass, including when clicking an earlier
    // row. Otherwise no row paints the marker on the frame that reverses it.
    let current = *page;
    let mut choices = |ui: &mut Ui| {
        let small = small || ui.clip_rect().width() < 132.;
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
            (Page::Review, Icon::Layers),
            (Page::Window, Icon::Monitor),
        ]
        .into_iter()
        .enumerate()
        {
            let nav = kit::navigation_item(ui, a, icon, entry.title(), current == entry, small);
            if !small && entry != Page::Window {
                kit::tooltip(&nav, |ui| {
                    kit::shortcut(ui, a, &format!("Ctrl + {}", (i + 1) % 10));
                });
            }
            if nav.clicked() {
                *page = entry;
            }
        }
    };
    let rows = 11. * (a.row as f32 - 6.).clamp(40., 50.) + 10. * ui.spacing().item_spacing.y;
    if ui.available_height() < rows {
        egui::ScrollArea::vertical()
            .id_salt("gallery-pages")
            .show(ui, choices);
    } else {
        choices(ui);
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
