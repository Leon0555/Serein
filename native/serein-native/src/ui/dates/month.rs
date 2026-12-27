use super::{Appearance, CalendarDate, Ui, color};
use crate::ui::{self as kit, Icon};
use eframe::egui::{
    self, Align2, FontId, Key, Margin, Modifiers, Popup, Rect, Response, Sense, WidgetInfo,
    accesskit::Role, vec2,
};

impl CalendarDate {
    // 0001-01-01 is Monday on the proleptic Gregorian calendar.
    fn first_weekday(self) -> usize {
        let y = self.year as usize - 1;
        let previous: usize = (1..self.month)
            .map(|m| Self::days(self.year, m) as usize)
            .sum();
        (y * 365 + y / 4 - y / 100 + y / 400 + previous) % 7
    }
    fn move_days(self, delta: i16) -> Self {
        let target = self.day as i16 + delta;
        let days = Self::days(self.year, self.month) as i16;
        if target < 1 {
            let before = self.step(-1);
            if before == self {
                return self;
            }
            Self {
                day: (Self::days(before.year, before.month) as i16 + target) as u8,
                ..before
            }
        } else if target > days {
            let after = self.step(1);
            if after == self {
                return self;
            }
            Self {
                day: (target - days) as u8,
                ..after
            }
        } else {
            Self {
                day: target as u8,
                ..self
            }
        }
    }
    fn step(self, delta: i32) -> Self {
        let idx = (self.year as i32 - 1) * 12 + self.month as i32 - 1 + delta;
        if !(0..9999 * 12).contains(&idx) {
            return self;
        }
        let year = (idx / 12 + 1) as u16;
        let month = (idx % 12 + 1) as u8;
        Self {
            year,
            month,
            day: self.day.min(Self::days(year, month)),
        }
    }
}

fn button(ui: &Ui, id: egui::Id, rect: Rect, label: &str) -> Response {
    let r = ui
        .interact(rect, id, Sense::click())
        .on_hover_cursor(egui::CursorIcon::PointingHand);
    r.widget_info(|| WidgetInfo::labeled(Role::Button, ui.is_enabled(), label));
    r
}

