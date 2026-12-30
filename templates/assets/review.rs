// Copy into src/bin/review.rs. Data stays in this window.
use kit::{ActivityLog, Button, Field, Split};
use serein_native::{Appearance, Preset, eframe, egui, ui as kit};
const NAMES: [&str; 4] = ["湖畔手册", "展览海报", "季度归档", "品牌图标"];
struct Record {
    note: String,
    draft: Option<String>,
    log: ActivityLog,
    seq: usize,
}
impl Default for Record {
    fn default() -> Self {
        Self {
            note: String::new(),
            draft: None,
            log: ActivityLog::new(200),
            seq: 0,
        }
    }
}
impl Record {
    fn tick(&mut self, name: &str) {
        self.seq += 1;
        let n = self.seq;
        let (level, msg) = if n % 13 == 0 {
            ("error", "写入失败")
        } else if n % 7 == 0 {
            ("warn", "等待重试")
        } else {
            ("info", ["校验通过", "检查文件", "同步完成"][n % 3])
        };
        self.log.push(
            &format!("10:{:02}:{:02}", (n / 30) % 60, n * 2 % 60),
            level,
            &format!("{name} · {msg}"),
        );
    }
}
pub struct Review {
    rows: [Record; 4],
    ids: Vec<usize>,
    current: usize,
    removed: Vec<(usize, usize)>,
    tab: u8,
    expanded: Option<usize>,
    folded: bool,
    width: u16,
    next: f64,
    focus: Option<egui::Id>,
    ime: kit::Composition,
    return_to: Option<egui::Id>,
}
impl Default for Review {
    fn default() -> Self {
        Self {
            rows: Default::default(),
            ids: (0..4).collect(),
            current: 0,
            removed: vec![],
            tab: 0,
            expanded: None,
            folded: false,
            width: 284,
            next: 0.,
            focus: None,
            ime: Default::default(),
            return_to: None,
        }
    }
}
fn action(ui: &mut egui::Ui, a: Appearance, label: &str, kind: Button) -> egui::Response {
    let r = kit::button(ui, a, label, kind, None);
    kit::focus_ring(ui, a, &r);
    r
}
fn summary_icon(open: bool) -> kit::Icon {
    if open {
        kit::Icon::ChevronDown
    } else {
        kit::Icon::Chevron
    }
}

