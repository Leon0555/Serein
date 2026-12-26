use serein_native::{
    Appearance,
    egui::{self, Id, Ui},
    ui::{self as kit, Button, CloseIntent, DiscardChoice, EditSession, Icon},
};

mod browse;
mod fields;
mod file;
mod states;
use fields::Record;

struct Undo {
    index: usize,
    before: Record,
    origin: Id,
}

#[derive(Default)]
pub struct Records {
    items: Vec<Record>,
    pub width: u16,
    notice: Option<kit::Notice>,
    undo: Option<Undo>,
    feedback: bool,
    preview: states::Preview,
    reveal: bool,
    file: Option<std::path::PathBuf>,
    save_error: Option<&'static str>,
    read_failed: bool,
    selected: Option<usize>,
    editing_index: Option<usize>,
    validate: bool,
    session: Option<EditSession<Record>>,
    return_to: Option<Id>,
    ime: kit::Composition,
}

fn field(key: &str) -> Id {
    Id::unique(("record", key))
}

impl Records {
    pub fn with_width(mut self, width: u16) -> Self {
        self.width = width;
        self
    }
    pub fn open(path: std::path::PathBuf) -> Self {
        let loaded = file::read(&path);
        Self {
            file: Some(path),
            read_failed: loaded.is_err(),
            items: loaded.unwrap_or_default(),
            ..Self::default()
        }
    }
    pub fn prepare_input(&mut self, input: &mut egui::RawInput) {
        self.ime = if self.editing() {
            kit::guard_ime(input, self.ime.active)
        } else {
            kit::Composition::default()
        };
    }

    pub fn editing(&self) -> bool {
        self.session.is_some()
    }

    fn start(&mut self, index: Option<usize>, origin: Id) {
        self.validate = false;
        self.save_error = None;
        self.editing_index = index;
        let value = index.map(|i| self.items[i].clone()).unwrap_or_default();
        self.session = Some(EditSession::new(value, origin, field("name")));
    }
    pub fn actions(&mut self, ui: &mut Ui, a: Appearance) {
        if self.read_failed || self.feedback {
            return;
        }
        let new = kit::button(ui, a, "新建记录", Button::Primary, Some(Icon::Plus));
        kit::focus_ring(ui, a, &new);
        if new.clicked() {
            self.start(None, new.id);
        }
    }

    pub fn show(&mut self, ui: &mut Ui, a: Appearance, image: &egui::TextureHandle) {
        kit::tabs(
            ui,
            a,
            "editor-tabs",
            &mut self.feedback,
            &[(false, "我的记录"), (true, "状态反馈")],
        );
        ui.add_space(8.);
        if self.feedback {
            if self.preview.show(ui, a) {
                self.feedback = false;
            }
            return;
        }
        if self.read_failed {
            if kit::banner(ui, a, "记录无法读取。请检查文件后重试。", Some("重新读取"))
                && let Some(path) = &self.file
                && let Ok(items) = file::read(path)
            {
                self.items = items;
                self.read_failed = false;
            }
            return;
        }
        if self.file.is_none() && self.items.is_empty() {
            self.items = file::samples();
        }
        if self.items.is_empty() {
            kit::panel(ui, a, egui::vec2(ui.available_width(), 220.), |ui| {
                ui.add_space(34.);
                kit::status_panel(
                    ui,
                    a,
                    kit::Status::Empty,
                    "还没有记录",
                    "点击右上角的「新建记录」，开始整理创作计划。",
                    None,
                );
            });
            return;
        }
        self.selected.get_or_insert(0);
        self.browse(ui, a, image);
    }

    pub fn show_notice(&mut self, ctx: &egui::Context, a: Appearance) {
        if self.feedback || self.editing() {
            return;
        }
        let Some(notice) = &mut self.notice else {
            return;
        };
        match notice.show(ctx, a, field("notification")) {
            kit::NoticeEvent::Visible => return,
            kit::NoticeEvent::Dismissed => {
                self.notice = None;
                self.undo = None;
            }
            kit::NoticeEvent::Action => {
                if let Some(Undo {
                    index,
                    before,
                    origin,
                }) = self.undo.take()
                {
                    match file::persist(
                        self.file.as_deref(),
                        &self.items,
                        Some(index),
                        before.clone(),
                    ) {
                        Ok((records, _)) => {
                            self.items = records;
                            self.notice = Some(kit::Notice::new("已撤销", None));
                        }
                        Err(error) => {
                            self.start(Some(index), origin);
                            self.session.as_mut().unwrap().draft = before;
                            self.save_error = Some(file::message(&error));
                            self.notice = None;
                        }
                    }
                }
            }
        }
        ctx.request_repaint();
    }

