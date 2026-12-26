#![cfg_attr(windows, windows_subsystem = "windows")]

use egui::{Align, Color32, FontId, Frame, Layout, RichText, Ui};
use serein_native::{
    Appearance, Preset, eframe, egui,
    ui::{self as kit, Button, Icon, Row, Selection, Surface, color},
};

const PRESET: Preset = Preset::Sunset;

struct Swatch {
    name: String,
    rgb: Color32,
}

impl Swatch {
    fn hex(&self) -> String {
        format!(
            "#{:02X}{:02X}{:02X}",
            self.rgb.r(),
            self.rgb.g(),
            self.rgb.b()
        )
    }

    fn foreground(&self) -> Color32 {
        let [r, g, b, _] = egui::Rgba::from(self.rgb).to_array();
        let light = 0.2126 * r + 0.7152 * g + 0.0722 * b;
        if (light + 0.05).powi(2) > 0.0525 {
            Color32::BLACK
        } else {
            Color32::WHITE
        }
    }
}

struct Draft {
    value: String,
    invalid: bool,
    focus: bool,
    composing: bool,
}

struct Palette {
    draft: Option<Draft>,
    restore_add: bool,
    reveal: bool,
    copied_until: f64,
    height: f32,
    surface: Surface,
    colors: Vec<Swatch>,
    selected: usize,
}

impl Default for Palette {
    fn default() -> Self {
        let colors = [
            ("余晖", 0xFF9968FF),
            ("潮汐", 0x3977C6FF),
            ("松影", 0x307F72FF),
            ("藤萝", 0xA397CCFF),
            ("夜航", 0x293654FF),
        ]
        .into_iter()
        .map(|(name, rgb)| Swatch {
            name: name.into(),
            rgb: color(rgb),
        })
        .collect();
        Self {
            surface: Surface::default(),
            colors,
            selected: 0,
            draft: None,
            restore_add: false,
            reveal: false,
            copied_until: 0.0,
            height: 0.0,
        }
    }
}

impl Palette {
    fn prepare_input(&mut self, input: &mut egui::RawInput) {
        if let Some(draft) = &mut self.draft {
            draft.composing = kit::guard_ime(input, draft.composing).active;
        }
    }

    fn show(&mut self, ui: &mut Ui) {
        let a = self.surface.appearance(ui, PRESET);
        let mut opening = false;
        kit::page(ui, a, self.draft.is_some(), |ui| {
            kit::header(ui, a, "配色预览", |ui| {
                let add = kit::button(ui, a, "添加颜色", Button::Secondary, Some(Icon::Plus));
                if self.restore_add {
                    add.request_focus();
                    self.restore_add = false;
                }
                kit::focus_ring(ui, a, &add);
                opening = add.clicked();
            });
            let size = ui.available_size();
            let width = (size.x * 0.35).clamp(208.0, 340.0);
            let gap = 16.0;
            let shrinking = size.y < self.height;
            self.height = size.y;
            ui.horizontal_top(|ui| {
                ui.spacing_mut().item_spacing.x = gap;
                kit::panel(ui, a, egui::vec2(width, size.y), |ui| {
                    ui.horizontal(|ui| {
                        kit::title(ui, a, "本次色板");
                        ui.with_layout(Layout::right_to_left(Align::Center), |ui| {
                            ui.colored_label(
                                color(a.muted),
                                RichText::new(format!("{} 种颜色", self.colors.len())).small(),
                            );
                        });
                    });
                    kit::rule(ui, a);
                    kit::list(ui, a, "colors", |ui| {
                        for (i, swatch) in self.colors.iter().enumerate() {
                            let row = Row {
                                label: &swatch.name,
                                selection: Selection::Choice {
                                    selected: self.selected == i,
                                    swatch: Some(swatch.rgb),
                                },
                                divider: i + 1 < self.colors.len(),
                            };
                            let (hit, []) = row.show(ui, a, i, []);
                            if (self.reveal || shrinking) && self.selected == i {
                                if self.reveal {
                                    hit.request_focus();
                                }
                                hit.scroll_to_me(None);
                                self.reveal = false;
                            }
                            kit::focus_ring(ui, a, &hit);
                            let moved = matches!(
                                hit.focused_via(),
                                Some(egui::FocusDirection::Up | egui::FocusDirection::Down)
                            );
                            if hit.clicked() || (moved && self.selected != i) {
                                self.selected = i;
                                self.copied_until = 0.0;
                                hit.scroll_to_me(None);
                                ui.ctx().request_repaint();
                            }
                        }
                    });
                });
                kit::panel(ui, a, egui::vec2(size.x - width - gap, size.y), |ui| {
                    self.preview(ui, a);
                });
            });
        });
        if opening {
            egui::text_edit::TextEditState::default().store(ui.ctx(), egui::Id::unique("hex"));
            self.draft = Some(Draft {
                value: String::new(),
                invalid: false,
                focus: true,
                composing: false,
            });
            ui.ctx().request_repaint();
        }
        self.dialog(ui.ctx(), a);
    }

