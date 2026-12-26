//! A fixed-height table. Keys come from the host and survive view changes.
use super::{Appearance, Icon, Tone, badges::Indicator, card, color, focus_visible};
use eframe::egui::{
    self, Align2, FontId, Id, Key, Modifiers, Rect, Sense, Ui, WidgetInfo, accesskit::Role, vec2,
};

pub struct GridColumn<'a> {
    pub label: &'a str,
    pub min: f32,
    pub weight: f32,
}
#[derive(Clone, Copy)]
pub enum GridCell<'a> {
    Text(&'a str),
    WithIcon(&'a str, Icon),
    Badge(&'a str, Tone),
    Status(&'a str, Tone),
}
impl<'a> GridCell<'a> {
    pub fn value(self) -> &'a str {
        match self {
            Self::Text(text)
            | Self::Badge(text, _)
            | Self::Status(text, _)
            | Self::WithIcon(text, _) => text,
        }
    }
    fn paint(self, ui: &Ui, a: Appearance, mut rect: Rect, primary: bool) {
        let mut label = rect;
        label.min.x += 11.;
        match self {
            Self::Badge(text, tone) => Indicator::Badge.paint(ui, a, label, text, tone),
            Self::Status(text, tone) => Indicator::Dot.paint(ui, a, label, text, tone),
            _ => {
                if let Self::WithIcon(_, icon) = self {
                    super::symbols::action(
                        &ui.painter().with_clip_rect(ui.clip_rect().intersect(rect)),
                        label.left_center() + vec2(8., 0.),
                        icon,
                        color(a.muted),
                    );
                    rect.min.x += 23.;
                }
                text(
                    ui,
                    rect,
                    self.value(),
                    a.body as f32,
                    if primary { a.ink } else { a.nav_ink },
                );
            }
        }
    }
}
/// Keys must be stable and unique in the data set. Actions stay local to this record.
pub trait GridRow {
    type Key: Copy + Ord + std::hash::Hash + std::fmt::Debug;
    type Action: Copy;
    fn actions(&self) -> &[super::MenuItem<'_, Self::Action>] {
        &[]
    }
    fn key(&self) -> Self::Key;
    fn label(&self) -> &str;
    fn cell(&self, column: usize) -> GridCell<'_>;
    fn compare(&self, other: &Self, column: usize) -> std::cmp::Ordering {
        self.cell(column).value().cmp(other.cell(column).value())
    }
}
/// The origin is the focus target to restore once a dialog or drawer closes.
pub enum GridEvent<K, T> {
    Open { key: K, origin: Id },
    Action { key: K, origin: Id, action: T },
}
/// Use one state per table. K is the stable key type supplied by the host.
pub struct DataGrid<K> {
    popup: Option<Id>,
    reveal: Option<K>,
    scroll: f32,
    sort: Option<(usize, bool)>,
    offsets: Vec<f32>,
    reset_scroll: bool,
}

fn text(ui: &Ui, rect: Rect, label: &str, size: f32, ink: u32) {
    let clip = ui.clip_rect().intersect(rect.shrink2(vec2(7., 0.)));
    if clip.is_positive() {
        ui.painter().with_clip_rect(clip).text(
            rect.left_center() + vec2(11., 0.),
            Align2::LEFT_CENTER,
            label,
            FontId::proportional(size),
            color(ink),
        );
    }
}

fn check(
    ui: &Ui,
    a: Appearance,
    row: Rect,
    id: Id,
    label: &str,
    checked: bool,
    mixed: bool,
) -> egui::Response {
    let rect = Rect::from_center_size(row.left_center() + vec2(25., 0.), vec2(32., 32.));
    let r = ui
        .interact(rect, id, Sense::click())
        .on_hover_cursor(egui::CursorIcon::PointingHand);
    r.widget_info(|| WidgetInfo::selected(Role::CheckBox, ui.is_enabled(), checked, label));
    if mixed {
        ui.ctx()
            .accesskit_node_builder(r.id, |n| n.set_toggled(egui::accesskit::Toggled::Mixed));
    }
    super::controls::paint_check(ui, a, &r, rect.center(), checked, mixed);
    if focus_visible(&r) {
        ui.painter().rect_stroke(
            rect.shrink(2.),
            6,
            (1.5, color(a.accent)),
            egui::StrokeKind::Inside,
        );
    }
    r
}

fn row_actions<R: GridRow>(
    ui: &mut Ui,
    a: Appearance,
    record: &R,
    row: &egui::Response,
    tick: &egui::Response,
    popup: &mut Option<Id>,
) -> Option<GridEvent<R::Key, R::Action>> {
    let key = record.key();
    let items = record.actions();
    if !items.is_empty() {
        let id = row.id.with("more");
        let rect = Rect::from_center_size(row.rect.right_center() - vec2(27., 0.), vec2(32., 32.));
        let button = ui
            .interact(rect, id, Sense::click())
            .on_hover_cursor(egui::CursorIcon::PointingHand);
        button.widget_info(|| {
            WidgetInfo::labeled(
                Role::Button,
                ui.is_enabled(),
                format!("更多操作 · {}", record.label()),
            )
        });
        let menu = id.with("action-menu");
        let hot = button.hovered() || egui::Popup::is_id_open(ui.ctx(), menu);
        if hot {
            ui.painter()
                .rect_filled(rect, a.control_radius as u8, color(a.fill));
        }
        super::symbols::action(
            ui.painter(),
            rect.center(),
            Icon::More,
            color(if hot { a.ink } else { a.muted }),
        );
        super::focus_ring(ui, a, &button);
        let secondary =
            row.secondary_clicked() || button.secondary_clicked() || tick.secondary_clicked();
        let keyboard = (row.has_focus() || button.has_focus() || tick.has_focus())
            && ui.input_mut(|i| i.consume_key(Modifiers::SHIFT, Key::F10));
        let activated = button.clicked() || secondary || keyboard;
        if let Some(action) =
            super::menu::anchored_menu(ui, a, &button, items, activated, secondary)
        {
            return Some(GridEvent::Action {
                key,
                origin: id,
                action,
            });
        }
        if egui::Popup::is_id_open(ui.ctx(), menu) {
            *popup = Some(menu);
        }
    }
    row.clicked().then_some(GridEvent::Open {
        key,
        origin: row.id,
    })
}

impl<K> Default for DataGrid<K> {
    fn default() -> Self {
        Self {
            popup: None,
            reveal: None,
            scroll: 0.,
            sort: None,
            offsets: Vec::new(),
            reset_scroll: false,
        }
    }
}
impl<K: Copy + Ord + std::hash::Hash + std::fmt::Debug> DataGrid<K> {
    pub fn scroll_to_start(&mut self) {
        self.reset_scroll = true;
        self.reveal = None;
    }
    /// Request the minimum scroll needed to keep a record visible after its sort key changes.
    pub fn reveal(&mut self, key: K) {
        self.reveal = Some(key);
    }
    fn heading(
        &mut self,
        ui: &mut Ui,
        a: Appearance,
        id: Id,
        index: usize,
        rect: Rect,
        col: &GridColumn<'_>,
    ) {
        use egui::accesskit::SortDirection;
        let r = ui
            .interact(
                rect.shrink2(vec2(5., 2.)),
                id.with(("heading", index)),
                Sense::click(),
            )
            .on_hover_cursor(egui::CursorIcon::PointingHand);
        r.widget_info(|| WidgetInfo::labeled(Role::ColumnHeader, ui.is_enabled(), col.label));
        if r.clicked() {
            self.sort = Some((index, self.sort == Some((index, false))));
            self.scroll_to_start();
        }
        let selected = self.sort.is_some_and(|(j, _)| j == index);
        let ink = if selected || r.hovered() {
            a.ink
        } else {
            a.muted
        };
        let mut label = rect;
        label.max.x -= 14.;
        text(ui, label, col.label, a.caption as f32, ink);
        if selected || r.hovered() || focus_visible(&r) {
            let desc = self.sort == Some((index, true));
            let dir = if desc { 1. } else { -1. };
            let x = (rect.left()
                + 19.
                + ui.painter()
                    .layout_no_wrap(
                        col.label.to_owned(),
                        FontId::proportional(a.caption as f32),
                        color(ink),
                    )
                    .size()
                    .x)
                .min(rect.right() - 12.);
            let c = egui::pos2(x, rect.center().y);
            let axis = c + vec2(0., 4. * dir);
            let p = ui.painter();
            let pen = (1.35, color(if selected { a.accent } else { a.muted }));
            p.line_segment([c - vec2(0., 4. * dir), axis], pen);
            for dx in [-3., 3.] {
                p.line_segment([axis, axis + vec2(dx, -3. * dir)], pen);
            }
            if selected {
                ui.ctx().accesskit_node_builder(r.id, |n| {
                    n.set_sort_direction(if desc {
                        SortDirection::Descending
                    } else {
                        SortDirection::Ascending
                    })
                });
            }
        }
        if focus_visible(&r) {
            ui.painter()
                .rect_stroke(r.rect, 6, (1.5, color(a.accent)), egui::StrokeKind::Inside);
        }
    }

    fn resize(
        &mut self,
        ui: &mut Ui,
        a: Appearance,
        id: Id,
        columns: &[GridColumn],
        header: Rect,
        cols: &mut [std::ops::RangeInclusive<f32>],
    ) {
        use egui::{Key, Modifiers};
        self.offsets.resize(columns.len(), 0.);
        for j in 0..cols.len().saturating_sub(1) {
            let x = *cols[j].end();
            let left = *cols[j].start();
            let right = *cols[j + 1].end();
            let low = (left + columns[j].min).min(x);
            let high = (right - columns[j + 1].min).max(x);
            let boundary = (x + self.offsets[j]).clamp(low, high);
            cols[j] = left..=boundary;
            cols[j + 1] = boundary..=right;
            let rect = Rect::from_center_size(
                egui::pos2(boundary, header.center().y),
                vec2(10., header.height() - 4.),
            );
            let r = ui
                .interact(rect, id.with(("splitter", j)), Sense::click_and_drag())
                .on_hover_cursor(egui::CursorIcon::ResizeHorizontal);
            r.widget_info(|| {
                WidgetInfo::labeled(
                    Role::Splitter,
                    ui.is_enabled(),
                    format!("调整{}列宽", columns[j].label),
                )
            });
            ui.ctx().accesskit_node_builder(r.id, |n| {
                n.set_numeric_value((boundary - left) as f64);
                n.set_min_numeric_value((low - left) as f64);
                n.set_max_numeric_value((high - left) as f64);
            });
            let mut step = r.drag_delta().x;
            // The previous click can have been on a heading just before the double-click.
            let mut reset = r.double_clicked() || r.triple_clicked();
            if r.has_focus() {
                ui.memory_mut(|m| {
                    m.set_focus_lock_filter(
                        r.id,
                        egui::EventFilter {
                            horizontal_arrows: true,
                            ..Default::default()
                        },
                    )
                });
                ui.input_mut(|i| {
                    if i.consume_key(Modifiers::NONE, Key::ArrowLeft) {
                        step = -12.;
                    }
                    if i.consume_key(Modifiers::NONE, Key::ArrowRight) {
                        step = 12.;
                    }
                    reset |= i.consume_key(Modifiers::NONE, Key::Home);
                });
            }
            if reset || step != 0. {
                self.offsets[j] = if reset {
                    0.
                } else {
                    (boundary + step).clamp(low, high) - x
                };
                ui.ctx().request_repaint();
            }
            let hot = r.hovered() || r.dragged() || focus_visible(&r);
            ui.painter().vline(
                boundary,
                rect.shrink2(vec2(0., 8.)).y_range(),
                if hot {
                    (2., color(a.accent))
                } else {
                    (1., color(a.stroke))
                },
            );
        }
    }
    /// `ui` must reserve a finite viewport. Header and body share column geometry.
    pub fn show<'a, R: GridRow<Key = K> + 'a>(
        &mut self,
        ui: &mut Ui,
        a: Appearance,
        id: Id,
        label: &str,
        columns: &[GridColumn],
        rows: impl IntoIterator<Item = &'a R>,
        selected: &mut std::collections::BTreeSet<R::Key>,
    ) -> Option<GridEvent<R::Key, R::Action>> {
        let mut rows: Vec<_> = rows.into_iter().collect();
        let mut frame = card(a).inner_margin(0).begin(ui);
        let body = &mut frame.content_ui;
        body.spacing_mut().item_spacing = vec2(0., 0.);
        let width = body.available_width();
        let h = (a.row as f32).clamp(42., 60.);
        let head = h - 6.;
        let trailing = if rows.iter().any(|r| !r.actions().is_empty()) {
            48.
        } else {
            12.
        };
        let mut available = (width - 43. - trailing).max(0.);
        let min: f32 = columns.iter().map(|c| c.min).sum();
        let total: f32 = columns.iter().map(|c| c.weight).sum();
        let scale = (available / min.max(1.)).min(1.);
        available = (available - min).max(0.);
        let mut x = body.next_widget_position().x + 43.;
        let mut cols: Vec<_> = columns
            .iter()
            .map(|c| {
                let w = c.min * scale + available * c.weight / total.max(1.);
                let range = x..=x + w;
                x += w;
                range
            })
            .collect();
        let (header, _) = body.allocate_exact_size(vec2(width, head), Sense::hover());
        let mut corners = egui::CornerRadius::same(a.card_radius.saturating_sub(1) as u8);
        corners.sw = 0;
        corners.se = 0;
        body.painter().rect_filled(header, corners, color(a.panel));
        body.painter()
            .hline(header.x_range(), header.bottom(), (1., color(a.separator)));
        self.resize(body, a, id, columns, header, &mut cols);
        for (j, col) in columns.iter().enumerate() {
            let rect = Rect::from_x_y_ranges(cols[j].clone(), header.y_range());
            self.heading(body, a, id, j, rect, col);
        }
        let count = rows.iter().filter(|r| selected.contains(&r.key())).count();
        let all = count != 0 && count == rows.len();
        if check(
            body,
            a,
            header,
            id.with("select-all"),
            "全选筛选结果",
            all,
            count > 0 && !all,
        )
        .clicked()
        {
            for r in &rows {
                if all {
                    selected.remove(&r.key());
                } else {
                    selected.insert(r.key());
                }
            }
            body.ctx().request_repaint();
        }
        if let Some((col, reverse)) = self.sort.filter(|(j, _)| *j < columns.len()) {
            rows.sort_by(|l, r| {
                let cmp = l.compare(r, col);
                if reverse { cmp.reverse() } else { cmp }
            });
        }
        let height = (body.available_height() - 6.).max(h);
        let mut scroll = egui::ScrollArea::vertical()
            .id_salt(id)
            .max_height(height)
            .auto_shrink([false, false]);
        if std::mem::take(&mut self.reset_scroll) {
            scroll = scroll.vertical_scroll_offset(0.);
        }
        let row_id = |r: &R| id.with("row").with(r.key());
        let line_offset = |index: usize| {
            let y = index as f32 * h;
            self.scroll.clamp((y + h - height).max(0.).min(y), y)
        };
        if let Some(key) = self.reveal.take()
            && let Some(index) = rows.iter().position(|r| r.key() == key)
        {
            scroll = scroll.vertical_scroll_offset(line_offset(index));
        }
        if body.is_enabled()
            && !egui::Popup::is_any_open(body.ctx())
            && let Some(f) = body.memory(|m| m.focused())
            && let Some(index) = rows.iter().position(|r| row_id(r) == f)
        {
            let page = (height / h).floor().max(1.) as usize;
            let target = body.input_mut(|i| {
                let mut take = |k| i.consume_key(Modifiers::NONE, k);
                if take(Key::End) {
                    Some(rows.len() - 1)
                } else if take(Key::Home) {
                    Some(0)
                } else if take(Key::ArrowDown) {
                    Some(index + 1)
                } else if take(Key::ArrowUp) {
                    Some(index.saturating_sub(1))
                } else if take(Key::PageUp) {
                    Some(index.saturating_sub(page))
                } else if take(Key::PageDown) {
                    Some(index + page)
                } else {
                    None
                }
            });
            if let Some(next) = target {
                let n = next.min(rows.len() - 1);
                scroll = scroll.vertical_scroll_offset(line_offset(n));
                body.memory_mut(|m| {
                    m.move_focus(egui::FocusDirection::None);
                    m.request_focus(row_id(&rows[n]));
                });
            }
        }
        let previous_popup = self.popup.take();
        let mut event = None;
        let out = scroll.show_rows(body, h, rows.len(), |ui, range| {
            for i in range {
                let record = rows[i];
                let (_, rect) = ui.allocate_space(vec2(width, h));
                let r = ui
                    .interact(rect, row_id(record), Sense::click())
                    .on_hover_cursor(egui::CursorIcon::PointingHand);
                r.widget_info(|| WidgetInfo::labeled(Role::Row, ui.is_enabled(), record.label()));
                if r.clicked() {
                    r.request_focus();
                }
                if r.has_focus() {
                    ui.memory_mut(|m| {
                        m.set_focus_lock_filter(
                            r.id,
                            egui::EventFilter {
                                vertical_arrows: true,
                                ..Default::default()
                            },
                        )
                    });
                }
                let active = selected.contains(&record.key());
                ui.ctx().accesskit_node_builder(r.id, |n| {
                    n.set_selected(active);
                    n.set_row_index(i);
                    let description = columns
                        .iter()
                        .enumerate()
                        .map(|(j, col)| format!("{} {}", col.label, record.cell(j).value()))
                        .collect::<Vec<_>>()
                        .join("，");
                    n.set_description(description);
                });
                if active || r.hovered() || focus_visible(&r) {
                    ui.painter().rect_filled(
                        rect,
                        0,
                        color(if active { a.wash } else { a.hovered }),
                    );
                }
                let tick = check(
                    ui,
                    a,
                    rect,
                    r.id.with("check"),
                    &format!("选择{}", record.label()),
                    active,
                    false,
                );
                if tick.clicked() {
                    if active {
                        selected.remove(&record.key());
                    } else {
                        selected.insert(record.key());
                    }
                    ui.ctx().request_repaint();
                }
                for (j, col) in cols.iter().enumerate() {
                    let cell = Rect::from_x_y_ranges(col.clone(), rect.y_range());
                    record.cell(j).paint(ui, a, cell, j == 0);
                }
                if let Some(action) = row_actions(ui, a, record, &r, &tick, &mut self.popup) {
                    event = Some(action);
                }
                if focus_visible(&r) {
                    ui.painter().rect_stroke(
                        rect.shrink(2.),
                        a.control_radius.min(8) as u8,
                        (1.5, color(a.accent)),
                        egui::StrokeKind::Inside,
                    );
                }
                if i + 1 < rows.len() {
                    ui.painter()
                        .hline(rect.x_range(), rect.bottom(), (1., color(a.separator)));
                }
            }
        });
        if let Some(menu) = previous_popup
            && self.popup != Some(menu)
            && egui::Popup::is_id_open(body.ctx(), menu)
        {
            egui::Popup::close_id(body.ctx(), menu);
        }
        self.scroll = out.state.clamped_offset().y;
        body.add_space(6.);
        let table = frame.end(ui);
        table.widget_info(|| WidgetInfo::labeled(Role::Table, ui.is_enabled(), label));
        ui.ctx()
            .accesskit_node_builder(table.id, |n| n.set_row_count(rows.len()));
        event
    }
}
