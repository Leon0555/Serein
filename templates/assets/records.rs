#![cfg_attr(windows, windows_subsystem = "windows")]
// Copy into src/bin/records.rs. The attachment and the selection stay in memory.
use serein_native::{
    Preset, eframe, egui,
    ui::{self as kit, Button, GridCell, GridColumn, GridRow},
};
use std::{collections::BTreeSet, path::PathBuf};

struct Entry(u8, &'static str, &'static str);
impl GridRow for Entry {
    type Key = u8;
    type Action = ();
    fn actions(&self) -> &[kit::MenuItem<'_, ()>] {
        &[kit::MenuItem {
            label: "查看详情",
            action: (),
            icon: kit::Icon::Document,
            enabled: true,
        }]
    }
    fn key(&self) -> u8 {
        self.0
    }
    fn label(&self) -> &str {
        self.1
    }
    fn cell(&self, column: usize) -> GridCell<'_> {
        GridCell::Text(if column == 0 { self.1 } else { self.2 })
    }
}
const ROWS: [Entry; 3] = [
    Entry(1, "封面", "2028-01-01"),
    Entry(2, "正文", "2028-01-02"),
    Entry(3, "封底", "2028-01-03"),
];

enum Undo {
    Attachment(PathBuf),
    Archive(BTreeSet<u8>),
}

#[derive(Default)]
struct Records {
    surface: kit::Surface,
    dates: kit::DateRangeField,
    grid: kit::DataGrid<u8>,
    drawer: kit::Drawer<u8>,
    selected: BTreeSet<u8>,
    draft: Option<PathBuf>,
    archived: BTreeSet<u8>,
    previous: Option<Undo>,
    confirm: bool,
    notice: Option<kit::Notice>,
}
impl eframe::App for Records {
    fn ui(&mut self, ui: &mut egui::Ui, frame: &mut eframe::Frame) {
        self.surface.sync(ui, frame, Preset::Sunset);
        let a = self.surface.appearance(ui, Preset::Sunset);
        let ctx = ui.ctx().clone();
        let mut window = kit::Workspace::new(ui, a, None);
        let ui = &mut window.content;
        if self.confirm || self.drawer.is_open() {
            ui.disable();
        }
        ui.add_space(6.);
        kit::title(ui, a, "项目记录");
        ui.add_space(12.);
        ui.horizontal(|ui| {
            #[cfg(windows)]
            let picker: Option<&mut dyn kit::FilePicker> = Some(frame);
            #[cfg(not(windows))]
            let picker: Option<&mut dyn kit::FilePicker> = None;
            match kit::file_input(
                ui,
                a,
                "选择附件",
                Button::Secondary,
                kit::FileKind::Any,
                picker,
                false,
            ) {
                Ok(Some(path)) => {
                    self.draft = Some(path);
                    self.previous = None;
                    self.notice = None;
                }
                Ok(None) => {}
                Err(_) => self.notice = Some(kit::Notice::new("未能打开文件选择器", None)),
            }
            if let Some(path) = &self.draft {
                if kit::button(ui, a, "放弃修改", Button::Quiet, None).clicked() {
                    self.confirm = true;
                }
                ui.add(
                    egui::Label::new(path.file_name().unwrap_or_default().to_string_lossy())
                        .truncate(),
                );
            }
        });
        ui.add_space(8.);
        self.dates.show_calendar(
            ui,
            a,
            egui::Id::unique("dates"),
            kit::CalendarDate::new(2028, 1, 1).unwrap(),
        );
        if let Ok(range) = self.dates.validated() {
            let visible = |r: &&Entry| range.contains(r.2.parse().unwrap());
            self.selected.retain(|id| {
                ROWS.iter()
                    .filter(visible)
                    .any(|r| r.0 == *id && !self.archived.contains(id))
            });
            ui.add_space(8.);
            ui.horizontal(|ui| {
                ui.colored_label(
                    kit::color(a.muted),
                    format!("已选 {} 项", self.selected.len()),
                );
                let archive = ui
                    .add_enabled_ui(!self.selected.is_empty(), |ui| {
                        kit::button(
                            ui,
                            a,
                            "归档所选",
                            Button::Secondary,
                            Some(kit::Icon::Archive),
                        )
                    })
                    .inner;
                kit::focus_ring(ui, a, &archive);
                if archive.clicked() {
                    let ids = std::mem::take(&mut self.selected);
                    self.archived.extend(&ids);
                    self.notice = Some(kit::Notice::new(
                        format!("已归档 {} 项", ids.len()),
                        Some("撤销"),
                    ));
                    self.previous = Some(Undo::Archive(ids));
                }
            });
            ui.add_space(8.);
            let mut rows = ROWS
                .iter()
                .filter(visible)
                .filter(|r| !self.archived.contains(&r.0))
                .peekable();
            let columns = [
                GridColumn {
                    label: "名称",
                    min: 100.,
                    weight: 1.,
                },
                GridColumn {
                    label: "更新日期",
                    min: 120.,
                    weight: 1.,
                },
            ];
            if rows.peek().is_none() {
                kit::status_panel(
                    ui,
                    a,
                    kit::Status::NoResults,
                    "暂无记录",
                    "当前日期范围内没有未归档的记录。",
                    None,
                );
            } else if let Some(
                kit::GridEvent::Open { key, origin } | kit::GridEvent::Action { key, origin, .. },
            ) = self.grid.show(
                ui,
                a,
                egui::Id::unique("grid"),
                "记录",
                &columns,
                rows,
                &mut self.selected,
            ) {
                self.drawer.open(key, origin);
            }
        } else {
            ui.label("请检查起止日期");
        }
        if self.confirm {
            if let Some(choice) = kit::confirm_discard(
                &ctx,
                a,
                egui::Id::unique("discard"),
                "将清除草稿附件，不会删除磁盘文件。",
            ) {
                self.confirm = false;
                if matches!(choice, kit::DiscardChoice::Discard) {
                    self.previous = self.draft.take().map(Undo::Attachment);
                    self.notice = Some(kit::Notice::new("已清除草稿附件", Some("撤销")));
                }
            }
            return;
        }
        if self
            .drawer
            .show(
                &ctx,
                a,
                egui::Id::unique("details"),
                "记录详情",
                360.,
                |ui, key| {
                    if let Some(row) = ROWS.iter().find(|r| r.0 == key) {
                        kit::title(ui, a, row.1);
                        ui.label(row.2);
                    }
                },
            )
            .is_some()
            || egui::Popup::is_any_open(&ctx)
        {
            return;
        }
        if let Some(notice) = &mut self.notice {
            match notice.show(&ctx, a, egui::Id::unique("result")) {
                kit::NoticeEvent::Visible => return,
                kit::NoticeEvent::Dismissed => self.previous = None,
                kit::NoticeEvent::Action => match self.previous.take() {
                    Some(Undo::Attachment(path)) => self.draft = Some(path),
                    Some(Undo::Archive(ids)) => self.archived.retain(|id| !ids.contains(id)),
                    None => {}
                },
            }
            self.notice = None;
            ctx.request_repaint();
        }
    }
}
fn main() -> eframe::Result {
    eframe::run_native(
        "项目记录",
        Default::default(),
        Box::new(|cc| {
            let app = Records::default();
            app.surface.install(&cc.egui_ctx, Preset::Sunset);
            Ok(Box::new(app))
        }),
    )
}
