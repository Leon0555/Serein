//! A reusable file browser. The caller supplies in-memory rows and a directory tree.
use super::{Appearance, Icon, Pagination, Split, TreeList, TreeNode, color, panel, symbols};
use eframe::egui::{self, Align, Layout, RichText, Ui, vec2};

#[derive(Clone, Debug, serde::Deserialize)]
pub struct AssetEntry {
    pub id: String,
    pub folder: String,
    pub name: String,
    pub size: String,
    pub time: String,
}

#[derive(Clone, Copy, PartialEq, Eq)]
pub enum AssetAction {
    Clear,
    Types,
    Time,
}

#[derive(Default)]
pub struct AssetFilters {
    pending: Option<AssetAction>,
    pub types: Vec<String>,
    pub since: super::TimeInput,
}
fn extension(name: &str) -> String {
    name.rsplit_once('.')
        .filter(|(base, _)| !base.is_empty())
        .map_or_else(String::new, |(_, ext)| ext.to_uppercase())
}
impl AssetFilters {
    pub fn active(&self) -> bool {
        !self.types.is_empty() || !self.since.draft().is_empty() || self.since.value() != Ok(None)
    }
    /// Queue a host command until the controls' persistent IDs are available.
    pub fn request(&mut self, action: AssetAction) {
        self.pending = Some(action);
    }

