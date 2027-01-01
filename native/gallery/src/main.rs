#![cfg_attr(windows, windows_subsystem = "windows")]
mod appearance;
mod assets;
mod editor;
mod examples;
mod inspector;
mod manager;
mod monitor_data;
mod monitor_table;
mod monitoring;
mod navigation;
mod preview;
#[path = "../../../templates/assets/review.rs"]
mod review;
mod trends;
use navigation::Page;
mod storage;
use storage::{Profile, Store};
#[cfg(test)]
mod monitor_tests;
#[cfg(test)]
mod tests;

use serein_native::{
    Preferences, eframe,
    egui::{self, Ui, vec2},
    ui::{self as kit, Button, Icon, Surface, color},
};

#[derive(Default)]
struct Gallery {
    surface: Surface,
    store: Option<Store>,
    collapsed: bool,
    sidebar: kit::SidebarStyle,
    prefs: Preferences,
    demo: appearance::Preview,
    brand: Option<egui::TextureHandle>,
    page: Page,
    inspector: inspector::Inspector,
    examples: examples::Examples,
    editor: editor::Records,
    assets: assets::Assets,
    manager: manager::Manager,
    preview: preview::Preview,
    trends: trends::Trends,
    monitoring: monitoring::Monitoring,
    review: review::Review,
    landscape: Option<egui::TextureHandle>,
    extra_landscape: Option<egui::TextureHandle>,
    orange_glow: Option<egui::TextureHandle>,
}

