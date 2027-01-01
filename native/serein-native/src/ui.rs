//! Shared desktop presentation. All application state and actions stay with the caller.
mod assets;
mod editing;
mod selection;
pub use editing::{AssetEdits, InlineRename, reorder_list};
pub use selection::{PageSelection, SelectionAction, selection_toolbar};
mod tree;
pub use assets::{AssetAction, AssetEntry, AssetFilters, AssetLibrary};
mod commands;
pub use commands::{Command, CommandMenu};
pub use tree::{TreeList, TreeListVariant, TreeNode};
mod breadcrumbs;
pub use breadcrumbs::breadcrumbs;
mod badges;
pub use badges::{Tone, badge, status_dot};
mod controls;
mod dates;
pub use dates::{CalendarDate, DateInput, DateRange, DateRangeError, DateRangeField};
mod drawer;
pub use drawer::Drawer;
mod feedback;
mod file;
pub use file::{FileKind, FilePicker, file_input};
mod forms;
mod grid;
pub use grid::{DataGrid, GridCell, GridColumn, GridEvent, GridRow};
mod menu;
mod modal;
pub mod motion;
mod pagination;
pub use pagination::Pagination;
mod activity;
mod picker;
mod rows;
mod settings;
pub use activity::ActivityLog;
mod split;
mod symbols;
mod tabs;
mod time;
pub use time::TimeInput;
mod sidebar;
mod sidebar_options;
mod typography;
#[cfg(windows)]
mod window;
mod workspace;
pub use sidebar::{SidebarLayout, SidebarStyle, SidebarTone};
pub use sidebar_options::{layout_options, sidebar_options};

pub use controls::{
    Segment, busy_button, checkbox, choice_key, icon_button, radios, range, segments, switch,
};
pub use feedback::{Notice, NoticeEvent, Status, banner, progress, spinner, status_panel};
pub use forms::{Composition, Field, Quantity, dialog, dialog_width, footer, form_body, guard_ime};
pub use menu::{MenuItem, MenuTrigger, action_menu};
pub use modal::{CloseIntent, DiscardChoice, EditSession, confirm_discard};
pub use picker::{MultiSelector, Selector};
pub use rows::{Row, RowAction, Selection, list};
pub use settings::{segment_row, setting_row, settings_card};
pub use split::Split;
pub use tabs::tabs;
pub use workspace::{Workspace, navigation_item, shortcut, tooltip};

use crate::{Appearance, Design};
use eframe::egui::{
    self, Align, Color32, FontId, Frame, Layout, Margin, Response, RichText, Sense, Stroke, Ui,
    WidgetInfo, accesskit, vec2,
};

/// One per native window. The renderer can also run headless without calling sync.
#[derive(Default)]
pub struct Surface {
    #[cfg(windows)]
    window: window::Window,
    reduced: bool,
    motion_ms: Option<u16>,
}

impl Surface {
    pub fn install(&self, ctx: &egui::Context, preset: impl Into<Design>) {
        let a = preset.into().resolve(false, self.reduced);
        typography::install(ctx, a);
        motion::setup(ctx, a);
    }

    /// Call before painting, with the active preset. OS settings are read only.
    pub fn sync(&mut self, ui: &Ui, frame: &eframe::Frame, preset: impl Into<Design>) {
        self.sync_frame(ui, frame, preset.into(), None);
    }
    /// Opt into integrated window controls on Windows. Pair with a root
    /// Workspace::with_sidebar and keep the default resizable decorations.
    pub fn sync_with_sidebar(
        &mut self,
        ui: &Ui,
        frame: &eframe::Frame,
        preset: impl Into<Design>,
        sidebar: SidebarStyle,
    ) {
        self.sync_frame(ui, frame, preset.into(), Some(sidebar));
    }
    fn sync_frame(
        &mut self,
        ui: &Ui,
        frame: &eframe::Frame,
        prefs: Design,
        sidebar: Option<SidebarStyle>,
    ) {
        let system_dark = ui.ctx().system_theme() == Some(egui::Theme::Dark);
        #[cfg(windows)]
        {
            self.reduced = self.window.sync(
                frame,
                sidebar
                    .unwrap_or_default()
                    .caption(prefs.resolve(system_dark, false)),
                ui.input(|i| i.focused),
                ui,
                sidebar.is_some(),
            );
        }
        #[cfg(not(windows))]
        let _ = (frame, sidebar);
        let a = prefs.resolve(system_dark, self.reduced);
        if self.motion_ms != Some(a.soft_ms) {
            motion::setup(ui.ctx(), a);
            self.motion_ms = Some(a.soft_ms);
        }
    }
    pub fn appearance(&self, ui: &Ui, preset: impl Into<Design>) -> Appearance {
        preset.into().resolve(
            ui.ctx().system_theme() == Some(egui::Theme::Dark),
            // Honor a host that disables motion for a single panel.
            self.reduced || ui.style().animation_time <= 0.0,
        )
    }
    pub fn reduced_motion(&self) -> bool {
        self.reduced
    }
}

