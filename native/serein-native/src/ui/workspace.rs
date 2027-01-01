//! Frame geometry and navigation reusable by apps with their own icon and page enum.
use super::{
    Appearance, Icon, SidebarLayout, SidebarStyle, SidebarTone, color, focus_ring, motion, sidebar,
    symbols,
};
use eframe::egui::{
    self, Align, Align2, FontId, Frame, Layout, Margin, Rect, Response, Sense, Ui, WidgetInfo,
    accesskit, vec2,
};

pub struct Workspace {
    pub content: Ui,
    pub sidebar: Option<Ui>,
    pub condensed: bool,
    pub narrow: bool,
}
const RAIL: f32 = 196.;
impl Workspace {
    /// Measure text before fading so even a long brand name disappears whole.
    /// A static, narrow sidebar outside this workspace retains its own width.
    pub fn sidebar_label(ui: &Ui, row: Rect, text: &str, font: FontId, ink: egui::Color32) {
        let left = row.left_center() + vec2(43., 0.);
        let space = row.right() - left.x;
        let moving = ui.stack().tags().contains("serein-rail-transition");
        let limit = if moving { RAIL - 18. - 43. } else { space };
        let mut job =
            egui::text::LayoutJob::simple_singleline(text.into(), font, egui::Color32::PLACEHOLDER);
        job.wrap = egui::text::TextWrapping::truncate_at_width(limit.max(0.));
        let painter = ui.painter().with_clip_rect(ui.clip_rect().intersect(row));
        let label = painter.layout_job(job);
        let alpha = if moving {
            let width = label.size().x;
            if space <= width {
                return;
            }
            ((space - width) / (limit - width).clamp(1., 60.)).min(1.)
        } else {
            1.
        };
        let pos = Align2::LEFT_CENTER.anchor_size(left, label.size()).min;
        painter.galley(pos, label, ink.gamma_multiply(alpha));
    }

    /// None selects the compact window without navigation. Narrow windows do not
    /// overwrite the user's sidebar preference.
    pub fn new(ui: &mut Ui, a: Appearance, collapsed: Option<bool>) -> Self {
        Self::with_sidebar(ui, a, collapsed, SidebarStyle::default())
    }
    pub fn with_sidebar(
        ui: &mut Ui,
        a: Appearance,
        collapsed: Option<bool>,
        style: SidebarStyle,
    ) -> Self {
        let bounds = ui.available_rect_before_wrap();
        ui.painter().rect_filled(bounds, 0, color(a.base));
        #[cfg(windows)]
        let caption = super::window::chrome::current(ui);
        #[cfg(windows)]
        let integrated = caption.is_some();
        #[cfg(not(windows))]
        let integrated = false;
        let inset = style.layout == SidebarLayout::Inset;
        let band = if integrated && inset { 34. } else { 0. };
        let narrow = bounds.width() < 965.;
        let mut condensed = narrow || collapsed == Some(true);
        let gap = if narrow { 18. } else { 32. };
        let mut main = bounds.shrink2(vec2(gap, 22.));
        if integrated {
            main.min.y = bounds.top() + if inset { band + 23. } else { 42. };
        }
        let sidebar = collapsed.map(|_| {
            // Resizing across the breakpoint must reserve the required content
            // width immediately. Only manual toggles interpolate the layout.
            let open = motion::slide(
                ui,
                a,
                ui.scope_id().with(("rail-width", narrow)),
                f32::from(!condensed),
            );
            let width = egui::lerp(62.0..=RAIL, open);
            condensed = open == 0.;
            let floating = style.layout == SidebarLayout::Floating;
            let side = if floating {
                Rect::from_min_size(
                    bounds.min + vec2(12., 12.),
                    vec2(width, bounds.height() - 24.),
                )
            } else {
                Rect::from_min_size(bounds.min, vec2(width + 12., bounds.height()))
            };
            main.min.x = side.right() + gap;
            let p = ui.painter();
            if style.layout == SidebarLayout::Inset {
                // Paint one continuous ramp, with the horizontal radius anchored to the rail.
                style.tone.paint(p, bounds, side.width(), 0., color(a.rail));
                sidebar::inset_panel(
                    p,
                    Rect::from_min_max(side.right_top() + vec2(0., band), bounds.max),
                    color(a.base),
                );
            } else {
                style.tone.paint(
                    p,
                    side,
                    side.width(),
                    if floating {
                        a.sidebar_radius as f32
                    } else {
                        0.
                    },
                    color(a.rail),
                );
            }
            let mut info = egui::UiStackInfo::default()
                .with_tag_value("serein-sidebar", (style, side.right()));
            if open > 0. && open < 1. {
                info = info.with_tag("serein-rail-transition");
            }
            let mut inside = side.shrink2(vec2(if floating { 9. } else { 14. }, 12.));
            if integrated {
                inside.min.y = bounds.top() + if inset { 32. } else { 24. };
            }
            ui.new_child(
                egui::UiBuilder::new()
                    .ui_stack_info(info)
                    .id_salt("sidebar")
                    .max_rect(inside)
                    .layout(Layout::top_down(Align::Min)),
            )
        });
        #[cfg(windows)]
        if let Some(caption) = caption {
            caption.draw(ui, bounds, style.caption(a));
        }
        let width = main.width().min(1120.);
        main = Rect::from_center_size(main.center(), vec2(width, main.height()));
        let content = ui.new_child(
            egui::UiBuilder::new()
                .id_salt("content")
                .max_rect(main)
                .layout(Layout::top_down(Align::Min)),
        );
        ui.advance_cursor_after_rect(bounds);
        Self {
            content,
            sidebar,
            condensed,
            narrow,
        }
    }
}

