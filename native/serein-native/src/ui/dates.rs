//! Calendar days have no time zone. Blank endpoints are unbounded, never a parse failure.
mod month;
use super::{Appearance, Field, color};
use eframe::egui::{self, Align, Id, Layout, Response, Ui, vec2};
use std::{fmt, str::FromStr};

#[derive(Debug, Copy, Clone, Eq, PartialEq, PartialOrd, Ord, Hash)]
pub struct CalendarDate {
    year: u16,
    month: u8,
    day: u8,
}
impl CalendarDate {
    pub fn new(year: u16, month: u8, day: u8) -> Option<Self> {
        let max = Self::days(year, month);
        ((1..=9999).contains(&year) && (1..=max).contains(&day)).then_some(Self {
            year,
            month,
            day,
        })
    }
    fn days(year: u16, month: u8) -> u8 {
        match month {
            1 | 3 | 5 | 7 | 8 | 10 | 12 => 31,
            4 | 6 | 9 | 11 => 30,
            2 if year % 4 == 0 && (year % 100 != 0 || year % 400 == 0) => 29,
            2 => 28,
            _ => 0,
        }
    }
    pub fn ymd(self) -> (u16, u8, u8) {
        (self.year, self.month, self.day)
    }
}
impl fmt::Display for CalendarDate {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "{:04}-{:02}-{:02}", self.year, self.month, self.day)
    }
}
impl FromStr for CalendarDate {
    type Err = &'static str;
    fn from_str(text: &str) -> Result<Self, Self::Err> {
        let s = text.trim();
        let err = "日期无效";
        if !s.is_ascii()
            || s.len() != 10
            || !s.bytes().enumerate().all(|(i, b)| {
                if i == 4 || i == 7 {
                    b == b'-'
                } else {
                    b.is_ascii_digit()
                }
            })
        {
            return Err(err);
        }
        Self::new(
            s[..4].parse().map_err(|_| err)?,
            s[5..7].parse().map_err(|_| err)?,
            s[8..].parse().map_err(|_| err)?,
        )
        .ok_or(err)
    }
}

#[derive(Default, Copy, Clone, Debug, PartialEq, Eq)]
pub struct DateRange {
    pub start: Option<CalendarDate>,
    pub end: Option<CalendarDate>,
}
impl DateRange {
    pub fn contains(self, date: CalendarDate) -> bool {
        self.start.is_none_or(|s| s <= date) && self.end.is_none_or(|e| date <= e)
    }
}

/// A draft retains the user's exact text, including incomplete dates.
#[derive(Default, Debug, Clone)]
pub struct DateInput {
    pub text: String,
}
impl DateInput {
    pub fn validated(&self) -> Result<Option<CalendarDate>, &'static str> {
        if self.text.trim().is_empty() {
            Ok(None)
        } else {
            self.text.parse().map(Some)
        }
    }
    pub fn show(&mut self, ui: &mut Ui, a: Appearance, id: Id, label: &str) -> Response {
        self.input(ui, a, id, label, self.validated().err(), None)
    }
    /// Include a mouse-accessible month chooser. An explicit anchor allows hosts
    /// to choose their own local date or the first day of their data set.
    pub fn show_calendar(
        &mut self,
        ui: &mut Ui,
        a: Appearance,
        id: Id,
        label: &str,
        anchor: CalendarDate,
    ) -> Response {
        self.input(ui, a, id, label, self.validated().err(), Some(anchor))
    }
    fn input(
        &mut self,
        ui: &mut Ui,
        a: Appearance,
        id: Id,
        label: &str,
        error: Option<&str>,
        anchor: Option<CalendarDate>,
    ) -> Response {
        let down = anchor.is_some()
            && ui.is_enabled()
            && ui.memory(|m| m.has_focus(id))
            && ui.input_mut(|i| i.consume_key(egui::Modifiers::ALT, egui::Key::ArrowDown));
        let mut r = Field {
            id,
            label,
            hint: label,
            error,
        }
        .padded(
            ui,
            a,
            &mut self.text,
            1,
            "",
            if anchor.is_some() { 23 } else { 0 },
        );
        if let Some(reference) = anchor
            && let Some(choice) = month::picker(
                ui,
                a,
                &r,
                label,
                self.validated().ok().flatten(),
                reference,
                down,
            )
        {
            self.text = choice.map(|day| day.to_string()).unwrap_or_default();
            Field::reset(ui.ctx(), id);
            r.mark_changed();
        }
        r.on_hover_text(format!("{label} · YYYY-MM-DD"))
    }
    pub fn clear(&mut self, ctx: &egui::Context, id: Id) {
        self.text.clear();
        Field::reset(ctx, id);
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum DateRangeError {
    Start,
    End,
    Reversed,
}
impl DateRangeError {
    pub fn message(self) -> &'static str {
        match self {
            Self::Start => "开始日期无效",
            Self::End => "结束日期无效",
            Self::Reversed => "开始日期不能晚于结束日期",
        }
    }
}
impl fmt::Display for DateRangeError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(self.message())
    }
}
impl std::error::Error for DateRangeError {}