fn png(bytes: &[u8]) -> image::RgbaImage {
    image::load_from_memory_with_format(bytes, image::ImageFormat::Png)
        .expect("packaged artwork")
        .into_rgba8()
}
fn texture(ctx: &egui::Context, name: &str, bytes: &[u8]) -> egui::TextureHandle {
    let img = png(bytes);
    let size = [img.width() as usize, img.height() as usize];
    ctx.load_texture(
        name,
        egui::ColorImage::from_rgba_unmultiplied(size, &img),
        egui::TextureOptions::LINEAR,
    )
}
impl Gallery {
    fn open(path: std::path::PathBuf) -> Self {
        let editor = editor::Records::open(path.with_file_name("records.json"));
        let (store, profile) = Store::open(path);
        Self {
            editor: editor.with_width(profile.list_width),
            prefs: profile.appearance,
            collapsed: profile.collapsed,
            sidebar: profile.sidebar,
            store: Some(store),
            ..Self::default()
        }
    }
    #[cfg(test)]
    fn flush(&mut self) {
        self.store.as_mut().unwrap().flush();
    }
    fn prepare_input(&mut self, input: &mut egui::RawInput) {
        if self.page == Page::Review {
            self.review.prepare_input(input);
        } else if self.page == Page::Assets {
            self.assets.prepare_input(input);
        } else if self.page == Page::Manager {
            self.manager.prepare_input(input);
        } else {
            self.editor.prepare_input(input);
        }
    }
    #[cfg(test)]
    fn show(&mut self, ui: &mut Ui) {
        self.show_with(ui, None);
    }
    fn show_with(&mut self, ui: &mut Ui, picker: Option<&mut dyn kit::FilePicker>) {
        let landscape = self.landscape.get_or_insert_with(|| {
            texture(
                ui.ctx(),
                "themes",
                include_bytes!("../../../apps/atelier/assets/landscapes.png"),
            )
        });
        let extra = self.extra_landscape.get_or_insert_with(|| {
            texture(
                ui.ctx(),
                "themes-extra",
                include_bytes!("../../../apps/atelier/assets/landscapes-extra.png"),
            )
        });
        let a = self.surface.appearance(ui, self.prefs);
        let mut sidebar = kit::SidebarStyle::themed(self.sidebar.layout, self.prefs.theme, a.dark);
        ui.style_mut().visuals.override_text_color = Some(color(a.ink));
        ui.spacing_mut().item_spacing = vec2(10., 8.);
        let brand = self.brand.get_or_insert_with(|| {
            texture(
                ui.ctx(),
                "brand",
                include_bytes!("../../../apps/atelier/assets/brand/app.png"),
            )
        });
        let blocked = self.editor.editing()
            || self.manager.inspecting()
            || self.page == Page::Monitoring && self.monitoring.editing()
            || self.page == Page::Assets && self.assets.block_background(ui);
        if blocked {
            // The modal supplies a single scrim. Disabling the background must
            // not dim a second time or reveal the host's clear color.
            ui.disable();
            ui.set_opacity(1.);
        }
        for (key, page) in [
            (egui::Key::Num1, Page::Appearance),
            (egui::Key::Num2, Page::Controls),
            (egui::Key::Num3, Page::Tokens),
            (egui::Key::Num4, Page::Editor),
            (egui::Key::Num5, Page::Manager),
            (egui::Key::Num6, Page::Preview),
            (egui::Key::Num7, Page::Assets),
            (egui::Key::Num8, Page::Trends),
            (egui::Key::Num9, Page::Monitoring),
            (egui::Key::Num0, Page::Review),
        ] {
            if !blocked
                && !egui::Popup::is_any_open(ui.ctx())
                && ui.input_mut(|input| input.consume_key(egui::Modifiers::COMMAND, key))
            {
                self.page = page;
            }
        }
        let mut window = kit::Workspace::with_sidebar(ui, a, Some(self.collapsed), sidebar);
        if let Some(side) = &mut window.sidebar {
            navigation::sidebar(
                side,
                a,
                sidebar,
                window.condensed,
                window.narrow,
                brand,
                &mut self.collapsed,
                &mut self.page,
            );
        }
        kit::motion::page(&mut window.content, a, self.page, |content| {
            kit::header(content, a, self.page.title(), |ui| {
                if self.page == Page::Assets {
                    self.assets.actions(ui, a);
                }
                if self.page == Page::Preview {
                    self.preview.actions(ui, a, picker);
                }
                if self.page == Page::Manager {
                    self.manager.actions(ui, a);
                }
                if self.page == Page::Editor {
                    self.editor.actions(ui, a);
                }
                if self.page == Page::Window {
                    let b = kit::button(ui, a, "恢复默认", Button::Quiet, Some(Icon::Undo));
                    kit::focus_ring(ui, a, &b);
                    if b.clicked() {
                        self.sidebar = kit::SidebarStyle::default();
                    }
                }
                if self.page == Page::Appearance {
                    let b = kit::button(ui, a, "恢复默认", Button::Quiet, Some(Icon::Undo));
                    kit::focus_ring(ui, a, &b);
                    if b.clicked() {
                        self.prefs = Preferences::default();
                        self.sidebar = kit::SidebarStyle::default();
                    }
                }
                if let Some(store) = &mut self.store
                    && let Some(reloaded) = store.header(ui, a)
                {
                    self.prefs = reloaded.appearance;
                    self.sidebar = reloaded.sidebar;
                    self.collapsed = reloaded.collapsed;
                    self.editor.width = reloaded.list_width;
                }
            });
            content.add_space(2.);
            if self.page == Page::Manager {
                content.add_space(5.);
                self.manager.show(content, a);
            } else {
                egui::ScrollArea::vertical()
                    .id_salt(self.page.title())
                    .auto_shrink([false, false])
                    .show(content, |ui| {
                        ui.add_space(5.);
                        match self.page {
                            Page::Appearance => {
                                appearance::themes(
                                    ui,
                                    a,
                                    &mut self.prefs,
                                    landscape,
                                    extra,
                                    &mut self.orange_glow,
                                );
                                ui.add_space(12.);
                                appearance::editor(ui, a, &mut self.prefs, &mut self.demo);
                            }
                            Page::Window => {
                                sidebar.layout = self.sidebar.layout;
                                kit::layout_options(ui, a, &mut sidebar);
                                self.sidebar.layout = sidebar.layout;
                            }
                            Page::Assets => self.assets.show(ui, a),
                            Page::Trends => self.trends.show(ui, a),
                            Page::Monitoring => self.monitoring.show(ui, a),
                            Page::Review => self.review.show(ui, a),
                            Page::Controls => self.examples.show(ui, a),
                            Page::Tokens => self.inspector.show(ui, a),
                            Page::Editor => self.editor.show(ui, a, landscape),
                            Page::Preview => {
                                self.preview
                                    .show(ui, a, self.prefs, self.surface.reduced_motion())
                            }
                            Page::Manager => unreachable!("the grid provides its own viewport"),
                        }
                    });
            }
        });
        if self.page == Page::Editor {
            self.editor.show_notice(ui.ctx(), a);
        }
        if self.page == Page::Manager {
            self.manager.overlay(ui.ctx(), a);
        }
        if self.page == Page::Assets {
            self.assets.overlay(ui.ctx(), a);
        }
        if self.page == Page::Monitoring {
            self.monitoring.overlay(ui.ctx(), a);
        }
        let quit = self.editor.overlay(ui.ctx(), a);
        if let Some(store) = &mut self.store {
            store.tick(
                ui.ctx(),
                Profile {
                    appearance: self.prefs,
                    collapsed: self.collapsed,
                    sidebar: self.sidebar,
                    list_width: self.editor.width,
                },
                quit,
            );
        }
    }
}
impl eframe::App for Gallery {
    fn raw_input_hook(&mut self, _ctx: &egui::Context, input: &mut egui::RawInput) {
        self.prepare_input(input);
    }
    fn ui(&mut self, ui: &mut Ui, frame: &mut eframe::Frame) {
        let scheme = match self.prefs.mode {
            serein_native::Mode::System => egui::ThemePreference::System,
            serein_native::Mode::Light => egui::ThemePreference::Light,
            serein_native::Mode::Dark => egui::ThemePreference::Dark,
        };
        if ui.ctx().options(|o| o.theme_preference) != scheme {
            ui.ctx().set_theme(scheme);
        }
        let sidebar = kit::SidebarStyle::themed(
            self.sidebar.layout,
            self.prefs.theme,
            self.surface.appearance(ui, self.prefs).dark,
        );
        self.surface
            .sync_with_sidebar(ui, frame, self.prefs, sidebar);
        #[cfg(windows)]
        self.show_with(ui, Some(frame));
        #[cfg(not(windows))]
        self.show_with(ui, None);
    }
}
fn main() -> eframe::Result {
    let img = png(include_bytes!("../../../apps/atelier/assets/brand/app.png"));
    let icon = egui::IconData {
        width: img.width(),
        height: img.height(),
        rgba: img.into_raw(),
    };
    let options = eframe::NativeOptions {
        viewport: egui::ViewportBuilder::default()
            .with_icon(icon)
            .with_inner_size([1160., 760.])
            .with_min_inner_size([690., 490.]),
        renderer: eframe::Renderer::Wgpu,
        persist_window: false,
        ..Default::default()
    };
    eframe::run_native(
        "Serein Native",
        options,
        Box::new(|cc| {
            let mut gallery = Gallery::open(storage::path());
            if let Some(path) = std::env::args_os()
                .skip(1)
                .skip_while(|arg| arg != "--design")
                .nth(1)
            {
                gallery.preview.load(path.into());
                gallery.page = Page::Preview;
            }
            gallery.surface.install(&cc.egui_ctx, gallery.prefs);
            Ok(Box::new(gallery))
        }),
    )
}