impl Review {
    pub fn prepare_input(&mut self, input: &mut egui::RawInput) {
        self.ime = kit::guard_ime(input, self.ime.active);
    }
    fn remove(&mut self) {
        let i = self.ids.iter().position(|&id| id == self.current).unwrap();
        self.removed.push((self.current, i));
        self.ids.remove(i);
        if let Some(&next) = self.ids.get(i).or(self.ids.last()) {
            self.current = next;
        }
    }
    fn undo(&mut self) {
        if let Some((id, i)) = self.removed.pop() {
            self.ids.insert(i, id);
            self.current = id;
        }
    }
    pub fn show(&mut self, ui: &mut egui::Ui, a: Appearance) {
        let now = ui.input(|i| i.time);
        if now >= self.next {
            for (r, name) in self.rows.iter_mut().zip(NAMES) {
                for _ in 0..if r.seq == 0 { 30 } else { 1 } {
                    r.tick(name);
                }
            }
            self.next = now + 2.;
        }
        ui.ctx()
            .request_repaint_after(std::time::Duration::from_secs_f64(
                (self.next - now).max(0.),
            ));
        ui.horizontal(|ui| {
            if action(
                ui,
                a,
                if self.folded {
                    "展开列表"
                } else {
                    "收起列表"
                },
                Button::Secondary,
            )
            .clicked()
            {
                self.folded = !self.folded;
            }
            if !self.removed.is_empty() && action(ui, a, "撤销移除", Button::Quiet).clicked() {
                self.undo();
            }
        });
        ui.add_space(12.);
        if self.ids.is_empty() {
            kit::status_panel(
                ui,
                a,
                kit::Status::Empty,
                "暂无记录",
                "可撤销上一次移除",
                None,
            );
            return;
        }
        if self.folded {
            self.detail(ui, a);
        } else {
            let mut parts = Split::new(ui, a, "review", &mut self.width, 410.);
            parts.list.spacing_mut().item_spacing.y = 6.;
            egui::ScrollArea::vertical()
                .id_salt("review-list")
                .show(&mut parts.list, |ui| {
                    for &i in &self.ids {
                        ui.push_id(i, |ui| {
                            ui.horizontal(|ui| {
                                let label = if self.rows[i].draft.is_some() {
                                    format!("{} · 草稿", NAMES[i])
                                } else {
                                    NAMES[i].into()
                                };
                                let kind = if self.current == i {
                                    Button::Accent
                                } else {
                                    Button::Quiet
                                };
                                if action(ui, a, &label, kind).clicked() {
                                    self.current = i;
                                }
                                ui.with_layout(
                                    egui::Layout::right_to_left(egui::Align::Center),
                                    |ui| {
                                        let open = self.expanded == Some(i);
                                        let caption = format!(
                                            "{}{}摘要",
                                            if open { "收起" } else { "展开" },
                                            NAMES[i]
                                        );
                                        let toggle = kit::icon_button(
                                            ui,
                                            a,
                                            &caption,
                                            summary_icon(open),
                                        );
                                        kit::focus_ring(ui, a, &toggle);
                                        if toggle.clicked() {
                                            self.expanded = if open { None } else { Some(i) };
                                        }
                                    },
                                );
                            });
                            if self.expanded == Some(i) {
                                let text =
                                    self.rows[i].draft.as_ref().unwrap_or(&self.rows[i].note);
                                ui.add(
                                    egui::Label::new(
                                        egui::RichText::new(if text.is_empty() {
                                            "暂无备注"
                                        } else {
                                            text.as_str()
                                        })
                                        .color(kit::color(a.muted)),
                                    )
                                    .truncate(),
                                );
                            }
                        });
                    }
                });
            self.detail(&mut parts.detail, a);
        }
        if let Some(id) = self.focus.take() {
            ui.memory_mut(|m| m.request_focus(id));
        }
    }
    fn detail(&mut self, ui: &mut egui::Ui, a: Appearance) {
        ui.spacing_mut().item_spacing.y = 12.;
        kit::tabs(
            ui,
            a,
            "review-tabs",
            &mut self.tab,
            &[(0, "详情"), (1, "附件"), (2, "操作日志")],
        );
        let id = self.current;
        let item = &mut self.rows[id];
        let name = NAMES[id];
        if self.tab == 2 {
            ui.push_id(("activity", id), |ui| item.log.show(ui, a));
            return;
        }
        if self.tab == 1 {
            kit::status_panel(ui, a, kit::Status::Empty, "暂无附件", name, None);
            return;
        }
        ui.heading(name);
        ui.push_id(id, |ui| {
            ui.collapsing("记录信息", |ui| ui.label(format!("ID · {:03}", id + 1)))
        });
        let field = egui::Id::unique(("review-note", id));
        if let Some(draft) = &mut item.draft {
            let escape = !self.ime.handling
                && ui.memory(|m| m.has_focus(field))
                && ui.input_mut(|i| i.consume_key(egui::Modifiers::NONE, egui::Key::Escape));
            Field {
                id: field,
                label: "备注",
                hint: "添加说明",
                error: None,
            }
            .multiline(ui, a, draft, 3);
            let (save, cancel) = ui
                .horizontal(|ui| {
                    (
                        action(ui, a, "保存", Button::Primary).clicked(),
                        action(ui, a, "取消", Button::Quiet).clicked(),
                    )
                })
                .inner;
            if save || cancel || escape {
                self.focus = self.return_to.take();
                if save {
                    item.note = draft.clone();
                }
                item.draft = None;
                Field::reset(ui.ctx(), field);
                ui.ctx().request_repaint();
            }
        } else {
            egui::ScrollArea::vertical()
                .id_salt(("read", id))
                .max_height(126.)
                .show(ui, |ui| {
                    ui.label(if item.note.is_empty() {
                        "暂无备注"
                    } else {
                        item.note.as_str()
                    });
                });
            let remove = ui
                .horizontal(|ui| {
                    let edit = action(ui, a, "编辑备注", Button::Primary);
                    if edit.clicked() {
                        self.return_to = Some(edit.id);
                        item.draft = Some(item.note.clone());
                        self.focus = Some(field);
                    }
                    action(ui, a, "移除", Button::Quiet).clicked()
                })
                .inner;
            if remove {
                self.remove();
            }
        }
    }
}

#[test]
fn disclosure_icons_show_the_direction() {
    assert!(matches!(summary_icon(false), kit::Icon::Chevron));
    assert!(matches!(summary_icon(true), kit::Icon::ChevronDown));
}

#[test]
fn removal_and_undo_keep_identity() {
    let mut review = Review::default();
    review.rows[1].draft = Some("草稿".into());
    review.remove();
    assert_eq!(review.current, 1);
    review.undo();
    assert_eq!(review.ids, [0, 1, 2, 3]);
    assert_eq!(review.rows[1].draft.as_deref(), Some("草稿"));
}

#[allow(dead_code)]
fn main() -> eframe::Result {
    #[derive(Default)]
    struct App(kit::Surface, Review);
    impl eframe::App for App {
        fn raw_input_hook(&mut self, _: &egui::Context, input: &mut egui::RawInput) {
            self.1.prepare_input(input);
        }
        fn ui(&mut self, ui: &mut egui::Ui, frame: &mut eframe::Frame) {
            self.0.sync(ui, frame, Preset::Sunset);
            let a = self.0.appearance(ui, Preset::Sunset);
            let mut w = kit::Workspace::new(ui, a, None);
            egui::ScrollArea::vertical().show(&mut w.content, |ui| {
                kit::header(ui, a, "记录检查", |_| {});
                self.1.show(ui, a);
            });
        }
    }
    eframe::run_native(
        "记录检查",
        eframe::NativeOptions {
            viewport: egui::ViewportBuilder::default()
                .with_inner_size([940., 610.])
                .with_min_inner_size([390., 440.]),
            ..Default::default()
        },
        Box::new(|cc| {
            let app = App::default();
            app.0.install(&cc.egui_ctx, Preset::Sunset);
            Ok(Box::new(app))
        }),
    )
}
