use super::{Appearance, Button, button, color, focus_ring};
use eframe::egui::{self, Ui};
use std::collections::VecDeque;

/// A bounded activity stream. Use one instance per source.
pub struct ActivityLog {
    rows: VecDeque<(String, String, String)>,
    paused: Option<VecDeque<(String, String, String)>>,
    limit: usize,
    copied: f64,
}

impl ActivityLog {
    pub fn new(limit: usize) -> Self {
        Self {
            rows: VecDeque::new(),
            paused: None,
            limit: limit.max(1),
            copied: -1.,
        }
    }
    /// Provide a timestamp and an info, warn or error level.
    pub fn push(&mut self, time: &str, level: &str, text: &str) {
        if self.rows.len() == self.limit {
            self.rows.pop_front();
        }
        self.rows
            .push_back((time.into(), level.into(), text.into()));
    }
    pub fn show(&mut self, ui: &mut Ui, a: Appearance) {
        let now = ui.input(|i| i.time);
        let mut latest = false;
        let line =
            |(time, level, text): &(String, String, String)| format!("{time}  {level}  {text}");
        ui.horizontal_wrapped(|ui| {
            let toggle = button(
                ui,
                a,
                if self.paused.is_some() {
                    "回到最新"
                } else {
                    "暂停跟随"
                },
                Button::Quiet,
                None,
            );
            focus_ring(ui, a, &toggle);
            if toggle.clicked() {
                latest = self.paused.is_some();
                self.paused = if latest {
                    None
                } else {
                    Some(self.rows.clone())
                };
            }
            let copy = button(ui, a, "复制全部", Button::Quiet, None);
            focus_ring(ui, a, &copy);
            if copy.clicked() && !self.rows.is_empty() {
                ui.ctx().copy_text(
                    self.paused
                        .as_ref()
                        .unwrap_or(&self.rows)
                        .iter()
                        .map(line)
                        .collect::<Vec<_>>()
                        .join("\n"),
                );
                self.copied = now + 2.;
            }
            if self.copied > now {
                ui.label("已复制");
                ui.ctx()
                    .request_repaint_after(std::time::Duration::from_secs(2));
            }
        });
        let rows = self.paused.as_ref().unwrap_or(&self.rows);
        if rows.is_empty() {
            ui.label("暂无日志");
            return;
        }
        let mut area = egui::ScrollArea::vertical()
            .id_salt("activity")
            .auto_shrink([false, false])
            .max_height(225.)
            .stick_to_bottom(self.paused.is_none());
        if latest {
            area = area.vertical_scroll_offset(rows.len() as f32 * (a.row as f32 + 60.));
        }
        let view = area.show(ui, |ui| {
            for (i, row) in rows.iter().enumerate() {
                ui.push_id(i, |ui| {
                    ui.allocate_ui_with_layout(
                        egui::vec2(ui.available_width(), a.button as f32),
                        egui::Layout::left_to_right(egui::Align::Center),
                        |ui| {
                            let tone = match row.1.as_str() {
                                "error" => a.negative,
                                "warn" => a.accent,
                                _ => a.muted,
                            };
                            ui.colored_label(color(a.muted), &row.0);
                            ui.colored_label(
                                color(tone),
                                match row.1.as_str() {
                                    "error" => "错误",
                                    "warn" => "警告",
                                    _ => "信息",
                                },
                            );
                            let width = (ui.available_width() - a.button as f32 - 12.).max(20.);
                            ui.allocate_ui_with_layout(
                                egui::vec2(width, a.button as f32),
                                egui::Layout::left_to_right(egui::Align::Center),
                                |ui| {
                                    ui.set_min_width(width);
                                    ui.add(egui::Label::new(&row.2).truncate());
                                },
                            );
                            let copy = super::icon_button(
                                ui,
                                a,
                                &format!("复制 {} {}", row.0, row.2),
                                super::Icon::Copy,
                            );
                            focus_ring(ui, a, &copy);
                            if copy.clicked() {
                                ui.ctx().copy_text(line(row));
                                self.copied = now + 2.;
                            }
                        },
                    )
                });
            }
        });
        if self.paused.is_none()
            && !latest
            && view.state.clamped_offset().y + view.inner_rect.height() + 3. < view.content_size.y
        {
            self.paused = Some(self.rows.clone());
        }
    }
}

#[test]
fn bounded_snapshot() {
    let mut log = ActivityLog::new(2);
    log.push("1", "info", "start");
    log.paused = Some(log.rows.clone());
    log.push("2", "warn", "retry");
    log.push("3", "info", "ok");
    assert_eq!(log.rows.len(), 2);
    assert_eq!(log.rows[0].0, "2");
    assert_eq!(log.paused.unwrap()[0].0, "1");
}
