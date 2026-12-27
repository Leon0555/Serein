#![cfg_attr(windows, windows_subsystem = "windows")]
// Copy into a native Serein application's src/main.rs.
use serein_native::{
    Preset, eframe, egui,
    ui::{Pagination, Surface, TreeList, TreeNode, Workspace, breadcrumbs},
};

struct Browse {
    surface: Surface,
    root: TreeNode,
    tree: TreeList,
    current: String,
    pages: Pagination,
}

impl eframe::App for Browse {
    fn ui(&mut self, ui: &mut egui::Ui, frame: &mut eframe::Frame) {
        self.surface.sync(ui, frame, Preset::Sunset);
        let a = self.surface.appearance(ui, Preset::Sunset);
        let mut window = Workspace::new(ui, a, None);
        let ui = &mut window.content;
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
        let files: &[&str] = if self.current == "brand" {
            &["标识", "字标", "封面"]
        } else {
            &[]
        };
        if files.is_empty() {
            ui.label("此目录为空");
        }
        for name in &files[self.pages.range(files.len())] {
            ui.label(*name);
        }
        self.pages.show(ui, a, files.len());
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
            }))
        }),
    )
}
