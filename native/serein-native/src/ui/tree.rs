//! Directory navigation. Opening a branch and selecting a directory are independent.
use super::{Appearance, Icon, color, focus_ring, motion, symbols, tooltip};
use eframe::egui::{self, FontId, Key, Modifiers, Sense, Ui, WidgetInfo, accesskit::Role, vec2};
use std::collections::BTreeSet;

#[derive(Clone, Debug, serde::Deserialize)]
pub struct TreeNode {
    /// Unique across this tree, including siblings with the same label.
    pub id: String,
    pub label: String,
    #[serde(default)]
    pub children: Vec<TreeNode>,
}

impl TreeNode {
    pub fn path(&self, target: &str) -> Option<Vec<&Self>> {
        fn visit<'a>(n: &'a TreeNode, target: &str, path: &mut Vec<&'a TreeNode>) -> bool {
            path.push(n);
            if n.id == target || n.children.iter().any(|c| visit(c, target, path)) {
                return true;
            }
            path.pop();
            false
        }
        let mut path = Vec::new();
        visit(self, target, &mut path).then_some(path)
    }
}

/// Visual treatment of the tree hierarchy. Both variants use the same hit areas.
#[derive(Clone, Copy, Debug, Default, Eq, PartialEq)]
pub enum TreeListVariant {
    #[default]
    NoGuides,
    LineGuides,
}

/// Keeps disclosure state across frames. Data and the current directory belong to the caller.
#[derive(Default)]
pub struct TreeList {
    pub variant: TreeListVariant,
    expanded: BTreeSet<String>,
}
impl TreeList {
    pub fn reveal(&mut self, root: &TreeNode, target: &str) {
        if let Some(mut path) = root.path(target) {
            path.pop();
            self.expanded.extend(path.into_iter().map(|n| n.id.clone()));
        }
    }
    fn visible<'a>(&self, node: &'a TreeNode, depth: usize, out: &mut Vec<(&'a TreeNode, usize)>) {
        out.push((node, depth));
        if self.expanded.contains(&node.id) {
            for child in &node.children {
                self.visible(child, depth + 1, out);
            }
        }
    }