/// Use a different design in one subtree without modifying the host theme.
pub fn design_preview<R>(ui: &mut Ui, a: Appearance, body: impl FnOnce(&mut Ui) -> R) -> R {
    ui.scope(|ui| {
        ui.style_mut().visuals = if a.dark {
            egui::Visuals::dark()
        } else {
            egui::Visuals::light()
        };
        ui.style_mut().visuals.override_text_color = Some(color(a.ink));
        ui.style_mut().animation_time = a.soft_ms as f32 / 1000.;
        if a.soft_ms == 0 {
            ui.style_mut().scroll_animation = egui::style::ScrollAnimation::none();
        }
        ui.spacing_mut().interact_size.y = a.button as f32;
        body(ui)
    })
    .inner
}

pub fn page<R>(ui: &mut Ui, a: Appearance, blocked: bool, body: impl FnOnce(&mut Ui) -> R) -> R {
    ui.style_mut().visuals.override_text_color = Some(color(a.ink));
    ui.style_mut().animation_time = a.soft_ms as f32 / 1000.0;
    if a.soft_ms == 0 {
        ui.style_mut().scroll_animation = egui::style::ScrollAnimation::none();
    }
    ui.spacing_mut().item_spacing = vec2(10.0, 8.0);
    Frame::new()
        .fill(color(a.rail))
        .inner_margin(Margin::symmetric(20, 12))
        .show(ui, |ui| {
            ui.set_min_size(ui.available_size());
            if blocked {
                ui.disable();
            }
            ui.spacing_mut().interact_size.y = a.button as f32;
            body(ui)
        })
        .inner
}

pub fn header(ui: &mut Ui, a: Appearance, label: &str, actions: impl FnOnce(&mut Ui)) {
    ui.horizontal(|ui| {
        ui.spacing_mut().interact_size.y = (a.title as f32 * a.line_height).ceil();
        ui.label(
            RichText::new(label)
                .font(FontId::new(
                    a.title as f32,
                    egui::TextStyle::Heading.resolve(ui.style()).family,
                ))
                .color(color(a.ink)),
        );
        ui.with_layout(Layout::right_to_left(Align::Center), actions);
    });
    ui.add_space(4.0);
}

#[derive(Clone, Copy)]
pub enum Icon {
    Close,
    More,
    Document,
    Folder,
    Archive,
    Table,
    Calendar,
    Clock,
    Filter,
    ClearFilters,
    Search,
    Plus,
    Sliders,
    Back,
    Undo,
    Refresh,
    Pencil,
    Trash,
    Copy,
    Check,
    Monitor,
    Sun,
    Moon,
    Radius,
    Box,
    Bolt,
    Layers,
    Grid,
    Palette,
    Sidebar,
    Type,
    Paint,
    Chevron,
    ChevronDown,
}

#[derive(Clone, Copy, PartialEq)]
pub enum Button {
    Primary,
    Secondary,
    Quiet,
    Accent,
    Text,
    Danger,
}

/// A pointer can give a control keyboard focus without asking for a ring.
/// Remember the input source per window, including after the pointer leaves.
/// The raw events still contain navigation keys consumed by choice controls.
pub fn focus_visible(response: &Response) -> bool {
    use egui::Event;
    let ctx = &response.ctx;
    let changed = ctx.input(|input| {
        input.raw.events.iter().rev().find_map(|event| match event {
            Event::PointerButton { .. } => Some(false),
            Event::Key { pressed: true, .. } | Event::AccessKitActionRequest(_) => Some(true),
            _ => None,
        })
    });
    let focused = response.has_focus();
    if changed.is_none() && !focused {
        return false;
    }
    let key = ctx.viewport_id().0.with("serein.show_keyboard_focus");
    if let Some(keyboard) = changed {
        ctx.data_mut(|data| data.insert_temp(key, keyboard));
        return focused && keyboard;
    }
    ctx.data(|data| data.get_temp::<bool>(key).unwrap_or(true))
}