    fn show(&mut self, ui: &mut Ui, a: Appearance, files: &[AssetEntry]) -> bool {
        let mut names = Vec::new();
        for file in files {
            let kind = extension(&file.name);
            if !kind.is_empty() && !names.contains(&kind) {
                names.push(kind);
            }
        }
        let options: Vec<_> = names.iter().map(|id| (id.clone(), id.as_str())).collect();
        let action = self.pending.take();
        let time_id = ui.make_persistent_id("since");
        let type_id = ui.make_persistent_id("file-types");
        let clear = |s: &mut Self, ctx: &egui::Context| {
            s.types.clear();
            s.since.clear(ctx, time_id);
        };
        if action == Some(AssetAction::Clear) {
            clear(self, ui.ctx());
        }
        let width = ui.available_width();
        let time_width = (width * 0.38).clamp(135., 232.);
        let bar = ui.horizontal_top(|ui| {
            ui.spacing_mut().item_spacing.x = 8.;
            let type_width = width - time_width - 16. - a.button as f32;
            let types = ui
                .allocate_ui_with_layout(vec2(type_width, 0.), Layout::top_down(Align::Min), |ui| {
                    ui.set_width(type_width);
                    let selector = super::MultiSelector {
                        id: type_id,
                        label: "文件类型",
                        placeholder: "全部类型",
                        options: &options,
                        disabled: &[],
                    };
                    if action == Some(AssetAction::Types) {
                        selector.open(ui.ctx());
                    }
                    selector.show(ui, a, &mut self.types)
                })
                .inner;
            let since = ui
                .allocate_ui_with_layout(vec2(time_width, 0.), Layout::top_down(Align::Min), |ui| {
                    ui.set_width(time_width);
                    let field = self.since.show(ui, a, time_id, "更新不早于");
                    if action == Some(AssetAction::Time) {
                        // Register the field before transferring focus from the closing modal.
                        field.request_focus();
                    }
                    field
                })
                .inner;
            let reset = ui
                .vertical(|ui| {
                    ui.add_space(
                        (since.rect.center().y
                            - ui.next_widget_position().y
                            - a.button as f32 / 2.)
                            .max(0.),
                    );
                    ui.add_enabled_ui(self.active(), |ui| {
                        super::icon_button(ui, a, "清除筛选", Icon::ClearFilters)
                    })
                    .inner
                })
                .inner;
            if reset.clicked() {
                clear(self, ui.ctx());
                types.request_focus();
                ui.ctx().request_repaint();
            }
            action == Some(AssetAction::Clear)
                || types.changed()
                || since.changed()
                || reset.clicked()
        });
        ui.add_space(4.);
        bar.inner
    }
    fn matches(&self, item: &AssetEntry) -> bool {
        (self.types.is_empty() || self.types.contains(&extension(&item.name)))
            && self
                .since
                .value()
                .is_ok_and(|time| time.is_none_or(|t| item.time.as_str() >= t))
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Column {
    Name,
    Size,
    Time,
}

fn bytes(value: &str) -> u64 {
    let mut parts = value.split_whitespace();
    let n = parts
        .next()
        .and_then(|v| v.parse::<f64>().ok())
        .unwrap_or_default();
    let power = match parts
        .next()
        .unwrap_or_default()
        .to_ascii_uppercase()
        .as_str()
    {
        "KB" | "KIB" => 1,
        "MB" | "MIB" => 2,
        "GB" | "GIB" => 3,
        "TB" | "TIB" => 4,
        _ => 0,
    };
    (n * 1024_f64.powi(power)) as u64
}
pub struct AssetLibrary {
    sort: Option<(Column, bool)>,
    current: String,
    receipt: Option<(String, f64)>,
    /// Set `tree.variant` to opt into connecting lines without changing navigation.
    pub tree: TreeList,
    width: u16,
    pub pagination: Pagination,
    pub filters: Option<AssetFilters>,
    pub selection: Option<super::PageSelection>,
}
impl AssetLibrary {
    pub fn new(root: &TreeNode, current: &str) -> Self {
        let mut tree = TreeList::default();
        tree.reveal(root, current);
        Self {
            current: current.to_owned(),
            receipt: None,
            tree,
            sort: None,
            width: 260,
            pagination: Pagination::new(10),
            filters: None,
            selection: None,
        }
    }
    pub fn current(&self) -> &str {
        &self.current
    }
    pub fn navigate(&mut self, root: &TreeNode, id: &str) {
        self.tree.reveal(root, id);
        if self.current != id {
            self.pagination.reset();
            self.current = id.to_owned();
            self.receipt = None;
        }
    }

    pub fn show(&mut self, ui: &mut Ui, a: Appearance, root: &TreeNode, files: &[AssetEntry]) {
        let mut projected = None;
        let mut blocked = false;
        if let Some(e) = self.selection.as_mut().and_then(|s| s.editor.as_mut()) {
            blocked =
                !e.leave_on_action(ui) || e.draft.as_ref().is_some_and(|d| d.error().is_some());
            e.hit_rows.clear();
            projected = Some(e.project(files));
        }
        let source = files;
        let files = projected.as_deref().unwrap_or(files);
        let mut split = Split::new(
            ui,
            a,
            "asset-library",
            &mut self.width,
            if self.filters.is_some() { 438. } else { 395. },
        );
        if blocked {
            split.list.disable();
        }
        let left = split.list.available_size();
        panel(&mut split.list, a, left, |ui| {
            ui.label(RichText::new("素材目录").strong().size(a.body as f32));
            egui::ScrollArea::vertical()
                .id_salt("folders")
                .auto_shrink([false, true])
                .show(ui, |ui| {
                    ui.add_space(3.);
                    let left = ui.available_width();
                    ui.set_width((left - 5.).max(0.));
                    if let Some(next) = self.tree.show(ui, a, "folders", root, &self.current) {
                        self.pagination.reset();
                        self.current = next.id.clone();
                        self.receipt = None;
                    }
                });
        });
        let right = split.detail.available_size();
        panel(&mut split.detail, a, right, |ui| {
            let Some(path) = root.path(&self.current) else {
                if let Some(s) = &mut self.selection {
                    s.sync([]);
                }
                ui.label("目录不存在");
                return;
            };
            let crumbs = path
                .iter()
                .map(|n| (n.id.as_str(), n.label.as_str()))
                .collect::<Vec<_>>();
            let parent = ui
                .add_enabled_ui(!blocked, |ui| super::breadcrumbs(ui, a, &crumbs))
                .inner;
            if let Some(id) = parent {
                self.navigate(root, id);
                ui.ctx().request_repaint();
            }
            if let Some(filters) = &mut self.filters
                && ui
                    .add_enabled_ui(!blocked, |ui| filters.show(ui, a, files))
                    .inner
            {
                if let Some(s) = &mut self.selection {
                    s.clear();
                }
                self.pagination.reset();
                self.receipt = None;
            }
            let mut rows: Vec<_> = files
                .iter()
                .filter(|item| {
                    item.folder == self.current
                        && self.filters.as_ref().is_none_or(|f| f.matches(item))
                })
                .collect();
            if let Some((key, reverse)) = self.sort {
                rows.sort_by(|x, y| {
                    let cmp = match key {
                        Column::Name => x.name.to_lowercase().cmp(&y.name.to_lowercase()),
                        Column::Size => bytes(&x.size).cmp(&bytes(&y.size)),
                        Column::Time => x.time.cmp(&y.time),
                    };
                    if reverse { cmp.reverse() } else { cmp }
                });
            }
            let now = ui.input(|i| i.time);
            if self
                .receipt
                .as_ref()
                .is_some_and(|(_, until)| now >= *until)
            {
                self.receipt = None;
            }
            if let Some(s) = &mut self.selection
                && let Some(e) = &mut s.editor
            {
                let destination = |id: &String| {
                    let folder = &source.iter().find(|f| &f.id == id)?.folder;
                    if folder == &self.current {
                        return None;
                    }
                    let path = root.path(folder)?;
                    Some(
                        path[path.len().saturating_sub(2)..]
                            .iter()
                            .map(|part| part.label.as_str())
                            .collect::<Vec<_>>()
                            .join(" / "),
                    )
                };
                e.undo_hint = e.history.last().and_then(|batch| {
                    let id = batch.first()?;
                    if let Some(path) = destination(id) {
                        return Some(format!("恢复至 {path}"));
                    }
                    if !e.after_undo {
                        return None;
                    }
                    if batch.len() == 1
                        && let Some(name) = e.reserved_name(id)
                    {
                        return Some(format!("还可恢复「{name}」"));
                    }
                    Some(format!("还可恢复 {} 项", batch.len()))
                });
                if s.removed_slot.is_some() {
                    self.receipt = None;
                }
                if !e.restoring.is_empty() {
                    let batch = std::mem::take(&mut e.restoring);
                    // Keep the directory and filters. Focus the first visible restored item.
                    e.restore = rows
                        .iter()
                        .find(|row| batch.contains(&row.id))
                        .map(|row| row.id.clone());
                    self.receipt = None;
                    if e.restore.is_none() {
                        let message = match destination(&batch[0]) {
                            Some(path) => format!("已恢复至 {path}"),
                            None => "已恢复，不符合当前筛选".to_owned(),
                        };
                        s.focus_more = true;
                        self.receipt = Some((message, now + 3.));
                    }
                }
            }
            let receipt = self.receipt.as_ref().map(|(text, until)| {
                ui.ctx()
                    .request_repaint_after(std::time::Duration::from_secs_f64(*until - now));
                text.as_str()
            });
            if let Some(e) = self.selection.as_mut().and_then(|s| s.editor.as_mut())
                && let Some(id) = &e.restore
            {
                if let Some(index) = rows.iter().position(|row| &row.id == id) {
                    self.pagination
                        .go_to(index / self.pagination.size() + 1, rows.len())
                } else {
                    e.restore = None;
                }
            }
            let old_page = self.pagination.page();
            let visible = self.pagination.range(rows.len());
            if let Some(s) = &mut self.selection {
                // Resolve the old slot in the newly sorted and filtered page.
                // With no rows left the toolbar will focus Undo instead.
                if !visible.is_empty()
                    && let Some(slot) = s.removed_slot.take()
                    && let Some(editor) = &mut s.editor
                {
                    let index = if self.pagination.page() < old_page {
                        visible.end - 1
                    } else {
                        (visible.start + slot).min(visible.end - 1)
                    };
                    editor.restore = Some(rows[index].id.clone());
                }
                s.sync(
                    rows[visible.clone()]
                        .iter()
                        .map(|row| (row.id.clone(), row.name.clone())),
                );
                if let Some(key) = s.editor.as_mut().and_then(|e| e.next_row.take()) {
                    s.select(&key, false, false);
                }
            }
            let before = self.sort;
            file_row(ui, a, None, self.selection.as_mut(), &mut self.sort);
            if before != self.sort {
                self.pagination.reset();
                if let Some(s) = &mut self.selection {
                    s.clear();
                }
                ui.ctx().request_repaint();
            }
            if self
                .filters
                .as_ref()
                .is_some_and(|f| f.since.value().is_err())
            {
                ui.vertical_centered(|ui| {
                    ui.add_space(45.);
                    ui.colored_label(color(a.negative), "请修正时间后查看结果");
                    ui.colored_label(color(a.muted), "请输入 00:00 至 23:59 的时间");
                    if let Some(text) = receipt {
                        ui.colored_label(color(a.muted), text);
                    }
                });
                return;
            }
            if rows.is_empty() {
                ui.vertical_centered(|ui| {
                    ui.add_space(65.);
                    ui.label(
                        RichText::new(if files.iter().any(|f| f.folder == self.current) {
                            "没有匹配的文件"
                        } else {
                            "此目录为空"
                        })
                        .color(color(a.muted)),
                    );
                    if let Some(text) = receipt {
                        ui.colored_label(color(a.muted), text);
                    }
                });
                return;
            }
            let height = (ui.available_height() - a.button as f32 - 22.).max(50.);
            egui::ScrollArea::vertical()
                .id_salt(("files", &self.current, self.pagination.page()))
                .max_height(height)
                .auto_shrink([false, false])
                .show(ui, |ui| {
                    ui.spacing_mut().item_spacing.y = 0.;
                    let page = &rows[visible];
                    for (i, entry) in page.iter().enumerate() {
                        file_row(ui, a, Some(entry), self.selection.as_mut(), &mut self.sort);
                        if i + 1 == page.len() {
                            break;
                        }
                        let at = ui.next_widget_position().y;
                        ui.painter()
                            .hline(ui.max_rect().x_range(), at, (1., color(a.separator)));
                    }
                });
            ui.painter().hline(
                ui.max_rect().x_range(),
                ui.next_widget_position().y,
                (1., color(a.separator)),
            );
            ui.add_space(7.);
            ui.allocate_ui_with_layout(
                vec2(ui.available_width(), a.button as f32),
                Layout::left_to_right(Align::Center),
                |ui| {
                    ui.add(
                        egui::Label::new(
                            RichText::new(
                                receipt
                                    .map(str::to_owned)
                                    .unwrap_or_else(|| format!("共 {} 项", rows.len())),
                            )
                            .size(a.caption as f32)
                            .color(color(a.muted)),
                        )
                        .truncate(),
                    );
                    let page_width = ((rows.len().div_ceil(self.pagination.size()).min(7) + 2)
                        as f32)
                        * (a.button as f32 + 3.);
                    ui.add_space((ui.available_width() - page_width - 10.).max(0.));
                    ui.add_enabled_ui(!blocked, |ui| self.pagination.show(ui, a, rows.len()));
                },
            );
        });
    }
}
// Keep headings and values on identical tab stops. Hide only size in a narrow detail panel.
fn file_row(
    ui: &mut Ui,
    a: Appearance,
    file: Option<&AssetEntry>,
    mut selection: Option<&mut super::PageSelection>,
    sort: &mut Option<(Column, bool)>,
) {
    let height = if file.is_some() {
        a.row as f32 + 8.
    } else {
        a.button as f32 + 4.
    };
    let (_, rect) = ui.allocate_space(vec2(ui.available_width(), height));
    if file.is_none() {
        ui.painter()
            .rect_filled(rect, a.control_radius as u8, color(a.panel));
    }
    let mut inner = rect.shrink2(vec2(12., 0.));
    if selection.is_some() {
        inner.max.x -= a.button as f32;
    }
    let interactive = selection.is_some() && file.is_some();
    let mut selected = false;
    let mut editing = false;
    if let Some(s) = selection.as_deref_mut() {
        if let Some(entry) = file {
            if let Some(e) = &mut s.editor
                && e.is_editing()
            {
                e.hit_rows
                    .push((rect.intersect(ui.clip_rect()), entry.id.clone()));
            }
            editing = s
                .editor
                .as_ref()
                .and_then(|e| e.draft.as_ref())
                .is_some_and(|d| d.id == entry.id);
            if !editing
                && s.editor
                    .as_ref()
                    .is_none_or(|e| e.draft.as_ref().is_none_or(|d| d.error().is_none()))
            {
                selected = s.row(ui, a, rect, &entry.id, &entry.name);
            }
        } else if s.editor.as_ref().is_none_or(|e| !e.is_editing()) {
            let occupied = !s.ids().is_empty()
                || s.editor
                    .as_ref()
                    .is_some_and(|e| !e.dismissed && !e.history.is_empty());
            super::selection_toolbar(ui, a, rect, s);
            if occupied {
                return;
            }
        }
    }
    if file.is_none() {
        let time = inner.with_min_x(inner.right() - 76.);
        let size = inner
            .with_max_x(time.left() - 10.)
            .with_min_x(time.left() - 90.);
        let wide = rect.width() >= 370.;
        let name = inner.with_max_x(if wide { size.left() } else { time.left() } - 8.);
        for (col, label, bounds) in [
            (Column::Name, "文件名", name),
            (Column::Size, "大小", size),
            (Column::Time, "更新时间", time),
        ] {
            if col == Column::Size && !wide {
                continue;
            }
            let response = ui
                .interact(
                    bounds.shrink2(vec2(0., 5.)),
                    ui.make_persistent_id(("sort", col as u8)),
                    egui::Sense::click(),
                )
                .on_hover_cursor(egui::CursorIcon::PointingHand);
            let active = sort.is_some_and(|(c, _)| c == col);
            let desc = *sort == Some((col, true));
            response.widget_info(|| {
                egui::WidgetInfo::selected(
                    egui::accesskit::Role::Button,
                    ui.is_enabled(),
                    active,
                    format!("按{label}排序"),
                )
            });
            if active {
                ui.ctx().accesskit_node_builder(response.id, |node| {
                    node.set_description(if desc { "降序" } else { "升序" })
                });
            }
            super::focus_ring(ui, a, &response);
            let (p, align) = if col == Column::Name {
                (bounds.left_center(), egui::Align2::LEFT_CENTER)
            } else {
                (bounds.right_center(), egui::Align2::RIGHT_CENTER)
            };
            let arrow = if desc {
                " ↓"
            } else if active || response.hovered() {
                " ↑"
            } else {
                ""
            };
            ui.painter().text(
                p,
                align,
                if col == Column::Name || arrow.is_empty() {
                    format!("{label}{arrow}")
                } else {
                    format!("{} {label}", arrow.trim())
                },
                egui::FontId::proportional(a.caption as f32),
                color(if active || response.hovered() {
                    a.accent
                } else {
                    a.muted
                }),
            );
            if response.clicked()
                && selection
                    .as_ref()
                    .is_none_or(|s| s.editor.as_ref().is_none_or(|e| !e.is_editing()))
            {
                *sort = if desc { None } else { Some((col, active)) };
            }
        }
        return;
    }
    let mut title = inner;
    let mut cell = |bounds: egui::Rect, align, text: &str, primary: bool| {
        // A single accessible hit target owns the row. Text selection must not
        // consume clicks on the file name or announce it a second time.
        if interactive {
            let ink = color(if primary { a.ink } else { a.muted });
            let size = if primary { a.body } else { a.caption };
            let mut job = egui::text::LayoutJob::simple_singleline(
                text.to_owned(),
                egui::FontId::proportional(size as f32),
                ink,
            );
            job.wrap = egui::text::TextWrapping::truncate_at_width(bounds.width().max(1.));
            let galley = ui.painter().layout_job(job);
            let x = if primary {
                bounds.left()
            } else {
                bounds.right() - galley.size().x
            };
            let pos = egui::pos2(x, bounds.center().y - galley.size().y * 0.5);
            ui.painter().galley(pos, galley, ink);
            return;
        }
        let style = if primary {
            RichText::new(text).size(a.body as f32).color(color(a.ink))
        } else {
            RichText::new(text)
                .size(a.caption as f32)
                .color(color(a.muted))
        };
        ui.scope_builder(
            egui::UiBuilder::new().max_rect(bounds).layout(align),
            |ui| {
                ui.add(
                    egui::Label::new(style)
                        .sense(egui::Sense::hover())
                        .truncate(),
                );
            },
        );
    };
    let right = Layout::right_to_left(Align::Center);
    let time = inner.with_min_x(inner.max.x - 76.);
    cell(time, right, file.map_or("更新时间", |f| &f.time), false);
    title.max.x = time.left() - 10.;
    if rect.width() >= 370. {
        let size = title.with_min_x(title.max.x - 80.);
        cell(size, right, file.map_or("大小", |f| &f.size), false);
        title.max.x = size.left() - 10.;
    }
    if let Some(entry) = file {
        let icon =
            egui::Rect::from_center_size(title.left_center() + vec2(15., 0.), vec2(30., 30.));
        title.min.x += 40.;
        if !editing {
            cell(
                title,
                Layout::left_to_right(Align::Center),
                &entry.name,
                true,
            );
        }
        ui.painter().rect_filled(
            icon,
            a.control_radius as u8,
            color(if selected { a.accent } else { a.wash }),
        );
        symbols::action(
            ui.painter(),
            icon.center(),
            Icon::Document,
            color(if selected { a.panel } else { a.accent }),
        );
        if editing && let Some(editor) = selection.and_then(|s| s.editor.as_mut()) {
            editor.edit_row(ui, a, title.with_min_x(title.left() - 9.), entry);
        }
    }
}
