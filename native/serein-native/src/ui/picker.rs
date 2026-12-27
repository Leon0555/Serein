//! Single- and multi-choice popups. The selected value lives with the caller; filtering is temporary.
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

/// Immediate, searchable selection. Supply stable IDs, including for disabled options.
/// Empty selections carry no business meaning here; the application decides how to filter.
pub struct MultiSelector<'a, T> {
    pub id: egui::Id,
    pub label: &'a str,
    pub placeholder: &'a str,
    pub options: &'a [(T, &'a str)],
    pub disabled: &'a [T],
}
impl<T: Clone + PartialEq> MultiSelector<'_, T> {
    /// Open the picker from a toolbar action or a command.
    pub fn open(&self, ctx: &egui::Context) {
        let popup = self.id.with("options");
        ctx.data_mut(|d| d.insert_temp(popup, Search::default()));
        Field::reset(ctx, popup.with("search"));
        Popup::open_id(ctx, popup);
        ctx.request_repaint();
    }
    pub fn show(&self, ui: &mut Ui, a: Appearance, selected: &mut Vec<T>) -> Response {
        ui.label(egui::RichText::new(self.label).size(a.body as f32));
        self.inline(ui, a, selected)
    }
    pub fn inline(&self, ui: &mut Ui, a: Appearance, selected: &mut Vec<T>) -> Response {
        let selector = Selector {
            id: self.id,
            label: self.label,
            placeholder: self.placeholder,
            options: self.options,
            searchable: true,
        };
        let (mut r, action) = selector.pick(ui, a, selected, Some(self.disabled));
        match action {
            Some(Pick::Toggle(value)) => {
                if selected.contains(&value) {
                    selected.retain(|id| id != &value);
                } else {
                    selected.push(value);
                }
                r.mark_changed();
            }
            Some(Pick::Clear) => {
                let count = selected.len();
                selected.retain(|id| self.disabled.contains(id));
                if selected.len() != count {
                    r.mark_changed();
                }
            }
            None => {}
        }
        r
    }
}
enum Pick<T> {
    Toggle(T),
    Clear,
}

