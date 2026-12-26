#![cfg_attr(windows, windows_subsystem = "windows")]

mod host;
#[cfg(test)]
mod tests;
use serde::Deserialize;
use serein_native::{
    Appearance, Mode, Preferences, Preset, eframe,
    egui::{self, Align, Layout, RichText, Ui},
    ui::{self as kit, Button, Icon, Segment, color},
};
use std::path::PathBuf;

#[derive(Deserialize)]
struct Project {
    name: String,
    theme: Preset,
}

// Replace this feature with your own. Nothing in the kit upgrades src/.
#[derive(Default)]
struct Card {
    title: String,
    path: Option<PathBuf>,
    include_path: bool,
    error: bool,
    copied_until: f64,
}
impl Card {
    fn show(
        &mut self,
        ui: &mut Ui,
        a: Appearance,
        picker: &mut dyn kit::FilePicker,
        composing: bool,
    ) {
        let open =
            !composing && ui.input_mut(|i| i.consume_key(egui::Modifiers::COMMAND, egui::Key::O));
        let copy = !composing
            && ui.input_mut(|i| i.consume_key(egui::Modifiers::COMMAND, egui::Key::Enter));
        let id = ui.make_persistent_id("title");
        kit::settings_card(ui, a, |ui| {
            ui.add_space(13.);
            ui.horizontal(|ui| {
                let value = self
                    .path
                    .as_ref()
                    .and_then(|p| p.file_name())
                    .map(|n| n.to_string_lossy().into_owned());
                let width = (ui.available_width() - 120.).max(100.);
                ui.allocate_ui_with_layout(
                    egui::vec2(width, a.button as f32),
                    Layout::left_to_right(Align::Center),
                    |ui| {
                        let label = if self.error {
                            "无法选择文件，请重试"
                        } else {
                            value.as_deref().unwrap_or("尚未选择文件")
                        };
                        ui.add(
                            egui::Label::new(RichText::new(label).color(color(if self.error {
                                a.negative
                            } else {
                                a.ink
                            })))
                            .truncate(),
                        );
                    },
                );
                ui.with_layout(
                    Layout::right_to_left(Align::Center),
                    |ui| match kit::file_input(
                        ui,
                        a,
                        "选择文件",
                        Button::Secondary,
                        kit::FileKind::Any,
                        Some(picker),
                        open,
                    ) {
                        Ok(Some(file)) => {
                            self.title = file
                                .file_stem()
                                .unwrap_or_default()
                                .to_string_lossy()
                                .into_owned();
                            self.path = Some(file);
                            self.error = false;
                            self.copied_until = 0.;
                            kit::Field::reset(ui.ctx(), id);
                            ui.memory_mut(|m| m.request_focus(id));
                        }
                        Ok(None) => {}
                        Err(_) => self.error = true,
                    },
                );
            });
            ui.add_space(14.);
            kit::rule(ui, a);
            ui.add_space(14.);
            ui.spacing_mut().item_spacing.y = 6.;
            let field = kit::Field {
                id,
                label: "显示名称",
                hint: "可直接输入，或从文件名填入",
                error: None,
            };
            if field.text(ui, a, &mut self.title).changed() {
                self.copied_until = 0.;
            }
            ui.add_space(5.);
            ui.horizontal(|ui| {
                let before = self.include_path;
                ui.add_enabled_ui(self.path.is_some(), |ui| {
                    kit::checkbox(ui, a, "附上完整路径", &mut self.include_path);
                });
                if before != self.include_path {
                    self.copied_until = 0.;
                }
                ui.with_layout(Layout::right_to_left(Align::Center), |ui| {
                    let now = ui.input(|i| i.time);
                    let copied = now < self.copied_until;
                    let enabled = !self.title.trim().is_empty();
                    let response = ui
                        .add_enabled_ui(enabled, |ui| {
                            let b = kit::button(
                                ui,
                                a,
                                if copied { "已复制" } else { "复制信息" },
                                Button::Primary,
                                Some(if copied { Icon::Check } else { Icon::Copy }),
                            );
                            kit::focus_ring(ui, a, &b);
                            b
                        })
                        .inner;
                    if enabled && (copy || response.clicked()) {
                        let mut text = self.title.trim().to_owned();
                        if self.include_path
                            && let Some(path) = &self.path
                        {
                            text.push_str(&format!("\n{}", path.display()));
                        }
                        ui.ctx().copy_text(text);
                        self.copied_until = now + 1.5;
                        ui.ctx()
                            .request_repaint_after(std::time::Duration::from_millis(1510));
                    }
                });
            });
            ui.add_space(12.);
        });
    }
}

struct App {
    prefs: Preferences,
    surface: kit::Surface,
    card: Card,
    ime: kit::Composition,
    save_error: bool,
}
impl eframe::App for App {
    fn raw_input_hook(&mut self, _: &egui::Context, input: &mut egui::RawInput) {
        self.ime = kit::guard_ime(input, self.ime.active);
    }
    fn ui(&mut self, ui: &mut Ui, frame: &mut eframe::Frame) {
        self.surface.sync(ui, frame, self.prefs);
        let a = self.surface.appearance(ui, self.prefs);
        let mut window = kit::Workspace::new(ui, a, None);
        let content = &mut window.content;
        content.style_mut().visuals.override_text_color = Some(color(a.ink));
        let before = self.prefs.mode;
        kit::header(content, a, "文件名片", |ui| {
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
                #[cfg(windows)]
                self.card.show(ui, a, frame, self.ime.handling);
                ui.add_space(9.);
                ui.label(
                    RichText::new("Ctrl + O  选择文件        Ctrl + Enter  复制信息")
                        .size(a.caption as f32)
                        .color(color(a.muted)),
                );
                let retry = self.save_error
                    && kit::button(ui, a, "外观未保存，重试", Button::Quiet, Some(Icon::Undo))
                        .clicked();
                if self.prefs.mode != before || retry {
                    self.save_error = host::save(&host::preferences(), self.prefs.mode).is_err();
                }
            });
    }
}
fn main() -> eframe::Result {
    let project: Project =
        serde_json::from_str(include_str!("../project.json")).expect("project.json");
    let options = eframe::NativeOptions {
        viewport: egui::ViewportBuilder::default()
            .with_inner_size([624., 374.])
            .with_min_inner_size([520., 360.]),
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
                card: Card::default(),
                ime: Default::default(),
                save_error,
            }))
        }),
    )
}
