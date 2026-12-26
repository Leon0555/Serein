//! A self-contained collection. No application records or settings are touched.
mod detail;
use serein_native::{
    Appearance,
    egui::{self, Ui},
    ui::{self as kit, GridCell, GridColumn, GridRow},
};
use std::collections::BTreeSet;
struct Entry {
    id: u16,
    name: String,
    archived: bool,
    updated: kit::CalendarDate,
    date_text: String,
    category: &'static str,
    project: &'static str,
}
impl Entry {
    fn status(&self) -> (&'static str, kit::Tone) {
        if self.archived {
            ("已归档", kit::Tone::Neutral)
        } else {
            ("在用", kit::Tone::Positive)
        }
    }
    fn category_tone(&self) -> kit::Tone {
        if self.category == "设计" {
            kit::Tone::Accent
        } else {
            kit::Tone::Neutral
        }
    }
}
#[derive(Clone, Copy)]
enum Command {
    Details,
    Archive(bool),
}
impl GridRow for Entry {
    type Key = u16;
    type Action = Command;
    fn actions(&self) -> &[kit::MenuItem<'_, Command>] {
        const OPEN: kit::MenuItem<'static, Command> = kit::MenuItem {
            label: "查看详情",
            action: Command::Details,
            icon: kit::Icon::Document,
            enabled: true,
        };
        if self.archived {
            &[
                OPEN,
                kit::MenuItem {
                    label: "取消归档",
                    action: Command::Archive(false),
                    icon: kit::Icon::Undo,
                    enabled: true,
                },
            ]
        } else {
            &[
                OPEN,
                kit::MenuItem {
                    label: "归档",
                    action: Command::Archive(true),
                    icon: kit::Icon::Archive,
                    enabled: true,
                },
            ]
        }
    }
    fn key(&self) -> u16 {
        self.id
    }
    fn label(&self) -> &str {
        &self.name
    }
    fn cell(&self, j: usize) -> GridCell<'_> {
        match j {
            0 => GridCell::WithIcon(&self.name, kit::Icon::Document),
            1 => GridCell::Text(self.project),
            2 => GridCell::Badge(self.category, self.category_tone()),
            3 => GridCell::Text(&self.date_text),
            _ => {
                let (label, tone) = self.status();
                GridCell::Status(label, tone)
            }
        }
    }
}
const COLUMNS: &[GridColumn<'static>] = &[
    GridColumn {
        label: "名称",
        min: 126.,
        weight: 3.,
    },
    GridColumn {
        label: "项目",
        min: 98.,
        weight: 2.,
    },
    GridColumn {
        label: "分类",
        min: 72.,
        weight: 1.,
    },
    GridColumn {
        label: "更新日期",
        min: 110.,
        weight: 2.,
    },
    GridColumn {
        label: "状态",
        min: 82.,
        weight: 1.,
    },
];
struct Change {
    ids: BTreeSet<u16>,
    archived: bool,
}
pub struct Manager {
    rows: Vec<Entry>,
    table: kit::DataGrid<u16>,
    drawer: kit::Drawer<u16>,
    filters: Filters,
    selected: BTreeSet<u16>,
    history: Vec<Change>,
    notice: Option<kit::Notice>,
    ime: kit::Composition,
}
impl Default for Manager {
    fn default() -> Self {
        let rows = [31u8, 29, 31, 30, 31, 28]
            .into_iter()
            .enumerate()
            .flat_map(|(month, days)| {
                (1..=days)
                    .map(move |day| kit::CalendarDate::new(2028, month as u8 + 1, day).unwrap())
            })
            .zip(1u16..)
            .map(|(updated, id)| Entry {
                updated,
                archived: false,
                date_text: updated.to_string(),
                category: if id % 2 == 0 { "设计" } else { "笔记" },
                id,
                name: format!("记录 {id:03}"),
                project: ["春季画册", "城市影像", "展览手册"][(id - 1) as usize % 3],
            })
            .collect();
        Self {
            rows,
            drawer: Default::default(),
            history: Vec::new(),
            notice: None,
            table: Default::default(),
            filters: Filters::default(),
            selected: Default::default(),
            ime: Default::default(),
        }
    }
}
#[derive(Default)]
struct Filters {
    query: String,
    category: Option<&'static str>,
    dates: kit::DateRangeField,
}
impl Filters {
    fn editing(ctx: &egui::Context) -> bool {
        let dates = egui::Id::unique("records-dates");
        ctx.memory(|m| {
            m.has_focus(egui::Id::unique("records-search"))
                || m.has_focus(dates.with("start"))
                || m.has_focus(dates.with("end"))
        })
    }
    fn matches(&self, row: &Entry, range: kit::DateRange) -> bool {
        let term = self.query.trim();
        range.contains(row.updated)
            && self.category.is_none_or(|c| c == row.category)
            && (row.name.contains(term) || row.project.contains(term))
    }
    fn show(&mut self, ui: &mut Ui, a: Appearance, ime: bool) -> bool {
        let search = egui::Id::unique("records-search");
        let mut changed = false;
        if !ime
            && ui.is_enabled()
            && !egui::Popup::is_any_open(ui.ctx())
            && ui.input_mut(|i| i.consume_key(egui::Modifiers::COMMAND, egui::Key::F))
        {
            ui.memory_mut(|m| m.request_focus(search));
        }
        let date_id = egui::Id::unique("records-dates");
        let width = ui.available_width();
        let compact = width < 736.;
        let layout = egui::Layout::top_down(egui::Align::Min);
        let pick = if compact {
            150.
        } else {
            (width * 0.17).clamp(125., 190.)
        };
        let dates = if compact {
            (width - 115.).min(398.)
        } else {
            (width * 0.345).clamp(300., 342.)
        };
        let query = width - pick - if compact { 10. } else { dates + 136. };
        let mut clear = false;
        let mut range = |ui: &mut Ui, dates_field: &mut kit::DateRangeField| {
            let did_change = ui
                .allocate_ui_with_layout(egui::vec2(dates, 36.), layout, |ui| {
                    dates_field.show_calendar(
                        ui,
                        a,
                        date_id,
                        kit::CalendarDate::new(2028, 1, 1).unwrap(),
                    )
                })
                .inner;
            ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                let button = kit::button(
                    ui,
                    a,
                    "清除筛选",
                    kit::Button::Quiet,
                    Some(kit::Icon::Close),
                );
                kit::focus_ring(ui, a, &button);
                clear = button.clicked();
            });
            did_change
        };
        ui.horizontal(|ui| {
            ui.spacing_mut().item_spacing.x = 10.;
            let input = ui
                .allocate_ui_with_layout(egui::vec2(query, 36.), layout, |ui| {
                    kit::Field {
                        id: search,
                        label: "搜索记录",
                        hint: "搜索名称或项目",
                        error: None,
                    }
                    .inline(ui, a, &mut self.query)
                })
                .inner;
            changed |= input.on_hover_text("搜索名称或项目  Ctrl+F").changed();
            let kind = ui
                .allocate_ui_with_layout(egui::vec2(pick, 36.), layout, |ui| {
                    kit::Selector {
                        id: egui::Id::unique("records-category"),
                        label: "分类",
                        placeholder: "全部分类",
                        options: &[("", "全部分类"), ("笔记", "笔记"), ("设计", "设计")],
                        searchable: true,
                    }
                    .inline(ui, a, &mut self.category)
                })
                .inner;
            if kind.changed() {
                if self.category == Some("") {
                    self.category = None;
                }
                changed = true;
            }
            if !compact {
                changed |= range(ui, &mut self.dates);
            }
        });
        if compact {
            ui.horizontal(|ui| changed |= range(ui, &mut self.dates));
        }
        if clear {
            self.dates.clear(ui.ctx(), date_id);
            *self = Self::default();
            kit::Field::reset(ui.ctx(), search);
            ui.memory_mut(|m| m.request_focus(search));
            changed = true;
        }
        ui.add_space(7.);
        changed
    }
}
impl Manager {
    pub fn prepare_input(&mut self, input: &mut egui::RawInput) {
        self.ime = kit::guard_ime(input, self.ime.active);
    }