impl<T: Clone + PartialEq> Selector<'_, T> {
    pub fn show(&self, ui: &mut Ui, a: Appearance, selected: &mut Option<T>) -> Response {
        ui.label(egui::RichText::new(self.label).size(a.body as f32));
        self.inline(ui, a, selected)
    }
    /// Reuse the same picker without a separate caption in toolbars and filters.
    pub fn inline(&self, ui: &mut Ui, a: Appearance, selected: &mut Option<T>) -> Response {
        let (mut r, choice) = self.pick(ui, a, selected.as_slice(), None);
        if let Some(Pick::Toggle(value)) = choice
            && selected.as_ref() != Some(&value)
        {
            *selected = Some(value);
            r.mark_changed();
        }
        r
    }

    fn pick(
        &self,
        ui: &mut Ui,
        a: Appearance,
        selected: &[T],
        multi: Option<&[T]>,
    ) -> (Response, Option<Pick<T>>) {
        let ctx = ui.ctx().clone();
        let disabled = multi.unwrap_or_default();
        let label = self.label;
        let (_, rect) = ui.allocate_space(vec2(
            ui.available_width(),
            (a.button as f32).max(a.body as f32 + 22.),
        ));
        let r = ui
            .interact(rect, self.id, Sense::click())
            .on_hover_cursor(egui::CursorIcon::PointingHand);
        let popup = self.id.with("options");
        let open = Popup::is_id_open(&ctx, popup);
        let index = self.options.iter().position(|(v, _)| selected.contains(v));
        let names: Vec<_> = self
            .options
            .iter()
            .filter(|(v, _)| selected.contains(v))
            .map(|opt| opt.1)
            .collect();
        let summary = if selected.len() > 2 || names.len() != selected.len() {
            format!("已选 {} 项", selected.len())
        } else {
            names.join(", ")
        };
        let current = (!selected.is_empty()).then_some(summary.as_str());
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
            return (r, None);
        }
        let repeat = ui.input(|i| {
            i.events.iter().any(|e| {
                matches!(
                    e,
                    egui::Event::Key {
                        key: Key::Enter | Key::Space,
                        pressed: true,
                        repeat: true,
                        ..
                    }
                )
            })
        });
        let enter = open && ui.input_mut(|i| i.consume_key(Modifiers::NONE, Key::Enter)) && !repeat;
        if (r.clicked() && !enter && !repeat) || by_arrow {
            if open {
                Popup::close_id(&ctx, popup);
                r.request_focus();
                return (r, None);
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
            return (r, None);
        }
        let mut search = ctx
            .data(|d| d.get_temp::<Search>(popup))
            .unwrap_or_default();
        let search_id = popup.with("search");
        let esc = ui.input(|i| i.key_pressed(Key::Escape));
        let tab = ui.input(|i| i.key_pressed(Key::Tab));
        let mut committed = None;
        let width = if multi.is_some() {
            rect.width().max(184.).min(ctx.content_rect().width() - 16.)
        } else {
            rect.width().max(48.)
        };
        let height = (rect.top() - ctx.content_rect().top())
            .max(ctx.content_rect().bottom() - rect.bottom());
        let frame = card(a).inner_margin(Margin::same(6));
        let shown = Popup::from_response(&r)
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
                if multi.is_some() {
                    limit -= a.button as f32 + 8.;
                }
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
                    .enumerate()
                    .filter(|(_, (_, name))| {
                        query.is_empty() || name.to_lowercase().contains(&query)
                    })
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
                    for _ in 0..hits.len() {
                        let (_, (id, _)) = hits[search.cursor];
                        if !disabled.contains(id) {
                            break;
                        }
                        search.cursor = (search.cursor as isize + if delta < 0 { -1 } else { 1 })
                            .rem_euclid(hits.len() as isize)
                            as usize;
                    }
                    let pitch = a.button as f32 + ui.spacing().item_spacing.y;
                    let rows = ((limit + ui.spacing().item_spacing.y) / pitch)
                        .floor()
                        .clamp(1., 5.);
                    egui::ScrollArea::vertical()
                        .id_salt(popup)
                        .max_height(rows * pitch - ui.spacing().item_spacing.y)
                        .show(ui, |ui| {
                            for (i, (source_index, (v, name))) in hits.iter().copied().enumerate() {
                                let enabled = ui.is_enabled() && !disabled.contains(v);
                                let active = enabled && search.cursor == i;
                                let chosen = selected.contains(v);
                                // Keep row focus and checkbox animation attached to the same
                                // option when an earlier search hit disappears.
                                let (_, row) =
                                    ui.allocate_space(vec2(ui.available_width(), a.button as f32));
                                let item = ui.interact(
                                    row,
                                    popup.with(("option", source_index)),
                                    if enabled {
                                        Sense::click()
                                    } else {
                                        Sense::hover()
                                    },
                                );
                                let item = if enabled {
                                    item.on_hover_cursor(egui::CursorIcon::PointingHand)
                                } else {
                                    item
                                };
                                item.widget_info(|| {
                                    WidgetInfo::selected(
                                        Role::ListBoxOption,
                                        enabled,
                                        chosen,
                                        *name,
                                    )
                                });
                                ctx.accesskit_node_builder(item.id, |n| {
                                    n.set_selected(chosen);
                                    if !enabled {
                                        n.set_disabled();
                                    }
                                });
                                if active || (enabled && item.hovered()) {
                                    ui.painter().rect_filled(
                                        row,
                                        a.control_radius.min(8) as u8,
                                        color(if item.hovered() { a.hovered } else { a.wash }),
                                    );
                                }
                                let ink = color(if !enabled {
                                    a.muted
                                } else if chosen {
                                    a.accent
                                } else {
                                    a.ink
                                });
                                let mut text_rect = row.shrink2(vec2(9., 0.));
                                if multi.is_some() {
                                    super::controls::paint_check(
                                        ui,
                                        a,
                                        &item,
                                        row.left_center() + vec2(18., 0.),
                                        chosen,
                                        false,
                                    );
                                    text_rect.min.x += 26.;
                                } else {
                                    text_rect.max.x -= 20.;
                                }
                                ui.painter()
                                    .with_clip_rect(ui.clip_rect().intersect(text_rect))
                                    .text(
                                        text_rect.left_center(),
                                        Align2::LEFT_CENTER,
                                        *name,
                                        FontId::proportional(a.body as f32),
                                        ink,
                                    );
                                if chosen && multi.is_none() {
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
                                if enabled && ((item.clicked() && !repeat) || (active && enter)) {
                                    committed = Some(Pick::Toggle(v.clone()));
                                    if multi.is_some() {
                                        ctx.memory_mut(|m| m.request_focus(search_id));
                                    }
                                }
                            }
                        });
                }
                if multi.is_some() {
                    ui.separator();
                    ui.add_enabled_ui(selected.iter().any(|v| !disabled.contains(v)), |ui| {
                        let clear = super::button(
                            ui,
                            a,
                            &format!("清空{label}"),
                            super::Button::Quiet,
                            None,
                        );
                        focus_ring(ui, a, &clear);
                        if clear.clicked() {
                            committed = Some(Pick::Clear);
                        }
                    });
                }
            });
        super::motion::popup(a, r.rect.center(), shown);
        ctx.data_mut(|d| d.insert_temp(popup, search));
        if committed.is_some() && multi.is_none()
            || matches!(committed, Some(Pick::Clear))
            || esc
            || tab
        {
            Popup::close_id(&ctx, popup);
            if !tab {
                r.request_focus();
            }
            ctx.request_repaint();
        }
        (r, committed)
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
