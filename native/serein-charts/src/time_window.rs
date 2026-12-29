use super::*;
use kit::{Button, Icon, Segment, TimeInput};

pub fn clock(minute: usize) -> String {
    format!("{:02}:{:02}", minute / 60 % 24, minute % 60)
}

/// Inclusive absolute minute keys. A paused preset remains anchored when its width changes.
#[derive(Clone, Copy, PartialEq, Eq)]
pub struct TimeWindow {
    minutes: usize,
    end: Option<usize>,
    start: Option<usize>,
}
impl Default for TimeWindow {
    fn default() -> Self {
        Self {
            minutes: 15,
            end: None,
            start: None,
        }
    }
}
impl TimeWindow {
    pub fn live(self) -> bool {
        self.end.is_none()
    }
    pub fn bounds(self, now: usize) -> (usize, usize) {
        let end = self.end.unwrap_or(now);
        (
            self.start
                .unwrap_or_else(|| end.saturating_sub(self.minutes - 1)),
            end,
        )
    }
    pub fn preset(&mut self, minutes: usize) {
        if matches!(minutes, 15 | 30 | 60) {
            self.start = None;
            self.minutes = minutes
        }
    }
    pub fn pause(&mut self, now: usize) {
        self.end.get_or_insert(now);
    }
    pub fn resume(&mut self) {
        self.end = None;
        self.start = None
    }
    pub fn select(&mut self, start: &str, end: &str, now: usize) -> Result<(), &'static str> {
        let (Some(a), Some(b)) = (TimeInput::minute(start), TimeInput::minute(end)) else {
            return Err("请输入有效的 24 小时时间");
        };
        if a > b {
            return Err("结束时间不能早于开始时间");
        }
        let mut day = now - now % 1440;
        if day + b > now {
            day = day.checked_sub(1440).ok_or("结束时间不能晚于最新采样")?;
        }
        self.start = Some(day + a);
        self.end = Some(day + b);
        Ok(())
    }
}

#[derive(Default)]
pub struct TimeRangePicker {
    pub value: TimeWindow,
    fields: [TimeInput; 2],
    error: Option<&'static str>,
    origin: Option<egui::Id>,
    focus: bool,
}
impl TimeRangePicker {
    pub fn editing(&self) -> bool {
        self.origin.is_some()
    }
    /// Place the toolbar inside a horizontal layout, then call overlay outside any disabled area.
    pub fn show(&mut self, ui: &mut Ui, a: Appearance, now: usize) {
        let mut picked = if self.value.start.is_some() {
            0
        } else {
            self.value.minutes
        };
        kit::segments(
            ui,
            a,
            "time-window",
            &mut picked,
            &[
                Segment::new(15, "15 分钟"),
                Segment::new(30, "30 分钟"),
                Segment::new(60, "1 小时"),
            ],
        );
        if picked != 0 {
            self.value.preset(picked)
        }
        let custom = kit::button(
            ui,
            a,
            "自定义",
            if self.value.start.is_some() {
                Button::Accent
            } else {
                Button::Secondary
            },
            Some(Icon::Calendar),
        );
        kit::focus_ring(ui, a, &custom);
        if custom.clicked() {
            self.origin = Some(custom.id);
            self.focus = true;
            let (lo, hi) = self.value.bounds(now);
            self.fields = [TimeInput::from_minute(lo), TimeInput::from_minute(hi)];
            self.error = None;
            for key in 0usize..2 {
                kit::Field::reset(ui.ctx(), custom.id.with(key));
            }
        }
        let live = self.value.live();
        let button = if live {
            kit::button(ui, a, "暂停", Button::Secondary, None)
        } else {
            kit::button(ui, a, "恢复实时", Button::Primary, None)
        };
        kit::focus_ring(ui, a, &button);
        if button.clicked() {
            if live {
                self.value.pause(now)
            } else {
                self.value.resume()
            }
        }
    }
    pub fn overlay(&mut self, ctx: &egui::Context, a: Appearance, zone: &str, now: usize) {
        let Some(id) = self.origin else { return };
        let mut close = false;
        let modal = kit::dialog_width(
            ctx,
            a,
            id.with("time-range"),
            &format!("自定义时间 · {zone}"),
            396.,
            |ui| {
                ui.columns(2, |columns| {
                    for (i, field) in self.fields.iter_mut().enumerate() {
                        let r =
                            field.show(&mut columns[i], a, id.with(i), ["开始时间", "结束时间"][i]);
                        if i == 0 && std::mem::take(&mut self.focus) {
                            r.request_focus()
                        }
                        if r.changed() {
                            self.error = None
                        }
                    }
                });
                if let Some(error) = self.error {
                    ui.colored_label(color(a.negative), error);
                } else {
                    ui.colored_label(color(a.muted), "按分钟查看历史，包含起止时刻。");
                }
                kit::footer(ui, a, |ui| {
                    let apply = kit::button(ui, a, "应用", Button::Primary, None);
                    kit::focus_ring(ui, a, &apply);
                    if apply.clicked() {
                        self.error = self
                            .value
                            .select(self.fields[0].draft(), self.fields[1].draft(), now)
                            .err();
                        close = self.error.is_none();
                    }
                    let cancel = kit::button(ui, a, "取消", Button::Quiet, None);
                    kit::focus_ring(ui, a, &cancel);
                    if cancel.clicked() {
                        close = true
                    }
                });
            },
        );
        if close || modal.should_close() {
            self.origin = None;
            ctx.memory_mut(|m| m.request_focus(id));
            ctx.request_repaint();
        }
    }
}