    /// The host, not the table, owns both mutation and the corresponding undo payload.
    fn apply(&mut self, targets: &BTreeSet<u16>, archived: bool) {
        let mut ids = BTreeSet::new();
        for row in &mut self.rows {
            if targets.contains(&row.id) && row.archived != archived {
                row.archived = archived;
                ids.insert(row.id);
            }
        }
        if ids.is_empty() {
            return;
        }
        let verb = if archived {
            "已归档"
        } else {
            "已取消归档"
        };
        self.notice = Some(kit::Notice::new(
            format!("{verb} {} 条记录", ids.len()),
            Some("撤销"),
        ));
        self.history.push(Change { ids, archived });
    }
    fn undo(&mut self) {
        if let Some(change) = self.history.pop() {
            for row in &mut self.rows {
                if change.ids.contains(&row.id) {
                    row.archived = !change.archived;
                }
            }
            let msg = if self.history.is_empty() {
                "已撤销上次操作".to_string()
            } else {
                format!("已撤销，还可撤销 {} 次", self.history.len())
            };
            self.notice = Some(kit::Notice::new(
                msg,
                (!self.history.is_empty()).then_some("撤销"),
            ));
        }
    }
    pub fn inspecting(&self) -> bool {
        self.drawer.is_open()
    }
    pub fn overlay(&mut self, ctx: &egui::Context, a: Appearance) {
        let rows = &self.rows;
        let inspecting = self.drawer.key();
        let result = self.drawer.show(
            ctx,
            a,
            egui::Id::unique("record-details"),
            "记录详情",
            376.,
            |ui, key| {
                let row = rows.iter().find(|row| row.id == key)?;
                row.details(ui, a).then_some((key, !row.archived))
            },
        );
        if let Some(action) = result {
            if let Some((key, archived)) = action {
                self.apply(&BTreeSet::from([key]), archived);
                self.drawer.close(ctx);
            }
            if !self.drawer.is_open()
                && let Some(key) = inspecting
            {
                self.table.reveal(key);
            }
            return;
        }
        if egui::Popup::is_any_open(ctx) {
            return;
        }
        if let Some(notice) = &mut self.notice {
            match notice.show(ctx, a, egui::Id::unique("records-result")) {
                kit::NoticeEvent::Action => {
                    self.undo();
                    ctx.request_repaint();
                }
                kit::NoticeEvent::Dismissed => self.notice = None,
                kit::NoticeEvent::Visible => {}
            }
        }
    }
    pub fn actions(&mut self, ui: &mut Ui, a: Appearance) {
        let can_undo = !self.history.is_empty();
        let hotkey = can_undo
            && !self.ime.handling
            && ui.is_enabled()
            && !egui::Popup::is_any_open(ui.ctx())
            && !Filters::editing(ui.ctx())
            && ui.input_mut(|i| i.consume_key(egui::Modifiers::COMMAND, egui::Key::Z));
        let valid = self.filters.dates.validated();
        let enabled = valid.is_ok() && !self.selected.is_empty();
        let restore = enabled
            && self
                .rows
                .iter()
                .filter(|r| self.selected.contains(&r.id))
                .all(|r| r.archived);
        ui.add_enabled_ui(enabled, |ui| {
            let label = if restore {
                "取消归档所选"
            } else {
                "归档所选"
            };
            let r = kit::button(
                ui,
                a,
                label,
                if enabled {
                    kit::Button::Primary
                } else {
                    kit::Button::Secondary
                },
                Some(kit::Icon::Archive),
            );
            kit::focus_ring(ui, a, &r);
            if r.clicked() {
                self.apply(&self.selected.clone(), !restore);
                ui.ctx().request_repaint();
            }
        });
        if can_undo {
            let undo = kit::icon_button(ui, a, "撤销上次操作", kit::Icon::Undo);
            if undo.clicked() || hotkey {
                self.undo();
                ui.ctx().request_repaint();
            }
        }
        let Ok(range) = valid else {
            return;
        };
        let count = self
            .rows
            .iter()
            .filter(|r| self.filters.matches(r, range))
            .count();
        ui.colored_label(
            kit::color(a.muted),
            format!("已选 {} / {count} 条", self.selected.len()),
        );
    }
    pub fn show(&mut self, ui: &mut Ui, a: Appearance) {
        if self.filters.show(ui, a, self.ime.handling) {
            self.table.scroll_to_start();
            self.selected.clear();
            ui.ctx().request_repaint();
        }
        let range = match self.filters.dates.validated() {
            Ok(d) => d,
            Err(msg) => {
                ui.add_space(38.);
                let hint = if msg == kit::DateRangeError::Reversed {
                    "请调整起止日期，或清空其中一个日期。"
                } else {
                    "请按 YYYY-MM-DD 输入有效日期，例如 2028-02-29。"
                };
                kit::status_panel(ui, a, kit::Status::Error, msg.message(), hint, None);
                return;
            }
        };
        let mut matches = self
            .rows
            .iter()
            .filter(|r| self.filters.matches(r, range))
            .peekable();
        if matches.peek().is_none() {
            ui.add_space(38.);
            kit::status_panel(
                ui,
                a,
                kit::Status::NoResults,
                "没有匹配的记录",
                "请调整搜索词或筛选条件。",
                None,
            );
            return;
        }
        let event = self.table.show(
            ui,
            a,
            egui::Id::unique("records-table"),
            "项目记录",
            COLUMNS,
            matches,
            &mut self.selected,
        );
        match event {
            Some(
                kit::GridEvent::Open { key, origin }
                | kit::GridEvent::Action {
                    key,
                    origin,
                    action: Command::Details,
                },
            ) => self.drawer.open(key, origin),
            Some(kit::GridEvent::Action {
                key,
                action: Command::Archive(archived),
                ..
            }) => {
                self.apply(&BTreeSet::from([key]), archived);
                self.table.reveal(key);
            }
            None => return,
        }
        ui.ctx().request_repaint();
    }
}
