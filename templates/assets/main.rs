#![cfg_attr(windows, windows_subsystem = "windows")]

mod assets;
mod host;
use assets::Assets;
use serde::Deserialize;
use serein_native::{
    Mode, Preferences, Preset, eframe,
    egui::{self, Ui},
    ui::{self as kit, Button, Icon, Segment, color},
};

#[derive(Deserialize)]
struct Project {
    name: String,
    theme: Preset,
}

struct App {
    prefs: Preferences,
    surface: kit::Surface,
    library: Assets,
    save_error: bool,
}
impl eframe::App for App {
    fn raw_input_hook(&mut self, _: &egui::Context, input: &mut egui::RawInput) {
        self.library.prepare_input(input);
    }
    fn ui(&mut self, ui: &mut Ui, frame: &mut eframe::Frame) {
        self.surface.sync(ui, frame, self.prefs);
        let a = self.surface.appearance(ui, self.prefs);
        if self.library.block_background(ui) {
            ui.disable();
            ui.set_opacity(1.);
        }
        let mut window = kit::Workspace::new(ui, a, None);
        let content = &mut window.content;
        content.style_mut().visuals.override_text_color = Some(color(a.ink));
        let before = self.prefs.mode;
        kit::header(content, a, "素材库", |ui| {
            self.library.actions(ui, a);
            kit::segments(
                ui,
                a,
                "scheme",
                &mut self.prefs.mode,
                &[
                    Segment::new(Mode::System, "跟随系统").icon(Icon::Monitor),
                    Segment::new(Mode::Light, "浅色").icon(Icon::Sun),
                    Segment::new(Mode::Dark, "深色").icon(Icon::Moon),
                ],
            );
        });
        content.add_space(8.);
        egui::ScrollArea::vertical()
            .auto_shrink([false, true])
            .show(content, |ui| {
                ui.add_space(4.);
                self.library.show(ui, a);
                let retry = self.save_error
                    && kit::button(ui, a, "外观未保存，重试", Button::Quiet, Some(Icon::Undo))
                        .clicked();
                if self.prefs.mode != before || retry {
                    self.save_error = host::save(&host::preferences(), self.prefs.mode).is_err();
                }
            });
        self.library.overlay(ui.ctx(), a);
    }
}
fn main() -> eframe::Result {
    let project: Project =
        serde_json::from_str(include_str!("../project.json")).expect("project.json");
    let options = eframe::NativeOptions {
        viewport: egui::ViewportBuilder::default()
            .with_inner_size([1040., 586.])
            .with_min_inner_size([680., 490.]),
        persist_window: false,
        ..Default::default()
    };
    eframe::run_native(
        &project.name,
        options,
        Box::new(move |cc| {
            let loaded = host::load(&host::preferences());
            let save_error = loaded.is_err();
            let prefs = Preferences {
                mode: loaded.unwrap_or_default(),
                ..project.theme.into()
            };
            let surface = kit::Surface::default();
            surface.install(&cc.egui_ctx, prefs);
            Ok(Box::new(App {
                prefs,
                surface,
                library: Assets::default(),
                save_error,
            }))
        }),
    )
}
