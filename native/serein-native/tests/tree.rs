#![cfg(feature = "egui")]

use serein_native::{
    Preferences, egui,
    ui::{AssetLibrary, TreeListVariant, TreeNode},
};

#[test]
fn tree_guides_are_opt_in_and_end_at_the_last_direct_child() {
    let ctx = egui::Context::default();
    let a = Preferences::default().resolve(true, true);
    let root: TreeNode = serde_json::from_str(
        r#"{"id":"root","label":"Root","children":[
            {"id":"group","label":"Group","children":[
                {"id":"first","label":"First"},{"id":"last","label":"Last"}
            ]}
        ]}"#,
    )
    .unwrap();
    let mut library = AssetLibrary::new(&root, "last");
    let render = |tree: &mut serein_native::ui::TreeList| {
        let mut out = ctx.run_ui(egui::RawInput::default(), |ui| {
            tree.show(ui, a, "folders", &root, "last");
        });
        out.textures_delta.clear();
        let mut guides = Vec::new();
        let mut labels = Vec::new();
        for shape in out.shapes {
            match shape.shape {
                egui::Shape::LineSegment { points: [p, q], .. }
                    if p.x == q.x && q.y - p.y > 10. =>
                {
                    guides.push((p, q))
                }
                egui::Shape::Text(text) => labels.push(text.pos),
                _ => {}
            }
        }
        (guides, labels)
    };
    let (none, labels) = render(&mut library.tree);
    assert!(none.is_empty());
    assert_eq!(labels.len(), 4);
    assert_eq!(labels[2].x - labels[1].x, 16.);
    library.tree.variant = TreeListVariant::LineGuides;
    let (lines, after) = render(&mut library.tree);
    assert_eq!(labels, after);
    let crosses = |index: usize| {
        lines
            .iter()
            .filter(|(p, q)| p.y <= labels[index].y && labels[index].y < q.y)
            .map(|(p, _)| p.x)
            .collect::<Vec<_>>()
    };
    assert!(crosses(0).is_empty());
    assert_eq!(crosses(1).len(), 1);
    assert_eq!(crosses(2).len(), 1);
    assert_eq!(crosses(2), crosses(3));
    assert_eq!(crosses(2)[0] - crosses(1)[0], 16.);
    library.tree.variant = TreeListVariant::NoGuides;
    assert_eq!(render(&mut library.tree), (none, labels));
}