    /// Return a quit request only after the draft is safe to discard.
    /// Preferences may still need to be flushed by the host.
    pub fn overlay(&mut self, ctx: &egui::Context, a: Appearance) -> bool {
        let quit = ctx.input(|i| i.viewport().close_requested());
        if let Some(id) = self.return_to.take() {
            ctx.memory_mut(|m| m.request_focus(id));
        }
        let Some(session) = self.session.as_mut() else {
            return quit;
        };
        let mut close = quit && !session.dirty();
        let mut proceed = close;
        if quit && session.dirty() {
            ctx.send_viewport_cmd(egui::ViewportCommand::CancelClose);
            egui::Popup::close_all(ctx);
            let _ = session.request_close(CloseIntent::Quit);
        }
        if close {
            egui::Popup::close_all(ctx);
        } else if let Some(intent) = session.confirming() {
            let text = match intent {
                CloseIntent::Quit => "退出将丢弃当前编辑的内容，其他记录不受影响。",
                CloseIntent::Cancel => "未保存的内容将丢失。",
            };
            match kit::confirm_discard(ctx, a, field("discard"), text) {
                Some(DiscardChoice::KeepEditing) => {
                    session.resume();
                    ctx.request_repaint();
                }
                Some(DiscardChoice::Discard) => {
                    close = true;
                    proceed = intent == CloseIntent::Quit;
                }
                None => {}
            }
        } else {
            let mut save = false;
            let mut cancel = false;
            let title = if self.editing_index.is_some() {
                "编辑记录"
            } else {
                "新建记录"
            };
            let modal = kit::dialog_width(ctx, a, field("dialog"), title, 440., |ui| {
                kit::form_body(ui, a, self.save_error, |ui| {
                    fields::show(ui, a, session, self.validate)
                });
                if ui.is_enabled() {
                    session.restore_focus(ctx);
                }
                kit::footer(ui, a, |ui| {
                    let accept = kit::button(
                        ui,
                        a,
                        if self.save_error.is_some() {
                            "重试保存"
                        } else {
                            "保存"
                        },
                        Button::Primary,
                        None,
                    );
                    let back = kit::button(ui, a, "取消", Button::Secondary, None);
                    kit::focus_ring(ui, a, &accept);
                    kit::focus_ring(ui, a, &back);
                    save = accept.clicked();
                    cancel = back.clicked();
                });
            });
            if !self.ime.handling && !modal.any_popup_open && !egui::Popup::is_any_open(ctx) {
                let single =
                    ctx.memory(|m| m.has_focus(field("name")) || m.has_focus(field("duration")));
                save |= ctx.input_mut(|i| {
                    i.consume_key(egui::Modifiers::COMMAND, egui::Key::S)
                        || (single && i.consume_key(egui::Modifiers::NONE, egui::Key::Enter))
                });
            }
            if (!modal.any_popup_open && modal.should_close()) || cancel {
                close = session.request_close(CloseIntent::Cancel);
                egui::Popup::close_all(ctx);
                ctx.request_repaint();
            } else if save {
                if let Some(id) = session.draft.first_error() {
                    self.validate = true;
                    session.focus(id);
                    ctx.request_repaint();
                } else {
                    match file::persist(
                        self.file.as_deref(),
                        &self.items,
                        self.editing_index,
                        session.draft.clone(),
                    ) {
                        Ok((items, i)) => {
                            self.items = items;
                            self.notice = Some(kit::Notice::new(
                                if self.editing_index.is_some() {
                                    "修改已保存"
                                } else {
                                    "记录已创建"
                                },
                                None,
                            ));
                            self.undo = None;
                            self.selected = Some(i);
                            self.reveal = true;
                            close = true;
                        }
                        Err(error) => {
                            self.save_error = Some(file::message(&error));
                            ctx.request_repaint();
                        }
                    }
                }
            }
        }
        if close {
            for key in ["name", "duration", "notes"] {
                kit::Field::reset(ctx, field(key));
            }
            self.return_to = Some(session.origin);
            self.session = None;
            ctx.request_repaint();
        }
        proceed
    }
}
