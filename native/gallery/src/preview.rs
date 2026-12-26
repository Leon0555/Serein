//! Preview only. No selections or paths are written to either application's preferences.
use crate::appearance;
use serein_native::{
    Appearance, Density, Design, DesignError, Mode, Preferences,
    egui::{self, Align, Layout, RichText, Ui},
    ui::{self as kit, Button, FileKind, FilePicker, Icon, Segment, color},
};
use std::{
    fs::File,
    io::Read,
    path::{Path, PathBuf},
};

#[derive(Default)]
pub struct Preview {
    file: Option<(PathBuf, Design)>,
    mode: Option<Mode>,
    error: Option<&'static str>,
    sample: appearance::Preview,
}

fn read(path: &Path) -> Result<Design, &'static str> {
    let msg = "无法读取文件，请检查文件位置和权限";
    if !path.is_file() {
        return Err(msg);
    }
    let file = File::open(path).map_err(|_| msg)?;
    let mut bytes = Vec::new();
    file.take(Design::MAX_BYTES as u64 + 1)
        .read_to_end(&mut bytes)
        .map_err(|_| msg)?;
    Design::from_json(&bytes).map_err(|error| match error {
        DesignError::TooLarge => "请选择不超过 32 KB 的设计文件",
        DesignError::Kind => "请在 Atelier 选择「设计值 JSON」导出",
        DesignError::Version => "暂不支持此版本的设计值",
        DesignError::Syntax | DesignError::Values => "文件损坏或设计值不兼容，请重新导出",
    })
}

impl Preview {
    pub fn load(&mut self, path: PathBuf) {
        match read(&path) {
            Ok(design) => {
                *self = Self {
                    file: Some((path, design)),
                    ..Self::default()
                }
            }
            Err(error) => self.error = Some(error),
        }
    }
    pub fn actions(&mut self, ui: &mut Ui, a: Appearance, picker: Option<&mut dyn FilePicker>) {
        let open = ui.input_mut(|i| i.consume_key(egui::Modifiers::COMMAND, egui::Key::O));
        match kit::file_input(
            ui,
            a,
            "打开设计",
            Button::Primary,
            FileKind::Design,
            picker,
            open,
        ) {
            Ok(Some(path)) => self.load(path),
            Ok(None) => {}
            Err(_) => self.error = Some("无法打开文件选择器，请重试"),
        }
        if let Some((path, _)) = &self.file {
            let refresh = kit::button(ui, a, "重新载入", Button::Secondary, Some(Icon::Refresh));
            kit::focus_ring(ui, a, &refresh);
            if refresh.clicked()
                || ui.input_mut(|i| i.consume_key(egui::Modifiers::COMMAND, egui::Key::R))
            {
                self.load(path.clone());
            }
        }
    }
    fn source(&mut self, ui: &mut Ui, a: Appearance) {
        kit::settings_card(ui, a, |ui| {
            ui.add_space(10.);
            let name = self
                .file
                .as_ref()
                .and_then(|(path, _)| path.file_name())
                .map(|v| v.to_string_lossy().into_owned());
            ui.horizontal(|ui| {
                let width = ui.available_width() - if name.is_some() { 112. } else { 0. };
                ui.allocate_ui_with_layout(
                    egui::vec2(width, 45.),
                    Layout::top_down(Align::Min),
                    |ui| {
                        ui.add(
                            egui::Label::new(
                                RichText::new(name.as_deref().unwrap_or("当前外观"))
                                    .strong()
                                    .size(a.body as f32)
                                    .color(color(a.ink)),
                            )
                            .truncate(),
                        );
                        ui.add_space(6.);
                        let text = self.error.unwrap_or(if name.is_some() {
                            "仅在这里预览，外观设置保持不变"
                        } else {
                            "在 Atelier 工作台导出「设计值 JSON」，再打开文件查看效果"
                        });
                        let text = if self.error.is_some() && name.is_some() {
                            format!("{text}，已保留上次预览")
                        } else {
                            text.to_owned()
                        };
                        ui.label(RichText::new(text).size(a.caption as f32).color(color(
                            if self.error.is_some() {
                                a.negative
                            } else {
                                a.muted
                            },
                        )));
                    },
                );
                if name.is_some() {
                    ui.with_layout(Layout::right_to_left(Align::Center), |ui| {
                        let close =
                            kit::button(ui, a, "关闭文件", Button::Quiet, Some(Icon::Close));
                        kit::focus_ring(ui, a, &close);
                        if close.clicked() {
                            *self = Self::default();
                        }
                    });
                }
            });
            ui.add_space(10.);
        });
    }
    pub fn show(&mut self, ui: &mut Ui, a: Appearance, fallback: Preferences, reduced: bool) {
        self.source(ui, a);
        ui.add_space(18.);
        let p = self
            .file
            .as_ref()
            .map_or(fallback, |(_, d)| d.preferences());
        let dark = ui.ctx().system_theme() == Some(egui::Theme::Dark);
        let mode = self.mode.unwrap_or(p.mode);
        let current = match &self.file {
            Some((_, design)) => design.with_mode(mode).resolve(dark, reduced),
            None => Preferences { mode, ..p }.resolve(dark, reduced),
        };
        let mut tile = |ui: &mut Ui| {
            appearance::section(ui, a, "实时预览", |ui| {
                kit::segments(
                    ui,
                    a,
                    "scheme-preview",
                    &mut self.mode,
                    &[
                        Segment::new(None, "原样"),
                        Segment::new(Some(Mode::Light), "浅色").icon(Icon::Sun),
                        Segment::new(Some(Mode::Dark), "深色").icon(Icon::Moon),
                    ],
                );
            });
            ui.add_space(5.);
            kit::design_preview(ui, current, |ui| self.sample.tile(ui, current, p.theme));
        };
        if ui.available_width() < 790. {
            tile(ui);
            ui.add_space(15.);
            values(ui, a, current, p);
        } else {
            ui.spacing_mut().item_spacing.x = 22.;
            ui.columns(2, |col| {
                values(&mut col[0], a, current, p);
                tile(&mut col[1]);
            });
        }
    }
}

fn values(ui: &mut Ui, a: Appearance, sample: Appearance, p: Preferences) {
    appearance::section(ui, a, "设计值", |_| {});
    ui.add_space(5.);
    let density = match p.density {
        Density::Compact => "紧凑",
        Density::Standard => "标准",
        Density::Relaxed => "舒适",
    };
    let mode = match p.mode {
        Mode::System => "跟随系统",
        Mode::Light => "浅色",
        Mode::Dark => "深色",
    };
    let labels = [
        (
            Icon::Palette,
            "主题",
            format!("{} · {mode}", p.theme.label()),
        ),
        (
            Icon::Sliders,
            "界面密度",
            format!("{density} · {} px", sample.row),
        ),
        (
            Icon::Radius,
            "卡片圆角",
            format!("{} px", sample.card_radius),
        ),
        (
            Icon::Box,
            "控件圆角",
            format!("{} px", sample.control_radius),
        ),
        (
            Icon::Bolt,
            "动效",
            if sample.duration_ms == 0 {
                "关闭".into()
            } else {
                format!("{} ms", sample.duration_ms)
            },
        ),
    ];
    let rail = Appearance {
        row: sample.row,
        ..a
    };
    kit::settings_card(ui, a, |ui| {
        for (index, (icon, label, value)) in labels.into_iter().enumerate() {
            kit::setting_row(ui, rail, icon, label, index == 4, |ui| {
                ui.label(
                    RichText::new(value)
                        .color(color(a.muted))
                        .size(a.body as f32),
                );
            });
        }
    });
}
