#![cfg_attr(windows, windows_subsystem = "windows")]
//! Copy this file into an ordinary Cargo application's src/main.rs.
//! Pass an Atelier design tokens JSON file as the optional first argument.
use serein_native::{
    Design, Preset, eframe, egui,
    ui::{self as kit, Button, Icon},
};

struct Example {
    surface: kit::Surface,
    design: Design,
    count: u32,
}

impl eframe::App for Example {
    fn ui(&mut self, ui: &mut egui::Ui, frame: &mut eframe::Frame) {
        self.surface.sync(ui, frame, self.design);
        let a = self.surface.appearance(ui, self.design);
        let mut window = kit::Workspace::new(ui, a, None);
        let content = &mut window.content;
        kit::header(content, a, "计数器", |ui| {
            let button = kit::button(ui, a, "加一", Button::Primary, Some(Icon::Plus));
            kit::focus_ring(ui, a, &button);
            if button.clicked() {
                self.count = self.count.saturating_add(1);
            }
        });
        kit::settings_card(content, a, |ui| {
            kit::setting_row(ui, a, Icon::Layers, "当前数值", true, |ui| {
                ui.colored_label(kit::color(a.accent), self.count.to_string());
            });
        });
    }
}

fn main() -> Result<(), Box<dyn std::error::Error>> {
    use std::io::Read;
    let design = if let Some(path) = std::env::args_os().nth(1) {
        let mut bytes = Vec::new();
        std::fs::File::open(path)?
            .take(Design::MAX_BYTES as u64 + 1)
            .read_to_end(&mut bytes)?;
        Design::from_json(&bytes)?
    } else {
        Preset::Ocean.into()
    };
    let options = eframe::NativeOptions {
        viewport: egui::ViewportBuilder::default()
            .with_inner_size([476., 200.])
            .with_min_inner_size([416., 184.]),
        ..Default::default()
    };
    eframe::run_native(
        "Counter",
        options,
        Box::new(move |cc| {
            let surface = kit::Surface::default();
            surface.install(&cc.egui_ctx, design);
            Ok(Box::new(Example {
                surface,
                design,
                count: 0,
            }))
        }),
    )?;
    Ok(())
}
