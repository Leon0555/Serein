//! Same-day 24-hour input. The draft stays separate from the last submitted time.
use super::{Appearance, Field, Icon, color, focus_ring, symbols};
use eframe::egui::{
    self, Id, Key, Modifiers, Response, Sense, Ui, WidgetInfo, accesskit::Role, vec2,
};

#[derive(Default, Clone, Debug)]
pub struct TimeInput {
    draft: String,
    submitted: String,
    invalid: bool,
}

impl TimeInput {
    /// Opens a time field with a valid, already committed time of day.
    pub fn from_minute(minute: usize) -> Self {
        let draft = format!("{:02}:{:02}", minute / 60 % 24, minute % 60);
        Self {
            submitted: draft.clone(),
            draft,
            invalid: false,
        }
    }
    pub fn minute(text: &str) -> Option<usize> {
        parse(text).map(|(h, m)| h as usize * 60 + m as usize)
    }

    pub fn draft(&self) -> &str {
        &self.draft
    }
    /// Empty means no limit. A rejected draft must not silently reuse an older time.
    pub fn value(&self) -> Result<Option<&str>, &'static str> {
        if self.invalid {
            Err("请输入 00:00 至 23:59 的时间")
        } else {
            Ok((!self.submitted.is_empty()).then_some(self.submitted.as_str()))
        }
    }
    pub fn clear(&mut self, ctx: &egui::Context, id: Id) {
        *self = Self::default();
        Field::reset(ctx, id);
    }
    fn submit(&mut self) {
        self.invalid = !self.draft.is_empty() && parse(&self.draft).is_none();
        if !self.invalid {
            self.submitted.clone_from(&self.draft);
        }
    }
    pub fn show(&mut self, ui: &mut Ui, a: Appearance, id: Id, label: &str) -> Response {
        ui.label(egui::RichText::new(label).size(a.body as f32));
        self.inline(ui, a, id, label)
    }
    /// The response tracks edits. Read value() for committed changes only.
    pub fn inline(&mut self, ui: &mut Ui, a: Appearance, id: Id, label: &str) -> Response {
        let before = (self.submitted.clone(), self.invalid);
        let popup = id.with("time-picker");
        let open = egui::Popup::is_id_open(ui.ctx(), popup);
        let enter = !open
            && ui.is_enabled()
            && ui.memory(|m| m.has_focus(id))
            && ui.input_mut(|i| i.consume_key(Modifiers::NONE, Key::Enter));
        let mut r = Field {
            id,
            label,
            hint: "HH:mm",
            error: self.value().err(),
        }
        .padded(ui, a, &mut self.draft, 1, "", 48);
        if enter || r.lost_focus() {
            self.submit();
        }
        if !self.draft.is_empty() || !self.submitted.is_empty() {
            let clear = field_button(ui, a, &r, 42., "清空时间", Icon::Close);
            if clear.clicked() {
                self.clear(ui.ctx(), id);
                r.request_focus();
            }
        }
        if let Some((hour, minute)) = choose(
            ui,
            a,
            &r,
            popup,
            open,
            parse(&self.draft).unwrap_or_default(),
        ) {
            self.draft = format!("{hour:02}:{minute:02}");
            self.submit();
            Field::reset(ui.ctx(), id);
        }
        if before.0 != self.submitted || before.1 != self.invalid {
            r.mark_changed();
            ui.ctx().request_repaint();
        }
        r
    }
}
#[derive(Clone, Copy)]
struct Cursor {
    hour: u8,
    minute: u8,
    minutes: bool,
    scroll: bool,
}