#[derive(Default, Clone, Debug)]
pub struct DateRangeField {
    pub start: DateInput,
    pub end: DateInput,
}
impl DateRangeField {
    pub fn validated(&self) -> Result<DateRange, DateRangeError> {
        let start = self.start.validated().map_err(|_| DateRangeError::Start)?;
        let end = self.end.validated().map_err(|_| DateRangeError::End)?;
        if let (Some(start), Some(end)) = (start, end)
            && start > end
        {
            return Err(DateRangeError::Reversed);
        }
        Ok(DateRange { start, end })
    }
    pub fn clear(&mut self, ctx: &egui::Context, id: Id) {
        self.start.clear(ctx, id.with("start"));
        self.end.clear(ctx, id.with("end"));
    }
    /// Returns true when either draft changes. Check validated() before using the range.
    pub fn show(&mut self, ui: &mut Ui, a: Appearance, id: Id) -> bool {
        self.show_inner(ui, a, id, None)
    }
    /// When one end is empty, open its month on the other endpoint if possible.
    pub fn show_calendar(
        &mut self,
        ui: &mut Ui,
        a: Appearance,
        id: Id,
        anchor: CalendarDate,
    ) -> bool {
        self.show_inner(ui, a, id, Some(anchor))
    }
    fn show_inner(
        &mut self,
        ui: &mut Ui,
        a: Appearance,
        id: Id,
        anchor: Option<CalendarDate>,
    ) -> bool {
        let width = ((ui.available_width() - 27.) / 2.).max(1.);
        let size = vec2(width, 36.);
        let layout = Layout::top_down(Align::Min);
        let error = self.validated().err();
        ui.horizontal(|ui| {
            ui.spacing_mut().item_spacing.x = 6.;
            let start = ui
                .allocate_ui_with_layout(size, layout, |ui| {
                    self.start.input(
                        ui,
                        a,
                        id.with("start"),
                        "开始日期",
                        error
                            .filter(|e| *e != DateRangeError::End)
                            .map(DateRangeError::message),
                        anchor.map(|date| self.end.validated().ok().flatten().unwrap_or(date)),
                    )
                })
                .inner;
            ui.colored_label(color(a.muted), "至");
            let end = ui
                .allocate_ui_with_layout(size, layout, |ui| {
                    self.end.input(
                        ui,
                        a,
                        id.with("end"),
                        "结束日期",
                        error
                            .filter(|e| *e != DateRangeError::Start)
                            .map(DateRangeError::message),
                        anchor.map(|date| self.start.validated().ok().flatten().unwrap_or(date)),
                    )
                })
                .inner;
            start.changed() || end.changed()
        })
        .inner
    }
}
