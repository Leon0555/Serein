#![cfg_attr(windows, windows_subsystem = "windows")]
// Copy into src/bin/basics.rs. The records and the retry are local examples.
use serein_native::{Preset, eframe, egui, ui as kit};

#[derive(Default)]
struct Library {
    surface: kit::Surface,
    search: String,
    category: Option<u8>,
    starred: bool,
    failed: bool,
    composing: bool,
}

impl eframe::App for Library {
    fn raw_input_hook(&mut self, _: &egui::Context, input: &mut egui::RawInput) {
        self.composing = kit::guard_ime(input, self.composing).active;
    }

    fn ui(&mut self, ui: &mut egui::Ui, frame: &mut eframe::Frame) {
        self.surface.sync(ui, frame, Preset::Sunset);
        let a = self.surface.appearance(ui, Preset::Sunset);
        ui.style_mut().visuals.override_text_color = Some(kit::color(a.ink));
        let mut window = kit::Workspace::new(ui, a, None);
        egui::ScrollArea::vertical().show(&mut window.content, |ui| {
            ui.spacing_mut().item_spacing.y = 10.;
            let search = ui.make_persistent_id("search");
            kit::header(ui, a, "项目记录", |ui| {
                let demo = ui
                    .add_enabled_ui(!self.failed, |ui| {
                        kit::button(ui, a, "模拟加载失败", kit::Button::Quiet, None)
                    })
                    .inner;
                kit::focus_ring(ui, a, &demo);
                if demo.clicked() {
                    self.failed = true;
                    ui.memory_mut(|m| m.request_focus(search));
                }
            });
            kit::settings_card(ui, a, |ui| {
                ui.add_space(10.);
                kit::Field {
                    id: search,
                    label: "搜索记录",
                    hint: "输入记录名称",
                    error: None,
                }
                .text(ui, a, &mut self.search);
                ui.add_space(10.);
                kit::Selector {
                    id: ui.make_persistent_id("category"),
                    label: "分类",
                    placeholder: "全部分类",
                    options: &[(0, "全部分类"), (1, "设计"), (2, "笔记")],
                    searchable: true,
                }
                .show(ui, a, &mut self.category);
                kit::setting_row(ui, a, kit::Icon::Layers, "显示范围", true, |ui| {
                    kit::radios(
                        ui,
                        a,
                        "scope",
                        &mut self.starred,
                        &[(false, "全部"), (true, "仅收藏")],
                    );
                });
            });
            let query = self.search.trim().to_lowercase();
            let rows = [
                ("落日配色", 1, true),
                ("海报排版", 1, false),
                ("读书笔记", 2, true),
            ];
            let matches: Vec<_> = rows
                .into_iter()
                .filter(|(title, category, star)| {
                    self.category.is_none_or(|id| id == 0 || id == *category)
                        && (!self.starred || *star)
                        && title.to_lowercase().contains(&query)
                })
                .collect();
            let empty = matches.is_empty();
            kit::card(a).show(ui, |ui| {
                ui.set_width(ui.available_width());
                if self.failed || empty {
                    let (state, message, action) = if self.failed {
                        (kit::Status::Error, "记录加载失败", "重试")
                    } else {
                        (kit::Status::NoResults, "没有匹配的记录", "清除筛选")
                    };
                    if kit::status_panel(ui, a, state, message, "", Some(action)) {
                        if self.failed {
                            self.failed = false;
                        } else {
                            self.search.clear();
                            kit::Field::reset(ui.ctx(), search);
                            self.category = None;
                            self.starred = false;
                        }
                        ui.memory_mut(|m| m.request_focus(search));
                        ui.ctx().request_repaint();
                    }
                } else {
                    for (name, category, _) in matches {
                        ui.horizontal(|ui| {
                            ui.label(name);
                            ui.with_layout(
                                egui::Layout::right_to_left(egui::Align::Center),
                                |ui| {
                                    ui.colored_label(
                                        kit::color(a.muted),
                                        if category == 1 { "设计" } else { "笔记" },
                                    );
                                },
                            );
                        });
                    }
                }
            });
        });
    }
}

fn main() -> eframe::Result {
    let options = eframe::NativeOptions {
        viewport: egui::ViewportBuilder::default()
            .with_inner_size([540., 530.])
            .with_min_inner_size([365., 410.]),
        ..Default::default()
    };
    eframe::run_native(
        "项目记录",
        options,
        Box::new(|cc| {
            let app = Library::default();
            app.surface.install(&cc.egui_ctx, Preset::Sunset);
            Ok(Box::new(app))
        }),
    )
}