fn choose(
    ui: &mut Ui,
    a: Appearance,
    field: &Response,
    id: Id,
    open: bool,
    value: (u8, u8),
) -> Option<(u8, u8)> {
    let ctx = ui.ctx().clone();
    let trigger = field_button(ui, a, field, 16., "选择时间", Icon::Clock);
    if !trigger.enabled() {
        return None;
    }
    let down = (field.has_focus() || trigger.has_focus())
        && ui.input_mut(|i| i.consume_key(Modifiers::ALT, Key::ArrowDown));
    if !open && (trigger.clicked() || down) {
        ctx.data_mut(|d| {
            d.insert_temp(
                id,
                Cursor {
                    hour: value.0,
                    minute: value.1,
                    minutes: false,
                    scroll: true,
                },
            )
        });
        egui::Popup::open_id(&ctx, id);
        trigger.request_focus();
        ctx.request_repaint();
    }
    let mut cursor = ctx.data(|d| d.get_temp::<Cursor>(id))?;
    if !egui::Popup::is_id_open(&ctx, id) {
        return None;
    }
    let mut accept = false;
    let mut cancel = false;
    let tab = ui.input(|i| i.key_pressed(Key::Tab));
    if open {
        ui.input_mut(|i| {
            let mut key = |key| i.consume_key(Modifiers::NONE, key);
            accept = key(Key::Enter);
            cancel = key(Key::Escape);
            if key(Key::ArrowLeft) {
                cursor.minutes = false;
            }
            if key(Key::ArrowRight) {
                cursor.minutes = true;
            }
            let (v, n) = if cursor.minutes {
                (&mut cursor.minute, 60)
            } else {
                (&mut cursor.hour, 24)
            };
            if key(Key::ArrowDown) {
                *v = (*v + 1) % n;
                cursor.scroll = true;
            }
            if key(Key::ArrowUp) {
                *v = (*v + n - 1) % n;
                cursor.scroll = true;
            }
            if key(Key::Home) {
                *v = 0;
                cursor.scroll = true;
            }
            if key(Key::End) {
                *v = n - 1;
                cursor.scroll = true;
            }
        });
        if trigger.clicked_by(egui::PointerButton::Primary) {
            cancel = true;
        }
    }
    let room = (field.rect.top() - ctx.content_rect().top())
        .max(ctx.content_rect().bottom() - field.rect.bottom());
    let height = (room - a.button as f32 - 84.).clamp(68., 180.);
    let frame = super::card(a).inner_margin(egui::Margin::same(10));
    let shown = egui::Popup::from_response(field)
        .id(id)
        .open_memory(None)
        .gap(4.)
        .frame(frame)
        .close_behavior(egui::PopupCloseBehavior::CloseOnClickOutside)
        .width(220.)
        .show(|ui| {
            ui.set_width(196.);
            ui.spacing_mut().item_spacing = vec2(6., 6.);
            let scroll = cursor.scroll;
            if ui.is_enabled() {
                cursor.scroll = false;
            }
            ui.columns(2, |cols| {
                for (is_minutes, unit, count, selected) in [
                    (false, "时", 24, &mut cursor.hour),
                    (true, "分", 60, &mut cursor.minute),
                ] {
                    let ui = &mut cols[is_minutes as usize];
                    ui.vertical_centered(|ui| {
                        ui.colored_label(
                            color(if cursor.minutes == is_minutes {
                                a.accent
                            } else {
                                a.muted
                            }),
                            unit,
                        );
                    });
                    egui::ScrollArea::vertical()
                        .id_salt((id, unit))
                        .max_height(height)
                        .auto_shrink([false, false])
                        .show(ui, |ui| {
                            ui.spacing_mut().item_spacing.y = 2.;
                            for v in 0..count {
                                let (bounds, row) = ui.allocate_exact_size(
                                    vec2((ui.available_width() - 6.).max(10.), a.button as f32),
                                    Sense::click(),
                                );
                                let row = row.on_hover_cursor(egui::CursorIcon::PointingHand);
                                let name = format!("{v:02} {unit}");
                                let chosen = *selected == v;
                                row.widget_info(|| {
                                    WidgetInfo::selected(
                                        Role::ListBoxOption,
                                        ui.is_enabled(),
                                        chosen,
                                        name.as_str(),
                                    )
                                });
                                ctx.accesskit_node_builder(row.id, |n| n.set_selected(chosen));
                                if chosen && scroll {
                                    row.scroll_to_me(Some(egui::Align::Center));
                                }
                                if chosen || row.hovered() {
                                    ui.painter().rect_filled(
                                        bounds,
                                        a.control_radius as u8,
                                        color(if chosen { a.wash } else { a.hovered }),
                                    );
                                }
                                ui.painter().text(
                                    bounds.center(),
                                    egui::Align2::CENTER_CENTER,
                                    format!("{v:02}"),
                                    egui::FontId::proportional(a.body as f32),
                                    color(if chosen { a.accent } else { a.ink }),
                                );
                                if row.clicked() {
                                    *selected = v;
                                    cursor.minutes = is_minutes;
                                    cursor.scroll = true;
                                }
                            }
                        });
                }
            });
            ui.separator();
            ui.horizontal(|ui| {
                ui.label(
                    egui::RichText::new(format!("{:02}:{:02}", cursor.hour, cursor.minute))
                        .strong()
                        .color(color(a.ink)),
                );
                ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                    accept |= super::button(ui, a, "确定", super::Button::Primary, None).clicked();
                });
            });
        });
    super::motion::popup(a, field.rect.center(), shown);
    ctx.data_mut(|d| d.insert_temp(id, cursor));
    if accept || cancel || tab {
        egui::Popup::close_id(&ctx, id);
        if !tab {
            trigger.request_focus();
        }
        ctx.request_repaint();
    }
    (accept && !cancel).then_some((cursor.hour, cursor.minute))
}

fn parse(text: &str) -> Option<(u8, u8)> {
    let [
        a @ b'0'..=b'2',
        b @ b'0'..=b'9',
        b':',
        c @ b'0'..=b'5',
        d @ b'0'..=b'9',
    ] = text.as_bytes()
    else {
        return None;
    };
    let hour = (a - b'0') * 10 + b - b'0';
    let minute = (c - b'0') * 10 + d - b'0';
    (hour < 24).then_some((hour, minute))
}
fn field_button(
    ui: &Ui,
    a: Appearance,
    field: &Response,
    offset: f32,
    label: &str,
    icon: Icon,
) -> Response {
    let bounds =
        egui::Rect::from_center_size(field.rect.right_center() - vec2(offset, 0.), vec2(25., 25.));
    let r = ui
        .interact(bounds, field.id.with(label), Sense::click())
        .on_hover_cursor(egui::CursorIcon::PointingHand);
    r.widget_info(|| WidgetInfo::labeled(Role::Button, ui.is_enabled(), label));
    if r.hovered() {
        ui.painter().rect_filled(bounds, 6, color(a.wash));
    }
    symbols::action(
        ui.painter(),
        bounds.center(),
        icon,
        color(if r.hovered() { a.accent } else { a.muted }),
    );
    focus_ring(ui, a, &r);
    r
}
