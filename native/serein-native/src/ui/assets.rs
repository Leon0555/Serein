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

pub struct AssetLibrary {
    current: String,
    /// Set `tree.variant` to opt into connecting lines without changing navigation.
    pub tree: TreeList,
    width: u16,
    pub pagination: Pagination,
}
impl AssetLibrary {
    pub fn new(root: &TreeNode, current: &str) -> Self {
        let mut tree = TreeList::default();
        tree.reveal(root, current);
        Self {
            current: current.to_owned(),
            tree,
            width: 260,
            pagination: Pagination::new(10),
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
        }
    }

    pub fn show(&mut self, ui: &mut Ui, a: Appearance, root: &TreeNode, files: &[AssetEntry]) {
        let mut split = Split::new(ui, a, "asset-library", &mut self.width, 395.);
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
                    }
                });
        });
        let right = split.detail.available_size();
        panel(&mut split.detail, a, right, |ui| {
            let Some(path) = root.path(&self.current) else {
                ui.label("目录不存在");
                return;
            };
            let crumbs = path
                .iter()
                .map(|n| (n.id.as_str(), n.label.as_str()))
                .collect::<Vec<_>>();
            if let Some(id) = super::breadcrumbs(ui, a, &crumbs) {
                self.navigate(root, id);
                ui.ctx().request_repaint();
            }
            let rows: Vec<_> = files
                .iter()
                .filter(|item| item.folder == self.current)
                .collect();
            let visible = self.pagination.range(rows.len());
            file_row(ui, a, None);
            if rows.is_empty() {
                ui.vertical_centered(|ui| {
                    ui.add_space(65.);
                    ui.label(RichText::new("此目录为空").color(color(a.muted)));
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
                        file_row(ui, a, Some(entry));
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
                            RichText::new(format!("共 {} 项", rows.len()))
                                .size(a.caption as f32)
                                .color(color(a.muted)),
                        )
                        .truncate(),
                    );
                    let page_width = ((rows.len().div_ceil(self.pagination.size()).min(7) + 2)
                        as f32)
                        * (a.button as f32 + 3.);
                    ui.add_space((ui.available_width() - page_width - 10.).max(0.));
                    self.pagination.show(ui, a, rows.len());
                },
            );
        });
    }
}
// Keep headings and values on identical tab stops. Hide only size in a narrow detail panel.
fn file_row(ui: &mut Ui, a: Appearance, file: Option<&AssetEntry>) {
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
    let inner = rect.shrink2(vec2(12., 0.));
    let mut title = inner;
    let mut cell = |bounds, align, text: &str, primary: bool| {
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
                ui.add(egui::Label::new(style).truncate());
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
        cell(
            title,
            Layout::left_to_right(Align::Center),
            &entry.name,
            true,
        );
        ui.painter()
            .rect_filled(icon, a.control_radius as u8, color(a.wash));
        symbols::action(ui.painter(), icon.center(), Icon::Document, color(a.accent));
    } else {
        cell(title, Layout::left_to_right(Align::Center), "文件名", false);
    }
}