/// None means no action. Some(None) is an explicit clear.
pub(super) fn picker(
    ui: &mut Ui,
    a: Appearance,
    input: &Response,
    label: &str,
    chosen: Option<CalendarDate>,
    reference: CalendarDate,
    down: bool,
) -> Option<Option<CalendarDate>> {
    let bounds = Rect::from_center_size(input.rect.right_center() - vec2(17., 0.), vec2(28., 28.));
    let trigger = button(
        ui,
        input.id.with("calendar"),
        bounds,
        &format!("选择{label}"),
    );
    let ctx = ui.ctx().clone();
    let id = trigger.id.with("month");
    let open = Popup::is_id_open(&ctx, id);
    let hot = trigger.hovered() || open;
    if hot {
        ui.painter().rect_filled(bounds, 7, color(a.wash));
    }
    kit::symbols::action(
        ui.painter(),
        bounds.center(),
        Icon::Calendar,
        color(if hot { a.accent } else { a.muted }),
    );
    if kit::focus_visible(&trigger) {
        ui.painter()
            .rect_stroke(bounds, 6, (1.5, color(a.accent)), egui::StrokeKind::Inside);
    }
    if !trigger.enabled() {
        return None;
    }
    let down = down
        || trigger.has_focus() && ui.input_mut(|i| i.consume_key(Modifiers::ALT, Key::ArrowDown));
    if trigger.clicked() || down {
        if open {
            Popup::close_id(&ctx, id);
            trigger.request_focus();
            return None;
        }
        ctx.data_mut(|d| d.insert_temp(id, (chosen.unwrap_or(reference), true)));
        Popup::open_id(&ctx, id);
        ctx.request_repaint();
    }
    if !Popup::is_id_open(&ctx, id) {
        return None;
    }
    let (mut cursor, mut take_focus) = ctx
        .data(|d| d.get_temp::<(CalendarDate, bool)>(id))
        .unwrap_or((chosen.unwrap_or(reference), true));
    if open {
        let next = ui.input_mut(|i| {
            let mut key = |k| i.consume_key(Modifiers::NONE, k);
            if key(Key::ArrowLeft) {
                Some(cursor.move_days(-1))
            } else if key(Key::ArrowRight) {
                Some(cursor.move_days(1))
            } else if key(Key::ArrowUp) {
                Some(cursor.move_days(-7))
            } else if key(Key::ArrowDown) {
                Some(cursor.move_days(7))
            } else if key(Key::PageUp) {
                Some(cursor.step(-1))
            } else if key(Key::PageDown) {
                Some(cursor.step(1))
            } else {
                None
            }
        });
        if let Some(new) = next {
            // Suppress egui's spatial fallback even on the frame immediately after moving to a new cell.
            ui.memory_mut(|m| m.move_focus(egui::FocusDirection::None));
            cursor = new;
            take_focus = true;
        }
    }
    let mut result = None;
    let exit = ui.input(|i| i.key_pressed(Key::Escape) || i.key_pressed(Key::Tab));
    let width = 252.;
    let frame = kit::card(a).inner_margin(Margin::same(10));
    let available = (ctx.content_rect().bottom() - input.rect.bottom()).max(input.rect.top());
    // Fit the header, clear action, borders and gap before budgeting six week rows.
    let h = ((available - 106. - a.button as f32) / 6.)
        .floor()
        .clamp(25., 33.);
    let shown = Popup::from_response(input)
        .id(id)
        .open_memory(None)
        .gap(4.)
        .width(width + frame.total_margin().sum().x)
        .frame(frame)
        .close_behavior(egui::PopupCloseBehavior::CloseOnClickOutside)
        .show(|ui| {
            ui.set_width(width);
            ui.spacing_mut().item_spacing = vec2(0., 0.);
            let (heading, caption) = ui.allocate_exact_size(vec2(width, 34.), Sense::hover());
            for step in [-1, 1] {
                let name = if step < 0 { "上个月" } else { "下个月" };
                let bounds = Rect::from_center_size(
                    heading.center() + vec2(step as f32 * (width / 2. - 16.), 0.),
                    vec2(30., 30.),
                );
                let r = button(ui, id.with(step), bounds, name);
                if r.hovered() || kit::focus_visible(&r) {
                    ui.painter().rect_filled(bounds, 7, color(a.hovered));
                }
                let x = step as f32 * 2.5;
                let c = bounds.center();
                ui.painter().add(egui::Shape::line(
                    vec![c + vec2(-x, -5.), c + vec2(x, 0.), c + vec2(-x, 5.)],
                    (1.5, color(a.nav_ink)),
                ));
                if r.clicked() {
                    cursor = cursor.step(step);
                    take_focus = true;
                }
            }
            let title = format!("{} 年 {} 月", cursor.year, cursor.month);
            ui.painter().text(
                heading.center(),
                Align2::CENTER_CENTER,
                &title,
                FontId::proportional(a.body as f32),
                color(a.ink),
            );
            caption
                .widget_info(|| WidgetInfo::labeled(Role::Label, ui.is_enabled(), title.as_str()));
            let (days, _) = ui.allocate_exact_size(vec2(width, 26. + 6. * h), Sense::hover());
            for (column, name) in ["一", "二", "三", "四", "五", "六", "日"]
                .iter()
                .enumerate()
            {
                let center = days.min + vec2(18. + column as f32 * 36., 13.);
                ui.painter().text(
                    center,
                    Align2::CENTER_CENTER,
                    *name,
                    FontId::proportional(a.caption as f32),
                    color(a.muted),
                );
            }
            let offset = cursor.first_weekday();
            for day in 1..=CalendarDate::days(cursor.year, cursor.month) {
                let date = CalendarDate { day, ..cursor };
                let n = offset + day as usize - 1;
                let center = days.min
                    + vec2(
                        18. + (n % 7) as f32 * 36.,
                        26. + (n / 7) as f32 * h + h / 2.,
                    );
                let rect = Rect::from_center_size(center, vec2(34., h - 1.));
                let r = button(ui, id.with(("day", date)), rect, &date.to_string());
                if date == cursor && take_focus && ui.is_enabled() {
                    r.request_focus();
                    take_focus = false;
                }
                if r.has_focus() {
                    ui.memory_mut(|m| {
                        m.set_focus_lock_filter(
                            r.id,
                            egui::EventFilter {
                                horizontal_arrows: true,
                                vertical_arrows: true,
                                ..Default::default()
                            },
                        )
                    });
                }
                let selected = Some(date) == chosen;
                if selected || r.hovered() {
                    ui.painter().rect_filled(
                        rect,
                        7,
                        color(if selected { a.accent } else { a.hovered }),
                    );
                }
                ui.painter().text(
                    center,
                    Align2::CENTER_CENTER,
                    day.to_string(),
                    FontId::proportional(a.body as f32),
                    color(if selected { a.on_accent } else { a.ink }),
                );
                if !selected && kit::focus_visible(&r) {
                    ui.painter().rect_stroke(
                        rect,
                        7,
                        (1.5, color(a.accent)),
                        egui::StrokeKind::Inside,
                    );
                }
                ui.ctx()
                    .accesskit_node_builder(r.id, |n| n.set_selected(selected));
                if r.clicked() {
                    result = Some(Some(date));
                }
            }
            ui.add_space(4.);
            kit::rule(ui, a);
            ui.add_space(3.);
            if kit::button(ui, a, &format!("清空{label}"), kit::Button::Text, None).clicked() {
                result = Some(None);
            }
        });
    kit::motion::popup(a, input.rect.center(), shown);
    if result.is_some() || exit {
        Popup::close_id(&ctx, id);
        trigger.request_focus();
        ctx.request_repaint();
    } else {
        ctx.data_mut(|d| d.insert_temp(id, (cursor, take_focus)));
    }
    result
}
