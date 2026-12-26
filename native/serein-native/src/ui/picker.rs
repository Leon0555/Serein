//! Single-choice popups. The selected value lives with the caller; filtering is temporary.
use super::{Appearance, Field, Icon, card, color, focus_ring, symbols};
use eframe::egui::{
    self, Align2, FontId, Key, Margin, Modifiers, Popup, Response, Sense, Stroke, StrokeKind, Ui,
    WidgetInfo, accesskit::Role, vec2,
};

#[derive(Default, Clone)]
struct Search {
    text: String,
    cursor: usize,
    ready: bool,
}

/// Use stable values, not filtered row numbers, to identify choices.
pub struct Selector<'a, T> {
    pub id: egui::Id,
    pub label: &'a str,
    pub placeholder: &'a str,
    pub options: &'a [(T, &'a str)],
    pub searchable: bool,
}

impl<T: Copy + PartialEq> Selector<'_, T> {
    pub fn show(&self, ui: &mut Ui, a: Appearance, selected: &mut Option<T>) -> Response {
        ui.label(egui::RichText::new(self.label).size(a.body as f32));
        self.inline(ui, a, selected)
    }
    /// Reuse the same picker without a separate caption in toolbars and filters.
    pub fn inline(&self, ui: &mut Ui, a: Appearance, selected: &mut Option<T>) -> Response {
        let ctx = ui.ctx().clone();
        let label = self.label;
        let (_, rect) = ui.allocate_space(vec2(
            ui.available_width(),
            (a.button as f32).max(a.body as f32 + 22.),
        ));
        let mut r = ui
            .interact(rect, self.id, Sense::click())
            .on_hover_cursor(egui::CursorIcon::PointingHand);
        let popup = self.id.with("options");
        let open = Popup::is_id_open(&ctx, popup);
        let index = self.options.iter().position(|(v, _)| Some(*v) == *selected);
        let current = index.map(|i| self.options[i].1);
        r.widget_info(|| WidgetInfo::labeled(Role::ComboBox, ui.is_enabled(), label));
        ctx.accesskit_node_builder(r.id, |n| {
            n.set_expanded(open);
            n.set_value(current.unwrap_or_default());
        });
        let edge = if open || r.hovered() {
            a.accent
        } else {
            a.field
        };
        ui.painter().rect(
            rect,
            a.control_radius as u8,
            color(a.base),
            Stroke::new(1., color(edge)),
            StrokeKind::Inside,
        );
        let txt = rect.shrink2(vec2(10., 0.));
        ui.painter()
            .with_clip_rect(
                ui.clip_rect()
                    .intersect(egui::Rect::from_min_max(txt.min, txt.max - vec2(18., 0.))),
            )
            .text(
                txt.left_center(),
                Align2::LEFT_CENTER,
                current.unwrap_or(self.placeholder),
                FontId::proportional(a.body as f32),
                color(if current.is_some() { a.ink } else { a.muted }),
            );
        let center = rect.right_center() - vec2(17., 0.);
        ui.painter().add(egui::Shape::line(
            vec![
                center - vec2(4., 2.),
                center + vec2(0., 2.),
                center + vec2(4., -2.),
            ],
            (1.5, color(a.muted)),
        ));
        if !open {
            focus_ring(ui, a, &r);
        }
        let by_arrow = !open
            && r.has_focus()
            && ui.input_mut(|i| i.consume_key(Modifiers::NONE, Key::ArrowDown));
        if !ui.is_enabled() {
            return r;
        }
        let enter = open && ui.input_mut(|i| i.consume_key(Modifiers::NONE, Key::Enter));
        if (r.clicked() && !enter) || by_arrow {
            if open {
                Popup::close_id(&ctx, popup);
                r.request_focus();
                return r;
            }
            ctx.data_mut(|d| {
                d.insert_temp(
                    popup,
                    Search {
                        cursor: index.unwrap_or(0),
                        ..Default::default()
                    },
                )
            });
            Field::reset(&ctx, popup.with("search"));
            Popup::open_id(&ctx, popup);
        }
        if !Popup::is_id_open(&ctx, popup) {
            return r;
        }
        let mut search = ctx
            .data(|d| d.get_temp::<Search>(popup))
            .unwrap_or_default();
        let search_id = popup.with("search");
        let esc = ui.input(|i| i.key_pressed(Key::Escape));
        let tab = ui.input(|i| i.key_pressed(Key::Tab));
        let mut committed = None;
        let width = rect.width().max(48.);
        let height = (rect.top() - ctx.content_rect().top())
            .max(ctx.content_rect().bottom() - rect.bottom());
        let frame = card(a).inner_margin(Margin::same(6));
        Popup::from_response(&r)
            .id(popup)
            .open_memory(None)
            .frame(frame)
            .gap(4.)
            .close_behavior(egui::PopupCloseBehavior::CloseOnClickOutside)
            .width(width)
            .show(|ui| {
                ui.set_width(width - frame.total_margin().sum().x);
                ui.spacing_mut().item_spacing = vec2(4., 3.);
                let mut limit = height - 26.;
                let delta = if !search.ready { 0 } else { navigation(ui) };
                if self.searchable {
                    let title = format!("搜索{label}");
                    let q = Field {
                        id: search_id,
                        label: &title,
                        hint: &title,
                        error: None,
                    }
                    .input(ui, a, &mut search.text, 1, "");
                    if q.changed() {
                        search.cursor = 0;
                    }
                    if !search.ready && ui.is_enabled() {
                        q.request_focus();
                    }
                    limit -= q.rect.height() + 6.;
                } else if !search.ready && ui.is_enabled() {
                    r.request_focus();
                }
                if ui.is_enabled() {
                    search.ready = true;
                }
                let query = search.text.trim().to_lowercase();
                let hits: Vec<_> = self
                    .options
                    .iter()
                    .filter(|(_, name)| query.is_empty() || name.to_lowercase().contains(&query))
                    .collect();
                if hits.is_empty() {
                    ui.add_space(5.);
                    let message = format!("没有匹配的{label}");
                    let status = ui.colored_label(color(a.muted), &message);
                    ctx.accesskit_node_builder(status.id, |node| {
                        node.set_role(Role::Status);
                        node.set_label(message.as_str());
                        node.set_live(egui::accesskit::Live::Polite);
                    });
                    ui.add_space(5.);
                } else {
                    search.cursor =
                        (search.cursor as isize + delta).rem_euclid(hits.len() as isize) as usize;
                    let pitch = a.button as f32 + ui.spacing().item_spacing.y;
                    let rows = ((limit + ui.spacing().item_spacing.y) / pitch)
                        .floor()
                        .clamp(1., 5.);
                    egui::ScrollArea::vertical()
                        .id_salt(popup)
                        .max_height(rows * pitch - ui.spacing().item_spacing.y)
                        .show(ui, |ui| {
                            for (i, (v, name)) in hits.iter().copied().enumerate() {
                                let active = search.cursor == i;
                                let chosen = Some(*v) == *selected;
                                let (row, item) = ui.allocate_exact_size(
                                    vec2(ui.available_width(), a.button as f32),
                                    Sense::click(),
                                );
                                item.widget_info(|| {
                                    WidgetInfo::selected(
                                        Role::ListBoxOption,
                                        ui.is_enabled(),
                                        chosen,
                                        *name,
                                    )
                                });
                                ctx.accesskit_node_builder(item.id, |n| n.set_selected(chosen));
                                if active || item.hovered() {
                                    ui.painter().rect_filled(
                                        row,
                                        a.control_radius.min(8) as u8,
                                        color(if item.hovered() { a.hovered } else { a.wash }),
                                    );
                                }
                                let ink = color(if chosen { a.accent } else { a.ink });
                                let mut text_rect = row.shrink2(vec2(9., 0.));
                                text_rect.max.x -= 20.;
                                ui.painter()
                                    .with_clip_rect(ui.clip_rect().intersect(text_rect))
                                    .text(
                                        text_rect.left_center(),
                                        Align2::LEFT_CENTER,
                                        *name,
                                        FontId::proportional(a.body as f32),
                                        ink,
                                    );
                                if chosen {
                                    symbols::action(
                                        ui.painter(),
                                        row.right_center() - vec2(16., 0.),
                                        Icon::Check,
                                        ink,
                                    );
                                }
                                if active && delta != 0 {
                                    item.scroll_to_me(None);
                                }
                                if item.clicked() || (active && enter) {
                                    committed = Some(*v);
                                }
                            }
                        });
                }
            });
        ctx.data_mut(|d| d.insert_temp(popup, search));
        if let Some(v) = committed
            && *selected != Some(v)
        {
            *selected = Some(v);
            r.mark_changed();
        }
        if committed.is_some() || esc || tab {
            Popup::close_id(&ctx, popup);
            if !tab {
                r.request_focus();
            }
            ctx.request_repaint();
        }
        r
    }
}

pub(super) fn navigation(ui: &mut Ui) -> isize {
    ui.input_mut(|i| {
        if i.consume_key(Modifiers::NONE, Key::ArrowUp) {
            -1
        } else if i.consume_key(Modifiers::NONE, Key::ArrowDown) {
            1
        } else {
            0
        }
    })
}