    fn dialog(&mut self, ctx: &egui::Context, a: Appearance) {
        let Some(draft) = &mut self.draft else {
            return;
        };
        let id = egui::Id::unique("hex");
        let mut cancel = false;
        let mut submit = false;
        let modal = kit::dialog(ctx, a, egui::Id::unique("add-color"), "添加颜色", |ui| {
            ui.add_space(4.0);
            if draft.focus {
                ui.memory_mut(|m| m.request_focus(id));
            }
            let field = kit::Field {
                id,
                label: "HEX 色值",
                hint: "例如 #E58661",
                error: draft
                    .invalid
                    .then_some("请输入 6 位十六进制色值，如 #E58661"),
            };
            let response = field.show(ui, a, &mut draft.value);
            if response.changed() {
                draft.invalid = false;
            }
            if draft.focus {
                draft.focus = !ui.memory(|m| m.has_focus(id));
                if draft.focus {
                    ctx.request_repaint();
                }
            }
            submit = response.has_focus()
                && ui.input_mut(|i| i.consume_key(egui::Modifiers::NONE, egui::Key::Enter));
            kit::footer(ui, a, |ui| {
                let add = kit::button(ui, a, "添加", Button::Primary, None);
                let back = kit::button(ui, a, "取消", Button::Secondary, None);
                kit::focus_ring(ui, a, &add);
                kit::focus_ring(ui, a, &back);
                cancel = back.clicked();
                submit |= add.clicked();
            });
        });
        if cancel || modal.should_close() {
            self.draft = None;
            self.restore_add = true;
        } else if submit && !draft.composing {
            let value = draft.value.trim();
            let digits = value.strip_prefix('#').unwrap_or(value);
            if digits.len() == 6
                && digits.bytes().all(|b| b.is_ascii_hexdigit())
                && let Ok(rgb) = u32::from_str_radix(digits, 16)
            {
                let rgb = color((rgb << 8) | 0xff);
                self.selected = self
                    .colors
                    .iter()
                    .position(|s| s.rgb == rgb)
                    .unwrap_or_else(|| {
                        self.colors.push(Swatch {
                            name: format!("#{digits}").to_uppercase(),
                            rgb,
                        });
                        self.colors.len() - 1
                    });
                self.reveal = true;
                self.copied_until = 0.0;
                self.draft = None;
            } else {
                draft.invalid = true;
                draft.focus = true;
            }
        } else {
            return;
        }
        ctx.request_repaint();
    }

