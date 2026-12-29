#![cfg_attr(windows, windows_subsystem = "windows")]
// Copy into a native Serein application's src/main.rs.
use serein_native::{
    Preset, eframe, egui,
    ui::{
        self as kit, Button, Command, CommandMenu, Icon, InlineRename, MultiSelector,
        PageSelection, Pagination, Surface, TimeInput, TreeList, TreeNode, Workspace, breadcrumbs,
        reorder_list, selection_toolbar,
    },
};

struct Browse {
    surface: Surface,
    root: TreeNode,
    tree: TreeList,
    current: String,
    pages: Pagination,
    selection: PageSelection,
    types: Vec<&'static str>,
    since: TimeInput,
    menu: CommandMenu,
    composing: bool,
    order: Vec<(String, String)>,
    draft: Option<InlineRename>,
    title: String,
    previous: Option<Vec<(String, String)>>,
}

impl eframe::App for Browse {
    fn raw_input_hook(&mut self, _: &egui::Context, input: &mut egui::RawInput) {
        self.composing = self.menu.prepare_input(input).handling;
    }
    fn ui(&mut self, ui: &mut egui::Ui, frame: &mut eframe::Frame) {
        self.surface.sync(ui, frame, Preset::Sunset);
        let a = self.surface.appearance(ui, Preset::Sunset);
        if self.draft.is_none()
            && !self.composing
            && !egui::Popup::is_any_open(ui.ctx())
            && ui.input_mut(|i| i.consume_key(egui::Modifiers::COMMAND, egui::Key::K))
        {
            self.menu.open(ui.ctx(), None);
        }
        if self.menu.is_open() {
            ui.disable();
            ui.set_opacity(1.);
        }
        let mut window = Workspace::new(ui, a, None);
        let ui = &mut window.content;
        let time_id = ui.make_persistent_id("time");
        egui::ScrollArea::vertical().show(ui, |ui| {
            let selected = self.tree.show(ui, a, "folders", &self.root, &self.current);
            let parts = self.root.path(&self.current).unwrap_or_default();
            let path: Vec<_> = parts
                .iter()
                .map(|n| (n.id.as_str(), n.label.as_str()))
                .collect();
            let parent = breadcrumbs(ui, a, &path);
            if let Some(id) = selected.map(|n| n.id.as_str()).or(parent) {
                self.current = id.to_owned();
                self.tree.reveal(&self.root, id);
                self.pages.reset();
                ui.ctx().request_repaint();
            }
            let types = MultiSelector {
                id: ui.make_persistent_id("type"),
                label: "文件类型",
                placeholder: "全部类型",
                options: &[("PNG", "PNG"), ("SVG", "SVG")],
                disabled: &[],
            }
            .show(ui, a, &mut self.types);
            let time = self.since.show(ui, a, time_id, "更新不早于");
            if types.changed() || time.changed() {
                self.selection.clear();
                self.pages.reset();
            }
            let button = kit::button(ui, a, "命令面板", Button::Quiet, Some(Icon::Search));
            if button.clicked() {
                self.menu.open(ui.ctx(), Some(button.id));
            }
            let files = [
                ("标识.png", "PNG", "08:15"),
                ("字标.svg", "SVG", "09:30"),
                ("封面.png", "PNG", "10:20"),
            ];
            let in_brand = self.current == "brand";
            match self.since.value() {
                Err(message) => {
                    self.selection.sync([]);
                    ui.colored_label(kit::color(a.negative), message);
                }
                Ok(since) => {
                    let rows: Vec<_> = files
                        .iter()
                        .filter(|(_, kind, updated)| {
                            in_brand
                                && (self.types.is_empty() || self.types.contains(kind))
                                && since.is_none_or(|t| *updated >= t)
                        })
                        .collect();
                    if rows.is_empty() {
                        ui.label(if in_brand {
                            "没有匹配的文件"
                        } else {
                            "此目录为空"
                        });
                    }
                    let page = &rows[self.pages.range(rows.len())];
                    self.selection.sync(
                        page.iter()
                            .map(|(name, _, _)| (name.to_string(), name.to_string())),
                    );
                    let (_, bar) =
                        ui.allocate_space(egui::vec2(ui.available_width(), a.button as f32 + 4.));
                    selection_toolbar(ui, a, bar, &mut self.selection);
                    for (name, _, minute) in page {
                        let (_, rect) =
                            ui.allocate_space(egui::vec2(ui.available_width(), a.row as f32));
                        self.selection.row(ui, a, rect, name, name);
                        ui.painter().text(
                            rect.left_center() + egui::vec2(8., 0.),
                            egui::Align2::LEFT_CENTER,
                            format!("{name} · {minute}"),
                            egui::FontId::proportional(a.body as f32),
                            kit::color(a.ink),
                        );
                    }
                    if rows.len() > self.pages.size() {
                        self.pages.show(ui, a, rows.len());
                    }
                }
            }
            ui.horizontal(|ui| {
                if let Some(draft) = &mut self.draft {
                    let (_, rect) = ui.allocate_space(egui::vec2(200., a.row as f32));
                    if let Some(commit) = draft.show(ui, a, rect) {
                        if !commit {
                            self.draft = None
                        } else if draft.validate(std::iter::empty()) {
                            self.title = draft.name.trim().to_owned();
                            self.draft = None;
                        }
                    }
                } else if kit::button(ui, a, &self.title, Button::Quiet, Some(Icon::Pencil))
                    .clicked()
                {
                    self.draft = Some(InlineRename::new("title", &self.title));
                }
                if ui
                    .add_enabled_ui(self.previous.is_some(), |ui| {
                        kit::button(ui, a, "撤销排序", Button::Quiet, Some(Icon::Undo))
                    })
                    .inner
                    .clicked()
                    && let Some(before) = self.previous.take()
                {
                    self.order = before;
                }
            });
            let before = self.order.clone();
            if reorder_list(ui, a, &mut self.order) {
                self.previous = Some(before)
            }
        });
        let commands = [
            Command {
                id: "clear",
                label: "清除筛选",
                keywords: &["clear filters"],
                icon: Icon::ClearFilters,
                enabled: !self.types.is_empty() || !self.since.draft().is_empty(),
            },
            Command {
                id: "brand",
                label: "打开品牌",
                keywords: &["brand"],
                icon: Icon::Folder,
                enabled: true,
            },
        ];
        if let Some(action) = self
            .menu
            .show(ui.ctx(), a, egui::Id::unique("commands"), &commands)
        {
            match action {
                "clear" => {
                    self.types.clear();
                    self.since.clear(ui.ctx(), time_id);
                }
                "brand" => {
                    self.current = "brand".into();
                    self.tree.reveal(&self.root, "brand");
                }
                _ => return,
            }
            self.pages.reset();
        }
    }
}

fn main() -> eframe::Result {
    eframe::run_native(
        "Browse",
        Default::default(),
        Box::new(|cc| {
            let root = TreeNode {
                id: "root".into(),
                label: "资料库".into(),
                children: vec![TreeNode {
                    id: "brand".into(),
                    label: "品牌".into(),
                    children: vec![],
                }],
            };
            let mut tree = TreeList::default();
            tree.reveal(&root, "brand");
            let surface = Surface::default();
            surface.install(&cc.egui_ctx, Preset::Sunset);
            Ok(Box::new(Browse {
                surface,
                root,
                tree,
                current: "brand".into(),
                pages: Pagination::new(2),
                selection: PageSelection::default(),
                types: Vec::new(),
                since: TimeInput::default(),
                menu: CommandMenu::default(),
                composing: false,
                order: vec![
                    ("1".into(), "封面".into()),
                    ("2".into(), "正文".into()),
                    ("3".into(), "附录".into()),
                ],
                draft: None,
                title: "章节顺序".into(),
                previous: None,
            }))
        }),
    )
}
