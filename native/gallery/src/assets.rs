use serein_native::{
    Appearance, egui,
    ui::{self as kit, AssetAction, AssetEntry, AssetLibrary, Command, Icon, TreeNode},
};

#[derive(serde::Deserialize)]
struct Data {
    root: TreeNode,
    files: Vec<AssetEntry>,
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
        if !self.composing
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
        let entry = kit::button(ui, a, "命令面板", kit::Button::Quiet, Some(Icon::Search));
        kit::focus_ring(ui, a, &entry);
        if entry.clicked() {
            self.menu.open(ui.ctx(), Some(entry.id));
        }
    }
    pub fn overlay(&mut self, ctx: &egui::Context, a: Appearance) {
        if let Some(filters) = &mut self.browser.filters {
            let commands = [
                Command {
                    id: AssetAction::Clear,
                    label: "清除筛选",
                    keywords: &["clear filters", "reset"],
                    icon: Icon::ClearFilters,
                    enabled: filters.active(),
                },
                Command {
                    id: AssetAction::Types,
                    label: "筛选文件类型",
                    keywords: &["filter by type", "extension"],
                    icon: Icon::Filter,
                    enabled: true,
                },
                Command {
                    id: AssetAction::Time,
                    label: "设置更新时间",
                    keywords: &["updated since", "time"],
                    icon: Icon::Clock,
                    enabled: true,
                },
            ];
            if let Some(action) =
                self.menu
                    .show(ctx, a, egui::Id::unique("asset-commands"), &commands)
            {
                filters.request(action);
            }
        }
    }
    pub fn show(&mut self, ui: &mut egui::Ui, a: Appearance) {
        self.browser.show(ui, a, &self.data.root, &self.data.files);
    }
}
