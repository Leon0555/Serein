#![cfg_attr(windows, windows_subsystem = "windows")]
// Copy to src/bin/inspector.rs. Edits are kept in this window only.
use kit::{Button, Field, Icon};
use serein_native::{Appearance, Preset, eframe, egui, ui as kit};

#[derive(Clone, PartialEq)]
struct Draft {
    note: String,
    progress: String,
    due: String,
}
impl Default for Draft {
    fn default() -> Self {
        Self {
            note: String::new(),
            progress: "60".into(),
            due: String::new(),
        }
    }
}

#[derive(Default)]
struct Inspector {
    surface: kit::Surface,
    width: u16,
    current: usize,
    tab: u8,
    records: [Draft; 2],
    session: Option<kit::EditSession<Draft>>,
    ime: kit::Composition,
    return_to: Option<egui::Id>,
}

fn action(ui: &mut egui::Ui, a: Appearance, label: &str, kind: Button) -> egui::Response {
    let r = kit::button(ui, a, label, kind, None);
    kit::focus_ring(ui, a, &r);
    r
}

impl Inspector {
    fn editor(&mut self, ctx: &egui::Context, a: Appearance) {
        let Some(session) = self.session.as_mut() else {
            return;
        };
        let id = egui::Id::unique("document-editor");
        let notes = id.with("notes");
        let percent = id.with("percent");
        let date = id.with("date");
        let mut close = false;
        if session.confirming().is_some() {
            match kit::confirm_discard(ctx, a, id.with("discard"), "未保存的备注和进度将丢失。")
            {
                Some(kit::DiscardChoice::Discard) => close = true,
                Some(kit::DiscardChoice::KeepEditing) => session.resume(),
                None => {}
            }
        } else {
            let mut cancel = false;
            let mut save = false;
            let response = kit::dialog(ctx, a, id, "编辑备注", |ui| {
                let draft = &mut session.draft;
                Field {
                    id: notes,
                    label: "备注",
                    hint: "添加说明",
                    error: None,
                }
                .multiline(ui, a, &mut draft.note, 3);
                let amount = kit::Quantity {
                    unit: "%",
                    min: 0,
                    max: 100,
                };
                let error = amount
                    .parse(&draft.progress)
                    .is_none()
                    .then_some("请输入 0 到 100 的整数");
                Field {
                    id: percent,
                    label: "完成进度",
                    hint: "0–100",
                    error,
                }
                .number(ui, a, &mut draft.progress, amount);
                let mut due = kit::DateInput {
                    text: draft.due.clone(),
                };
                due.show(ui, a, date, "截止日期（选填）");
                draft.due = due.text.clone();
                let valid = due.validated().is_ok() && amount.parse(&draft.progress).is_some();
                if ui.is_enabled() {
                    session.restore_focus(ctx);
                    if let Some(field) = ctx
                        .memory(|m| m.focused())
                        .filter(|f| [notes, percent, date].contains(f))
                    {
                        session.remember(field);
                    }
                }
                kit::footer(ui, a, |ui| {
                    save = ui
                        .add_enabled_ui(valid, |ui| action(ui, a, "保存", Button::Primary))
                        .inner
                        .clicked();
                    cancel = action(ui, a, "取消", Button::Secondary).clicked();
                });
            });
            if cancel || (!self.ime.handling && !response.any_popup_open && response.should_close())
            {
                close = session.request_close(kit::CloseIntent::Cancel);
                ctx.request_repaint();
            } else if save {
                self.records[self.current] = session.draft.clone();
                close = true;
            }
        }
        if close {
            self.return_to = Some(session.origin);
            self.session = None;
            for field in [notes, percent, date] {
                Field::reset(ctx, field)
            }
            ctx.request_repaint();
        }
    }
}

impl eframe::App for Inspector {
    fn raw_input_hook(&mut self, _: &egui::Context, input: &mut egui::RawInput) {
        self.ime = kit::guard_ime(input, self.ime.active);
    }
    fn ui(&mut self, ui: &mut egui::Ui, frame: &mut eframe::Frame) {
        self.surface.sync(ui, frame, Preset::Sunset);
        let a = self.surface.appearance(ui, Preset::Sunset);
        ui.style_mut().visuals.override_text_color = Some(kit::color(a.ink));
        let mut window = kit::Workspace::new(ui, a, None);
        let ctx = ui.ctx();
        let names = ["湖畔手册", "展览清单"];
        egui::ScrollArea::vertical().show(&mut window.content, |ui| {
            kit::header(ui, a, "文稿", |_| {});
            let mut parts = kit::Split::new(ui, a, "records", &mut self.width, 280.);
            for (i, name) in names.iter().enumerate() {
                let kind = if i == self.current {
                    Button::Accent
                } else {
                    Button::Quiet
                };
                if action(&mut parts.list, a, name, kind).clicked() {
                    self.current = i;
                }
            }
            let ui = &mut parts.detail;
            ui.spacing_mut().item_spacing.y = 12.;
            kit::tabs(
                ui,
                a,
                "document-info",
                &mut self.tab,
                &[(0, "详情"), (1, "附件")],
            );
            let item = &self.records[self.current];
            if self.tab == 1 {
                kit::status_panel(
                    ui,
                    a,
                    kit::Status::Empty,
                    "暂无附件",
                    names[self.current],
                    None,
                );
                return;
            }
            ui.heading(names[self.current]);
            ui.label(format!("完成进度 · {}%", item.progress.trim()));
            kit::progress(
                ui,
                a,
                "完成进度",
                item.progress.trim().parse::<f32>().ok().map(|n| n / 100.),
            );
            if !item.due.is_empty() {
                ui.label(format!("截止日期 · {}", item.due));
            }
            egui::ScrollArea::vertical()
                .id_salt("note-body")
                .max_height(62.)
                .show(ui, |ui| {
                    ui.label(if item.note.is_empty() {
                        "暂无备注"
                    } else {
                        &item.note
                    });
                });
            ui.horizontal(|ui| {
                let open = action(ui, a, "编辑备注", Button::Primary);
                if open.clicked() {
                    self.session = Some(kit::EditSession::new(
                        item.clone(),
                        open.id,
                        egui::Id::unique("document-editor").with("notes"),
                    ));
                }
                let more = action(ui, a, "更多操作", Button::Quiet);
                let entries = [kit::MenuItem {
                    label: "查看附件",
                    icon: Icon::Layers,
                    action: 1,
                    enabled: true,
                }];
                if let Some(tab) = kit::action_menu(ui, a, &more, kit::MenuTrigger::Click, &entries)
                {
                    self.tab = tab;
                }
            });
        });
        if let Some(id) = self.return_to.take() {
            ctx.memory_mut(|m| m.request_focus(id));
        }
        self.editor(ctx, a);
    }
}

fn main() -> eframe::Result {
    let options = eframe::NativeOptions {
        viewport: egui::ViewportBuilder::default()
            .with_inner_size([800., 460.])
            .with_min_inner_size([390., 440.]),
        ..Default::default()
    };
    eframe::run_native(
        "文稿",
        options,
        Box::new(|cc| {
            let app = Inspector {
                width: 230,
                ..Default::default()
            };
            app.surface.install(&cc.egui_ctx, Preset::Sunset);
            Ok(Box::new(app))
        }),
    )
}