    pub fn show<'a>(
        &mut self,
        ui: &mut Ui,
        a: Appearance,
        salt: impl egui::AsIdSalt,
        root: &'a TreeNode,
        selected: &str,
    ) -> Option<&'a TreeNode> {
        let tree = ui.scope_id().with(salt);
        let mut rows = Vec::new();
        self.visible(root, 0, &mut rows);
        let mut choice = None;
        let mut focus = None;
        ui.scope(|ui| {
            ui.spacing_mut().item_spacing.y = 2.;
            let mut path = Vec::new();
            for (i, &(node, depth)) in rows.iter().enumerate() {
                let id = tree.with(&node.id);
                let open = self.expanded.contains(&node.id);
                let branch = !node.children.is_empty();
                let active = node.id == selected;
                let (_, rect) =
                    ui.allocate_space(vec2(ui.available_width(), (a.button as f32).max(32.) + 2.));
                let r = ui
                    .interact(rect, id, Sense::click())
                    .on_hover_cursor(egui::CursorIcon::PointingHand);
                r.widget_info(|| {
                    WidgetInfo::selected(Role::TreeItem, ui.is_enabled(), active, &node.label)
                });
                ui.ctx().accesskit_node_builder(id, |n| {
                    n.set_selected(active);
                    if branch {
                        n.set_expanded(open);
                    }
                });
                let column = |level: usize| {
                    rect.left() + (12. + level as f32 * 16.).min((rect.width() - 80.).max(10.))
                };
                let start = egui::pos2(column(depth), rect.center().y);
                let toggle = r.clicked()
                    && branch
                    && r.interact_pointer_pos()
                        .is_some_and(|p| (p.x - start.x).abs() <= 11.);
                if r.clicked() {
                    r.request_focus();
                    if !toggle && !active {
                        choice = Some(node);
                    }
                }
                if r.gained_focus() {
                    r.scroll_to_me(None);
                }
                let mut expand = toggle.then_some(!open);
                if r.clicked() || r.has_focus() {
                    ui.memory_mut(|m| {
                        m.set_focus_lock_filter(
                            id,
                            egui::EventFilter {
                                horizontal_arrows: true,
                                vertical_arrows: true,
                                ..Default::default()
                            },
                        )
                    });
                    let arrow = ui.input_mut(|input| {
                        [
                            Key::ArrowUp,
                            Key::ArrowDown,
                            Key::ArrowRight,
                            Key::ArrowLeft,
                        ]
                        .into_iter()
                        .find(|k| input.consume_key(Modifiers::NONE, *k))
                    });
                    // A direction key can arrive before egui installs its focus filter.
                    // Cancel its parallel spatial move even when we only expand a branch.
                    if arrow.is_some() {
                        ui.memory_mut(|m| m.move_focus(egui::FocusDirection::None));
                    }
                    match arrow {
                        Some(Key::ArrowRight) if branch && !open => expand = Some(true),
                        Some(Key::ArrowRight) if branch => focus = Some(i + 1),
                        Some(Key::ArrowLeft) if branch && open => expand = Some(false),
                        Some(Key::ArrowLeft) => focus = (0..i).rev().find(|&j| rows[j].1 < depth),
                        Some(Key::ArrowDown) if i + 1 < rows.len() => focus = Some(i + 1),
                        Some(Key::ArrowUp) => focus = i.checked_sub(1),
                        _ => (),
                    }
                }
                if let Some(next) = expand {
                    if next {
                        self.expanded.insert(node.id.clone());
                    } else {
                        self.expanded.remove(&node.id);
                    }
                    ui.ctx().request_repaint();
                }
                // Keep clipped ancestors in the path when the tree is scrolled.
                if self.variant == TreeListVariant::LineGuides {
                    path.truncate(depth);
                    path.push(node);
                }
                if !ui.is_rect_visible(rect) {
                    continue;
                }
                let fx = motion::feedback(ui, a, id, &r);
                let ink = color(if active { a.accent } else { a.nav_ink });
                let p = ui.painter();
                if active || fx.hot > 0. {
                    p.rect_filled(
                        rect,
                        a.control_radius as u8,
                        if active {
                            color(a.wash)
                        } else {
                            color(a.hovered).gamma_multiply(fx.hot)
                        },
                    );
                }
                // A parent's line stops at its last direct child, not the last descendant.
                for (level, pair) in path.windows(2).enumerate() {
                    let x = column(level);
                    if start.x - x < 11. {
                        break; // The indentation cap leaves no room beside the chevron.
                    }
                    let continues = pair[0]
                        .children
                        .last()
                        .is_some_and(|last| last.id != pair[1].id);
                    if continues || level + 1 == depth {
                        let gap = ui.spacing().item_spacing.y * 0.5;
                        let bottom = rect.bottom() + if continues { gap } else { 0. };
                        p.vline(x, rect.top() - gap..=bottom, (1., color(a.separator)));
                    }
                }
                if branch {
                    let points = if open {
                        [vec2(-4., -2.), vec2(0., 2.), vec2(4., -2.)]
                    } else {
                        [vec2(-2., -4.), vec2(2., 0.), vec2(-2., 4.)]
                    };
                    p.add(egui::Shape::line(
                        points.map(|d| start + d).to_vec(),
                        (1.35, ink),
                    ));
                }
                symbols::action(p, start + vec2(18., 0.), Icon::Folder, ink);
                let at = start + vec2(34., 0.);
                let mut job = egui::text::LayoutJob::simple_singleline(
                    node.label.clone(),
                    FontId::proportional(a.body as f32),
                    ink,
                );
                job.wrap =
                    egui::text::TextWrapping::truncate_at_width((rect.right() - at.x - 5.).max(1.));
                let galley = p.layout_job(job);
                if galley.elided {
                    tooltip(&r, |ui| {
                        ui.label(&node.label);
                    });
                }
                p.galley(at - vec2(0., galley.size().y * 0.5), galley, ink);
                focus_ring(ui, a, &r);
            }
        });
        if let Some(next) = focus {
            let id = tree.with(&rows[next].0.id);
            ui.memory_mut(|m| {
                m.request_focus(id);
                m.set_focus_lock_filter(
                    id,
                    egui::EventFilter {
                        horizontal_arrows: true,
                        vertical_arrows: true,
                        ..Default::default()
                    },
                );
            });
            if let Some(r) = ui.ctx().read_response(id) {
                r.scroll_to_me(None);
            }
        }
        choice
    }
}
