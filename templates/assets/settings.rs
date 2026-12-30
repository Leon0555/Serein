#![cfg_attr(windows, windows_subsystem = "windows")]
// Copy to src/bin/settings.rs. The first write fails locally. A real host owns scheduling and storage.
use serein_native::{Autosave, Preset, SaveState, eframe, egui, ui as kit};
use std::time::Instant;

#[derive(Default, Clone, PartialEq)]
struct Options {
    alerts: bool,
    sound: bool,
}

struct Settings {
    surface: kit::Surface,
    start: Instant,
    queue: Autosave<Options>,
    stored: Options,
    fail_once: bool,
}

impl eframe::App for Settings {
    fn ui(&mut self, ui: &mut egui::Ui, frame: &mut eframe::Frame) {
        self.surface.sync(ui, frame, Preset::Sunset);
        let a = self.surface.appearance(ui, Preset::Sunset);
        ui.style_mut().visuals.override_text_color = Some(kit::color(a.ink));
        let mut window = kit::Workspace::new(ui, a, None);
        let mut draft = self.queue.draft().clone();
        let now = self.start.elapsed();
        egui::ScrollArea::vertical().show(&mut window.content, |ui| {
            ui.spacing_mut().item_spacing.y = 12.;
            kit::header(ui, a, "提醒设置", |_| {});
            let toggle = kit::settings_card(ui, a, |ui| {
                let toggle =
                    kit::setting_row(ui, a, kit::Icon::Layers, "任务提醒", false, |ui| {
                        kit::switch(ui, a, "任务提醒", &mut draft.alerts)
                    });
                ui.add_space(8.);
                ui.add_enabled_ui(draft.alerts, |ui| {
                    kit::checkbox(ui, a, "播放提示音", &mut draft.sound);
                });
                ui.add_space(8.);
                toggle
            });
            if draft != *self.queue.draft() {
                self.queue.edit(draft, now);
                self.queue.flush();
            }
            if let Some(job) = self.queue.next(now) {
                let result = if std::mem::take(&mut self.fail_once) {
                    Err(())
                } else {
                    self.stored = job.value;
                    Ok(())
                };
                self.queue.finish(job.id, result);
            }
            let value = if !self.stored.alerts {
                "关闭"
            } else if self.stored.sound {
                "提醒和提示音"
            } else {
                "仅提醒"
            };
            ui.label(format!("已写入的设置 · {value}"));
            ui.allocate_ui_with_layout(
                egui::vec2(ui.available_width(), a.button as f32),
                egui::Layout::left_to_right(egui::Align::Center),
                |ui| {
                    let message = match self.queue.state() {
                        SaveState::Clean => "更改后自动保存",
                        SaveState::Editing => "等待保存",
                        SaveState::Saving => "正在保存",
                        SaveState::Saved => "已保存",
                        SaveState::Failed => "保存失败，已保留修改",
                    };
                    ui.label(message);
                    if self.queue.state() == SaveState::Failed {
                        let retry = kit::button(ui, a, "重试", kit::Button::Primary, None);
                        kit::focus_ring(ui, a, &retry);
                        if retry.clicked() {
                            toggle.request_focus();
                            self.queue.retry();
                            ui.ctx().request_repaint();
                        }
                    }
                },
            );
        });
    }
}

fn main() -> eframe::Result {
    let options = eframe::NativeOptions {
        viewport: egui::ViewportBuilder::default()
            .with_inner_size([500., 330.])
            .with_min_inner_size([350., 300.]),
        ..Default::default()
    };
    eframe::run_native(
        "提醒设置",
        options,
        Box::new(|cc| {
            let app = Settings {
                surface: Default::default(),
                start: Instant::now(),
                queue: Autosave::new(Options::default()),
                stored: Options::default(),
                fail_once: true,
            };
            app.surface.install(&cc.egui_ctx, Preset::Sunset);
            Ok(Box::new(app))
        }),
    )
}
