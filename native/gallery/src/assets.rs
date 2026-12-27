use serein_native::{
    Appearance, egui,
    ui::{AssetEntry, AssetLibrary, TreeNode},
};

#[derive(serde::Deserialize)]
struct Data {
    root: TreeNode,
    files: Vec<AssetEntry>,
}

pub struct Assets {
    data: Data,
    browser: AssetLibrary,
}
impl Default for Assets {
    fn default() -> Self {
        let data: Data =
            serde_json::from_str(include_str!("../../../templates/assets/library.json"))
                .expect("embedded asset records");
        let mut browser = AssetLibrary::new(&data.root, "brand");
        browser.pagination = serein_native::ui::Pagination::new(3);
        Self { data, browser }
    }
}
impl Assets {
    pub fn show(&mut self, ui: &mut egui::Ui, a: Appearance) {
        self.browser.show(ui, a, &self.data.root, &self.data.files);
    }
}
