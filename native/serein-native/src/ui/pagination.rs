//! Local pagination for collections with a known total. Pages are one-based.
use super::{Appearance, color, focus_ring, motion};
use eframe::egui::{self, Align2, FontId, Sense, Ui, WidgetInfo, accesskit::Role, vec2};
use std::ops::Range;

#[derive(Debug, Clone)]
pub struct Pagination {
    page: usize,
    size: usize,
}
impl Pagination {
    pub fn new(page_size: usize) -> Self {
        Self {
            page: 1,
            size: page_size.max(1),
        }
    }
    pub fn size(&self) -> usize {
        self.size
    }
    pub fn page(&self) -> usize {
        self.page
    }
    pub fn reset(&mut self) {
        self.page = 1;
    }
    pub fn go_to(&mut self, page: usize, total: usize) {
        self.page = page.clamp(1, total.div_ceil(self.size).max(1));
    }
    /// Clamp a stale page after a deletion and return a safe slice, including for empty lists.
    pub fn range(&mut self, total: usize) -> Range<usize> {
        self.go_to(self.page, total);
        let start = (self.page - 1) * self.size;
        start..start.saturating_add(self.size).min(total)
    }

    /// Returns true once per page change. Use separate UI scopes for independent pagers.
    pub fn show(&mut self, ui: &mut Ui, a: Appearance, total: usize) -> bool {
        let before = self.page;
        self.go_to(self.page, total);
        let pages = total.div_ceil(self.size);
        if pages > 1 {
            let row = (a.button as f32).clamp(30., 38.);
            let slots = ((ui.available_width() / (row + 3.)) as usize)
                .saturating_sub(2)
                .clamp(1, 7)
                .min(pages);
            let start = self
                .page
                .saturating_sub(slots / 2)
                .max(1)
                .min(pages - slots + 1);
            let selected = self.page;
            let width = (slots + 2) as f32 * (row + 3.) - 3.;
            ui.allocate_ui_with_layout(
                vec2(width, row),
                egui::Layout::left_to_right(egui::Align::Center),
                |ui| {
                    ui.spacing_mut().item_spacing.x = 3.;
                    for index in 0..slots + 2 {
                        let previous = index == 0;
                        let next = index == slots + 1;
                        let target = if previous {
                            selected.saturating_sub(1)
                        } else if next {
                            selected.saturating_add(1)
                        } else {
                            start + (index - 1)
                        };
                        let label = if previous {
                            "上一页".to_string()
                        } else if next {
                            "下一页".to_string()
                        } else {
                            format!("第 {target} 页")
                        };
                        let enabled = if previous {
                            selected > 1
                        } else if next {
                            selected < pages
                        } else {
                            true
                        };
                        let active = !previous && !next && target == selected;
                        let (rect, r) = ui
                            .add_enabled_ui(enabled, |ui| {
                                ui.allocate_exact_size(vec2(row, row), Sense::click())
                            })
                            .inner;
                        r.widget_info(|| {
                            WidgetInfo::labeled(Role::Button, enabled && ui.is_enabled(), &label)
                        });
                        if active {
                            ui.ctx().accesskit_node_builder(r.id, |n| {
                                n.set_aria_current(egui::accesskit::AriaCurrent::Page)
                            });
                        }
                        let state = motion::feedback(ui, a, r.id, &r);
                        let p = ui.painter();
                        let bg = if active {
                            color(a.wash)
                        } else {
                            color(a.hovered).gamma_multiply(state.hot)
                        };
                        p.rect_filled(rect.shrink(state.down), a.control_radius as u8, bg);
                        let ink = if !enabled {
                            color(a.muted).gamma_multiply(0.45)
                        } else if active {
                            color(a.accent)
                        } else {
                            color(a.nav_ink)
                        };
                        if previous || next {
                            let x = if previous { -2. } else { 2. };
                            let points = [vec2(-x, -4.), vec2(x, 0.), vec2(-x, 4.)]
                                .map(|d| rect.center() + d);
                            p.add(egui::Shape::line(points.to_vec(), (1.5, ink)));
                        } else {
                            p.text(
                                rect.center(),
                                Align2::CENTER_CENTER,
                                target.to_string(),
                                FontId::proportional(a.body as f32),
                                ink,
                            );
                        }
                        focus_ring(ui, a, &r);
                        if enabled {
                            let r = r.on_hover_cursor(egui::CursorIcon::PointingHand);
                            if r.clicked() {
                                self.go_to(target, total);
                            }
                        }
                    }
                },
            );
        }
        self.page != before
    }
}