pub fn focus_ring(ui: &Ui, a: Appearance, response: &Response) {
    if focus_visible(response) {
        ui.painter().rect_stroke(
            response.rect.expand(2.0),
            a.control_radius as u8,
            Stroke::new(1.5, color(a.accent)),
            egui::StrokeKind::Outside,
        );
    }
}

/// Decode the 0xRRGGBBAA format emitted by the Serein design exporter.
pub fn color(value: u32) -> Color32 {
    let [r, g, b, a] = value.to_be_bytes();
    Color32::from_rgba_unmultiplied(r, g, b, a)
}

fn shadow(layer: &crate::ShadowLayer) -> egui::epaint::Shadow {
    egui::epaint::Shadow {
        offset: [layer.x_px as i8, layer.y_px as i8],
        blur: layer.blur_px as u8,
        spread: 0,
        color: color(layer.color),
    }
}

/// A base frame for hosts such as Modal that support only one shadow.
/// Use panel for an elevated card with the full shadow stack.
pub fn card(a: Appearance) -> Frame {
    let mut frame = Frame::new()
        .inner_margin(a.padding as i8)
        .fill(color(a.elevated))
        .stroke(Stroke::new(1.0, color(a.stroke)))
        .corner_radius(a.card_radius as u8);
    if let Some(layer) = a.layers.first() {
        frame = frame.shadow(shadow(layer));
    }
    frame
}

pub fn mark(p: &egui::Painter, center: egui::Pos2, a: Appearance, fraction: f32, hot: f32) {
    let accent = color(a.accent);
    if fraction < 1.0 {
        let ink = color(a.muted).lerp_to_gamma(accent, hot.max(fraction));
        // The hollow rim and solid disk overlap as the mark fills. Dissolve the rim
        // before the last frame instead of dropping two antialiased edges at once.
        let rim = ink.gamma_multiply(1.0 - fraction * fraction);
        p.circle_stroke(center, 7.7, (1.4, rim));
    }
    if fraction > 0.0 {
        p.circle_filled(center, 8.5 * fraction, accent);
    }
    let tick = ((fraction - 0.34) / 0.66).clamp(0.0, 1.0);
    if tick > 0.0 {
        let start = center + vec2(-4.0, 0.0);
        let elbow = center + vec2(-1.3, 2.8);
        let end = center + vec2(4.0, -3.1);
        let path = if tick <= 0.33 {
            vec![start, start.lerp(elbow, tick / 0.33)]
        } else {
            vec![start, elbow, elbow.lerp(end, (tick - 0.33) / 0.67)]
        };
        p.add(egui::Shape::line(path, (1.6, color(a.on_accent))));
    }
}

pub fn rule(ui: &mut Ui, a: Appearance) {
    let (rect, _) = ui.allocate_exact_size(vec2(ui.available_width(), 1.0), Sense::hover());
    ui.painter()
        .hline(rect.x_range(), rect.center().y, (1.0, color(a.separator)));
}

pub fn title(ui: &mut Ui, a: Appearance, label: &str) {
    ui.label(
        RichText::new(label)
            .font(egui::TextStyle::Heading.resolve(ui.style()))
            .color(color(a.ink)),
    );
}

pub fn button(
    ui: &mut Ui,
    a: Appearance,
    label: &str,
    kind: Button,
    icon: Option<Icon>,
) -> Response {
    draw_button(ui, a, label, kind, icon, false)
}

