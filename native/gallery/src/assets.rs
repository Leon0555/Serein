use serein_native::{
    Appearance, egui,
    ui::{self as kit, AssetAction, AssetEntry, AssetLibrary, Command, Icon, TreeNode},
};

#[derive(serde::Deserialize)]
struct Data {
    root: TreeNode,
    files: Vec<AssetEntry>,
}

#[derive(Clone, Copy)]
enum Intent {
    Filter(AssetAction),
    Select(kit::SelectionAction),
}

pub struct Assets {
    data: Data,
    browser: AssetLibrary,
    menu: kit::CommandMenu,
    composing: bool,
}
impl Default for Assets {
    fn default() -> Self {
        let data: Data =
            serde_json::from_str(include_str!("../../../templates/assets/library.json"))
                .expect("embedded asset records");
        let mut browser = AssetLibrary::new(&data.root, "brand");
        browser.pagination = serein_native::ui::Pagination::new(3);
        let mut selection = kit::PageSelection::default();
        selection.editor = Some(Default::default());
        browser.selection = Some(selection);
        browser.filters = Some(Default::default());
        Self {
            data,
            browser,
            menu: Default::default(),
            composing: false,
        }
    }
}
impl Assets {
    pub fn prepare_input(&mut self, input: &mut egui::RawInput) {
        self.composing = self.menu.prepare_input(input).handling;
    }
    pub fn block_background(&mut self, ui: &mut egui::Ui) -> bool {
        if let Some(e) = self
            .browser
            .selection
            .as_mut()
            .and_then(|s| s.editor.as_mut())
        {
            e.leave_on_action(ui);
        }
        if !self.composing
            && !self
                .browser
                .selection
                .as_ref()
                .and_then(|s| s.editor.as_ref())
                .is_some_and(|e| e.is_editing())
            && !egui::Popup::is_any_open(ui.ctx())
            && ui.input_mut(|i| i.consume_key(egui::Modifiers::COMMAND, egui::Key::K))
        {
            self.menu.open(ui.ctx(), None);
        }
        self.menu.is_open()
    }
    pub fn actions(&mut self, ui: &mut egui::Ui, a: Appearance) {
        if ui.available_width() > 274. {
            kit::shortcut(ui, a, "Ctrl K");
        }
        let editing = self
            .browser
            .selection
            .as_ref()
            .and_then(|s| s.editor.as_ref())
            .is_some_and(|e| e.is_editing());
        let entry = ui
            .add_enabled_ui(!editing, |ui| {
                kit::button(ui, a, "命令面板", kit::Button::Quiet, Some(Icon::Search))
            })
            .inner;
        kit::focus_ring(ui, a, &entry);
        if entry.clicked() {
            self.menu.open(ui.ctx(), Some(entry.id));
        }
    }
    pub fn overlay(&mut self, ctx: &egui::Context, a: Appearance) {
        if let Some(filters) = &mut self.browser.filters {
            let mut commands = vec![
                Command {
                    id: Intent::Filter(AssetAction::Clear),
                    label: "清除筛选",
                    keywords: &["clear filters", "reset"],
                    icon: Icon::ClearFilters,
                    enabled: filters.active(),
                },
                Command {
                    id: Intent::Filter(AssetAction::Types),
                    label: "筛选文件类型",
                    keywords: &["filter by type", "extension"],
                    icon: Icon::Filter,
                    enabled: true,
                },
                Command {
                    id: Intent::Filter(AssetAction::Time),
                    label: "设置更新时间",
                    keywords: &["updated since", "time"],
                    icon: Icon::Clock,
                    enabled: true,
                },
            ];
            if let Some(s) = &self.browser.selection {
                commands.extend(s.items().into_iter().map(|item| Command {
                    id: Intent::Select(item.action),
                    label: item.label,
                    keywords: &[],
                    icon: item.icon,
                    enabled: item.enabled,
                }));
            }
            if let Some(action) =
                self.menu
                    .show(ctx, a, egui::Id::unique("asset-commands"), &commands)
            {
                match action {
                    Intent::Filter(f) => filters.request(f),
                    Intent::Select(a) => {
                        if let Some(s) = &mut self.browser.selection {
                            s.perform(ctx, a)
                        }
                    }
                }
            }
        }
    }
    pub fn show(&mut self, ui: &mut egui::Ui, a: Appearance) {
        self.browser.show(ui, a, &self.data.root, &self.data.files);
    }
}