    fn preview(&mut self, ui: &mut Ui, a: Appearance) {
        let item = &self.colors[self.selected];
        let ink = item.foreground();
        let width = ui.available_width();
        // A title row, divider, value row and the spacing between them.
        let height = (ui.available_height()
            - (2.0 * a.button as f32 + 1.0 + 4.0 * ui.spacing().item_spacing.y))
            .max(112.0);
        Frame::new()
            .fill(item.rgb)
            .corner_radius(a.control_radius as u8)
            .show(ui, |ui| {
                ui.set_width(width);
                ui.set_height(height);
                ui.with_layout(
                    Layout::centered_and_justified(egui::Direction::TopDown),
                    |ui| {
                        let face = egui::TextStyle::Heading.resolve(ui.style()).family;
                        ui.label(
                            RichText::new("Aa")
                                .font(FontId::new((height * 0.44).min(144.0), face))
                                .color(ink),
                        );
                    },
                );
            });
        ui.add_space(8.0);
        ui.horizontal(|ui| {
            kit::title(
                ui,
                a,
                if item.name.starts_with('#') {
                    "自选色"
                } else {
                    &item.name
                },
            );
            ui.with_layout(Layout::right_to_left(Align::Center), |ui| {
                let now = ui.input(|i| i.time);
                let copied = now < self.copied_until;
                let (label, icon) = if copied {
                    ui.ctx()
                        .request_repaint_after(std::time::Duration::from_secs_f64(
                            self.copied_until - now,
                        ));
                    ("复制成功", Icon::Check)
                } else {
                    ("复制色值", Icon::Copy)
                };
                let copy = kit::button(ui, a, label, Button::Primary, Some(icon));
                kit::focus_ring(ui, a, &copy);
                if copy.clicked() {
                    ui.ctx().copy_text(item.hex());
                    self.copied_until = now + 1.25;
                    ui.ctx().request_repaint();
                }
            });
        });
        kit::rule(ui, a);
        ui.horizontal(|ui| {
            ui.colored_label(color(a.muted), "HEX");
            ui.label(item.hex());
            ui.with_layout(Layout::right_to_left(Align::Center), |ui| {
                ui.colored_label(
                    color(a.muted),
                    format!(
                        "RGB   {}   {}   {}",
                        item.rgb.r(),
                        item.rgb.g(),
                        item.rgb.b()
                    ),
                );
            });
        });
    }
}

impl eframe::App for Palette {
    fn raw_input_hook(&mut self, _: &egui::Context, input: &mut egui::RawInput) {
        self.prepare_input(input);
    }

    fn clear_color(&self, visuals: &egui::Visuals) -> [f32; 4] {
        color(PRESET.resolve(visuals.dark_mode, false).rail).to_normalized_gamma_f32()
    }
    fn ui(&mut self, ui: &mut Ui, frame: &mut eframe::Frame) {
        self.surface.sync(ui, frame, PRESET);
        self.show(ui);
    }
}

/// Three overlapping color chips for the native caption and task switcher.
fn palette_icon() -> egui::IconData {
    let mut rgba = Vec::with_capacity(64 * 64 * 4);
    for y in 0..64 {
        for x in 0..64 {
            let point = egui::vec2(x as f32 + 0.5, y as f32 + 0.5);
            let mut pixel = [0; 4];
            for (cx, cy, rgb) in [
                (21., 21., 0xFF9968FF),
                (43., 21., 0x88BEF5FF),
                (32., 41., 0xA794E6FF),
            ] {
                let d = (point - egui::vec2(cx, cy)).length();
                if d < 20.0 {
                    pixel = color(rgb).to_array();
                    pixel[3] = ((20.0 - d).min(1.0) * 255.0) as u8;
                }
            }
            rgba.extend_from_slice(&pixel);
        }
    }
    egui::IconData {
        width: 64,
        height: 64,
        rgba,
    }
}

fn main() -> eframe::Result {
    let options = eframe::NativeOptions {
        viewport: egui::ViewportBuilder::default()
            .with_icon(palette_icon())
            .with_inner_size([800.0, 500.0])
            .with_min_inner_size([660.0, 420.0]),
        renderer: eframe::Renderer::Glow,
        persist_window: false,
        ..Default::default()
    };
    eframe::run_native(
        "色笺 · Serein Palette",
        options,
        Box::new(|cc| {
            let app = Palette::default();
            app.surface.install(&cc.egui_ctx, PRESET);
            Ok(Box::new(app))
        }),
    )
}

#[cfg(test)]
mod tests;