fn draw_button(
    ui: &mut Ui,
    a: Appearance,
    label: &str,
    kind: Button,
    icon: Option<Icon>,
    busy: bool,
) -> Response {
    let primary = matches!(kind, Button::Primary | Button::Danger);
    let accent = color(if kind == Button::Danger {
        a.negative
    } else {
        a.accent
    });
    let font = FontId::proportional(a.body as f32);
    let text = ui
        .painter()
        .layout_no_wrap(label.to_owned(), font.clone(), Color32::PLACEHOLDER);
    let lead = if icon.is_some() { 22.0 } else { 0.0 };
    let width = if kind == Button::Text {
        text.size().x + lead + 12.
    } else {
        (text.size().x + lead + 26.0).max(64.0)
    };
    let (rect, response) = ui.allocate_exact_size(vec2(width, a.button as f32), Sense::click());
    response.widget_info(|| WidgetInfo::labeled(accesskit::Role::Button, ui.is_enabled(), label));
    let state = motion::feedback(ui, a, response.id, &response);
    let ink = if primary {
        color(a.on_accent)
    } else if matches!(kind, Button::Accent | Button::Text) {
        accent
    } else {
        color(a.ink).lerp_to_gamma(accent, state.hot)
    };
    let p = ui.painter();
    let radius = a.control_radius as u8;
    let face = rect.shrink(state.down);
    if primary {
        let t = 0.09 * (state.hot + state.down);
        p.rect_filled(face, radius, accent.lerp_to_gamma(color(a.ink), t));
    } else if kind == Button::Text {
        if state.hot > 0.0 {
            p.hline(
                face.shrink(5.).x_range(),
                face.bottom() - 5.,
                (1., accent.gamma_multiply(state.hot)),
            );
        }
    } else if matches!(kind, Button::Quiet | Button::Accent) {
        let fill = color(a.hovered).lerp_to_gamma(color(a.fill), state.down);
        p.rect_filled(face, radius, fill.gamma_multiply(state.hot));
    } else {
        p.rect_filled(
            face,
            radius,
            color(a.fill).lerp_to_gamma(color(a.ink), 0.05 * (state.hot + state.down)),
        );
    }
    if busy {
        // Measure the action, not the temporary caption. Short actions keep
        // their width and fall back to the ring with an accessible status.
        let caption = p.layout_no_wrap("处理中".into(), font, Color32::PLACEHOLDER);
        let fits = caption.size().x + 34. <= rect.width();
        let offset = if fits {
            (caption.size().x + 7.) * 0.5
        } else {
            0.
        };
        let center = rect.center() - vec2(offset, 0.);
        feedback::paint_spinner(ui, a, center, 6., ink.gamma_multiply(0.28), ink);
        if fits {
            p.galley_with_override_text_color(
                center + vec2(13., -caption.size().y * 0.5),
                caption,
                ink,
            );
        }
        ui.ctx().accesskit_node_builder(response.id, |node| {
            node.set_label(format!("{label}，处理中"));
            node.set_busy();
            node.set_disabled();
        });
        return response;
    }
    let start = rect.center() - vec2((text.size().x + lead) * 0.5, 0.0);
    if let Some(icon) = icon {
        symbols::action(p, start + vec2(7.0, 0.0), icon, ink);
    }
    p.galley_with_override_text_color(start + vec2(lead, -text.size().y * 0.5), text, ink);
    response.on_hover_cursor(egui::CursorIcon::PointingHand)
}

/// A fixed-size card with top-down content, even in a horizontal split.
pub fn panel<R>(
    ui: &mut Ui,
    a: Appearance,
    size: egui::Vec2,
    body: impl FnOnce(&mut Ui) -> R,
) -> R {
    let frame = card(a);
    let inner = (size - frame.total_margin().sum()).max(egui::Vec2::ZERO);
    ui.allocate_ui_with_layout(size, Layout::top_down(Align::Min), |ui| {
        // Reserve the back layers and measure the actual frame, including
        // any extra height requested by translated content.
        let extra = (a.layers.len() > 1).then(|| ui.painter().add(egui::Shape::Noop));
        let card = frame.show(ui, |ui| {
            ui.set_width(inner.x);
            ui.set_height(inner.y);
            body(ui)
        });
        if let Some(index) = extra {
            let layers = a.layers[1..]
                .iter()
                .rev()
                .map(|layer| {
                    egui::Shape::Rect(
                        shadow(layer).as_shape(card.response.rect, a.card_radius as u8),
                    )
                })
                .collect();
            ui.painter().set(index, egui::Shape::Vec(layers));
        }
        card.inner
    })
    .inner
}