// Reserve one slot before the first row. The travelling marker must pass
// behind every icon and label, even when moving toward the top of the list.
fn marker_slot(ui: &Ui) -> egui::layers::ShapeIdx {
    let id = ui.scope_id().with((ui.layer_id(), "nav-underlay"));
    let pass = ui.ctx().cumulative_pass_nr();
    if let Some((_, slot)) = ui
        .data(|data| data.get_temp::<(u64, egui::layers::ShapeIdx)>(id))
        .filter(|(painted, _)| *painted == pass)
    {
        return slot;
    }
    let slot = ui.painter().add(egui::Shape::Noop);
    ui.data_mut(|data| data.insert_temp(id, (pass, slot)));
    slot
}

/// Put each independent list of navigation items in its own UI scope.
pub fn navigation_item(
    ui: &mut Ui,
    a: Appearance,
    icon: Icon,
    name: &str,
    current: bool,
    condensed: bool,
) -> Response {
    let (style, right) = ui
        .stack()
        .iter()
        .find_map(|s| {
            s.tags()
                .get_downcast::<(SidebarStyle, f32)>("serein-sidebar")
        })
        .copied()
        .unwrap_or_default();
    let edge = (style.layout == SidebarLayout::Groove).then_some(right);
    let a = style.navigation(a);
    let height = (a.row as f32 - 6.).clamp(40., 50.);
    let (rect, r) = ui.allocate_exact_size(vec2(ui.available_width(), height), Sense::click());
    let r = r.on_hover_cursor(egui::CursorIcon::PointingHand);
    r.widget_info(|| WidgetInfo::selected(accesskit::Role::Button, ui.is_enabled(), current, name));
    let state = motion::feedback(ui, a, r.id, &r);
    let active = motion::towards(ui, a, r.id.with("active"), f32::from(current), 1.);
    let p = ui.painter();
    let radius = a.control_radius as u8;
    let face = rect.shrink(state.down);
    if motion::lively(a) {
        let slot = marker_slot(ui);
        if current {
            let top = ui.max_rect().top();
            let y = motion::slide(
                ui,
                a,
                ui.scope_id().with("nav-marker"),
                rect.center().y - top,
            );
            let marker = face.translate(vec2(0., top + y - rect.center().y));
            p.set(slot, sidebar::marker(marker, radius, color(a.wash), edge));
        }
    } else {
        if active > 0. {
            p.add(sidebar::marker(
                face,
                radius,
                color(a.wash).gamma_multiply(active),
                edge,
            ));
        }
    }
    if !current && state.hot > 0. {
        p.rect_filled(face, radius, color(a.hovered).gamma_multiply(state.hot));
    }
    if r.clicked() && !current {
        ui.ctx().request_repaint();
    }
    let ink = color(a.nav_ink).lerp_to_gamma(color(a.accent), active);
    let at = if condensed {
        rect.center()
    } else {
        rect.left_center() + vec2(22., 0.)
    };
    symbols::action(p, at, icon, ink);
    if !condensed {
        let family = if current {
            egui::TextStyle::Heading.resolve(ui.style()).family
        } else {
            egui::FontFamily::Proportional
        };
        Workspace::sidebar_label(ui, rect, name, FontId::new(a.body as f32, family), ink);
    }
    let mut focus = a;
    if style.tone != SidebarTone::Theme {
        focus.accent = 0xffffffff;
    }
    focus_ring(ui, focus, &r);
    if condensed {
        tooltip(&r, |ui| {
            ui.label(name);
        });
    }
    r
}

/// Pointer users get the normal hover delay. Tab users see the same hint
/// on focus and can dismiss it without activating the control.
pub fn tooltip(response: &Response, contents: impl FnOnce(&mut Ui)) {
    if !response.enabled() {
        return;
    }
    let keyboard = super::focus_visible(response)
        && !response.hovered()
        && !response.clicked()
        && (response.gained_focus() || response.is_tooltip_open())
        && !response.ctx.input(|input| {
            input.key_pressed(egui::Key::Escape)
                || input.pointer.any_pressed()
                || input.pointer.delta() != egui::Vec2::ZERO
        });
    let tip = if keyboard {
        egui::Tooltip::for_widget(response)
    } else {
        egui::Tooltip::for_enabled(response)
    };
    tip.show(contents);
}

pub fn shortcut(ui: &mut Ui, a: Appearance, key: &str) -> Response {
    Frame::new()
        .inner_margin(Margin::symmetric(7, 3))
        .stroke(egui::Stroke::new(1., color(a.stroke)))
        .corner_radius(6)
        .fill(color(a.elevated))
        .show(ui, |ui| {
            ui.label(
                egui::RichText::new(key)
                    .monospace()
                    .size(a.caption as f32)
                    .color(color(a.muted)),
            )
        })
        .response
}
