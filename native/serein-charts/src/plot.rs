use super::*;
use egui::{Align, Key, Layout, RichText};
use egui_plot::{Line, LineStyle, Plot};
use kit::{Button, Icon, Segment};
impl Trend<'_> {
    pub fn show(&self, ui: &mut Ui, a: Appearance, state: &mut Cursor) {
        self.show_inner(ui, a, state, None);
    }
    pub fn show_with_summary(
        &self,
        ui: &mut Ui,
        a: Appearance,
        state: &mut Cursor,
        summary: Summary<'_>,
    ) {
        self.show_inner(ui, a, state, Some(summary));
    }
    fn show_inner(
        &self,
        ui: &mut Ui,
        a: Appearance,
        state: &mut Cursor,
        summary: Option<Summary<'_>>,
    ) {
        if self.times.is_empty()
            || self
                .series
                .iter()
                .any(|s| s.values.len() != self.times.len())
        {
            ui.label("暂无数据");
            return;
        }
        if state.key.is_some() && state.key.as_ref() != self.times.get(state.index(self.times)) {
            state.clear()
        }
        if (state.table || state.key.is_some())
            && ui.input_mut(|i| i.consume_key(egui::Modifiers::NONE, Key::Escape))
        {
            if state.table {
                state.table = false;
                state.focus_plot = true
            } else {
                state.clear()
            }
        }
        let pad = if ui.available_width() < 760. { 16 } else { 24 };
        let margin = egui::Margin {
            left: pad,
            right: pad,
            top: 18,
            bottom: 5,
        };
        kit::card(a)
            .fill(color(a.base))
            .inner_margin(margin)
            .show(ui, |ui| {
                let width = ui.available_width();
                ui.set_width(width);
                ui.spacing_mut().item_spacing.y = 0.;
                ui.allocate_ui_with_layout(
                    vec2(width, a.button as f32),
                    Layout::left_to_right(Align::Center),
                    |ui| {
                        kit::title(ui, a, self.title);
                        let range = if self.times.len() > 1 {
                            format!("{} – {}", self.times[0], self.times[self.times.len() - 1])
                        } else {
                            self.times[0].clone()
                        };
                        ui.add_space(4.);
                        ui.label(RichText::new(range).size(12.).color(color(a.muted)));
                        ui.with_layout(Layout::right_to_left(Align::Center), |ui| {
                            let (label, icon) = if state.table {
                                ("趋势图", Icon::Bolt)
                            } else {
                                ("数据表", Icon::Table)
                            };
                            let btn = kit::button(ui, a, label, Button::Secondary, Some(icon));
                            kit::focus_ring(ui, a, &btn);
                            if btn.clicked() {
                                state.table = !state.table;
                                state.reveal = state.table;
                                state.focus_plot = !state.table;
                            }
                            if !state.table {
                                ui.add_space(4.);
                                kit::segments(
                                    ui,
                                    a,
                                    "trend-presentation",
                                    &mut state.line_only,
                                    &[Segment::new(false, "面积"), Segment::new(true, "折线")],
                                );
                            }
                        });
                    },
                );
                if let Some(summary) = summary {
                    self.metrics(ui, a, state, summary);
                } else {
                    ui.add_space(10.);
                    self.legend(ui, a, state);
                    ui.add_space(8.);
                }
                let height = (ui.available_height() - 68.).clamp(196., 414.);
                if state.table {
                    ui.allocate_ui_with_layout(
                        vec2(width, height),
                        Layout::top_down(Align::Min),
                        |ui| self.table(ui, a, state, height),
                    );
                } else {
                    self.chart(ui, a, state, height);
                }
                ui.add_space(6.);
                let y = ui.cursor().top();
                ui.painter().hline(
                    ui.max_rect().x_range(),
                    y,
                    Stroke::new(1., color(a.separator)),
                );
                ui.add_space(6.);
                ui.horizontal(|ui| {
                    ui.set_min_height(34.);
                    let index = if state.pinned {
                        state.index(self.times)
                    } else {
                        self.times.len() - 1
                    };
                    let prefix = if state.pinned { "已固定" } else { "最新" };
                    ui.label(
                        RichText::new(format!("{prefix}  {}", self.times[index]))
                            .size(12.)
                            .color(color(a.nav_ink)),
                    );
                    ui.with_layout(Layout::right_to_left(Align::Center), |ui| {
                        if state.pinned && !state.table {
                            let b = kit::button(ui, a, "取消固定", Button::Accent, None);
                            kit::focus_ring(ui, a, &b);
                            if b.clicked() {
                                state.clear();
                                state.focus_plot = true;
                                ui.ctx().request_repaint()
                            }
                        } else {
                            let hint = if state.table {
                                "按 Esc 返回趋势图"
                            } else {
                                "左右键读数 · 单击或按 Enter 固定"
                            };
                            ui.label(RichText::new(hint).size(12.).color(color(a.muted)));
                        }
                    });
                });
            });
    }

    fn metrics(&self, ui: &mut Ui, a: Appearance, state: &mut Cursor, summary: Summary<'_>) {
        let width = ui.available_width();
        let compact = width < 720.;
        ui.add_space(if compact { 17. } else { 22. });
        let height = if compact { 76. } else { 84. };
        let gap = if compact {
            15.
        } else {
            (width * 0.033).clamp(20., 40.)
        };
        let origin = ui.cursor().min;
        let at = if state.pinned {
            state.index(self.times)
        } else {
            self.times.len() - 1
        };
        let bounds = |i: usize| {
            Rect::from_min_max(
                origin + vec2(i as f32 * width / 3. + if i == 0 { 0. } else { gap }, 0.),
                origin
                    + vec2(
                        (i + 1) as f32 * width / 3. - if i == 2 { 0. } else { gap },
                        height,
                    ),
            )
        };
        let row = ui.allocate_response(vec2(width, height), Sense::hover());
        for (i, series) in self.series.iter().enumerate() {
            let r = bounds(i);
            let on = state.visible(series.id);
            let other = self.series[1 - i].id;
            let enabled = state.visible(other);
            let id = row.id.with(series.id);
            let button = ui.interact(
                r,
                id,
                if enabled {
                    Sense::click()
                } else {
                    Sense::hover()
                },
            );
            let metric = Metric {
                label: summary.labels[i],
                unit: self.unit,
                time: None,
                precision: self.precision,
                value: series.values[at],
                caption: if at == 0 {
                    "首个采样"
                } else if series.values[at].is_none() {
                    "暂无采样"
                } else if series.values[at - 1].is_none() {
                    "上期缺测"
                } else if series.values[at - 1] == Some(0.) {
                    "上期为 0"
                } else {
                    summary.comparison
                },
                detail: Detail::Trend {
                    values: series.values,
                    previous: at.checked_sub(1).and_then(|j| series.values[j]),
                    better: Better::Neutral,
                    secondary: i == 1,
                    area: true,
                },
            };
            let compare = at > 0
                && series.values[at].is_some()
                && series.values[at - 1].is_some_and(|v| v != 0.);
            let description = metric.paint(ui, a, r, on, compare);
            button.widget_info(|| {
                WidgetInfo::selected(egui::Role::CheckBox, enabled, on, series.label)
            });
            ui.ctx()
                .accesskit_node_builder(button.id, |node| node.set_description(description));
            if button.clicked() && enabled {
                state.toggle(series.id, other);
                ui.ctx().request_repaint()
            }
            if enabled && button.hovered() {
                ui.ctx().set_cursor_icon(egui::CursorIcon::PointingHand);
                let w = ui
                    .painter()
                    .layout_no_wrap(
                        summary.labels[i].to_owned(),
                        FontId::proportional(13.),
                        color(a.ink),
                    )
                    .size()
                    .x;
                ui.painter().hline(
                    r.left() + 17. ..=r.left() + 17. + w,
                    r.top() + 20.,
                    Stroke::new(1., ink(a, i == 1)),
                );
            }
            kit::focus_ring(ui, a, &button);
            let sx = origin.x + width * (i + 1) as f32 / 3.;
            ui.painter().vline(
                sx,
                origin.y + 4. ..=origin.y + height - 4.,
                Stroke::new(1., color(a.separator)),
            );
        }
        let total = self.series[0].values[at]
            .zip(self.series[1].values[at])
            .map(|(l, r)| l + r);
        let caption = total.map_or_else(
            || "采样不完整".to_owned(),
            |_| {
                format!(
                    "{} / {} {}",
                    number(total, self.precision),
                    number(Some(summary.goal), self.precision),
                    self.unit
                )
            },
        );
        let metric = Metric {
            label: summary.labels[2],
            unit: "%",
            time: None,
            precision: 1,
            value: total
                .filter(|_| summary.goal > 0.)
                .map(|v| 100. * v / summary.goal),
            caption: &caption,
            detail: Detail::Percent,
        };
        let r = bounds(2);
        let text = metric.paint(ui, a, r, true, false);
        ui.interact(r, row.id.with("total"), Sense::hover())
            .widget_info(|| WidgetInfo::labeled(egui::Role::Label, true, text.as_str()));
        ui.add_space(if compact { 18. } else { 26. });
    }

    fn legend(&self, ui: &mut Ui, a: Appearance, state: &mut Cursor) {
        let at = state.index(self.times);
        let line_width = ui.available_width();
        ui.horizontal_wrapped(|ui| {
            ui.spacing_mut().item_spacing = vec2(6., 3.);
            let (r, time) = ui.allocate_exact_size(vec2(58., 30.), Sense::hover());
            ui.painter().text(
                r.center(),
                Align2::CENTER_CENTER,
                &self.times[at],
                FontId::proportional(13.),
                color(a.ink),
            );
            let mut reading = self.times[at].clone();
            for s in self.series.iter().filter(|s| state.visible(s.id)) {
                reading.push_str(&format!(
                    " · {} {}",
                    s.label,
                    number(s.values[at], self.precision)
                ));
                if s.values[at].is_some() {
                    reading.push_str(self.unit)
                }
            }
            time.widget_info(|| WidgetInfo::labeled(egui::Role::Label, true, reading.as_str()));
            for (i, s) in self.series.iter().enumerate() {
                let value = if state.visible(s.id) {
                    number(s.values[at], self.precision)
                } else {
                    "—".into()
                };
                let other = self.series[1 - i].id;
                let measure = |text: &str| {
                    ui.painter()
                        .layout_no_wrap(text.into(), FontId::proportional(13.), color(a.ink))
                        .size()
                        .x
                        .ceil()
                };
                let value_width = measure(&value);
                let width = (33. + measure(s.label) + 8. + value_width + 7.).min(line_width);
                let size = vec2(width, 32.);
                ui.allocate_ui_with_layout(size, Layout::left_to_right(Align::Center), |ui| {
                    if !state.visible(other) {
                        ui.disable();
                        ui.set_opacity(1.);
                    }
                    let on = state.visible(s.id);
                    let (r, b) = ui.allocate_exact_size(size, Sense::click());
                    b.widget_info(|| {
                        WidgetInfo::selected(egui::Role::CheckBox, b.enabled(), on, s.label)
                    });
                    if b.clicked() {
                        state.toggle(s.id, other)
                    }
                    if b.hovered() {
                        ui.painter()
                            .rect_filled(r, a.control_radius as u8, color(a.hovered));
                    }
                    kit::focus_ring(ui, a, &b);
                    let p = ui.painter();
                    let y = r.center().y;
                    let c = if on { ink(a, i == 1) } else { color(a.field) };
                    let x = r.left() + 7.;
                    p.hline(
                        x..=x + if i == 1 { 7. } else { 18. },
                        y,
                        Stroke::new(2.5, c),
                    );
                    if i == 1 {
                        p.hline(x + 11. ..=x + 18., y, Stroke::new(2.5, c));
                    }
                    let value_x = r.right() - 7. - value_width;
                    let label = p.layout(
                        s.label.into(),
                        FontId::proportional(13.),
                        color(a.nav_ink),
                        f32::INFINITY,
                    );
                    let label_area =
                        Rect::from_min_max(pos2(x + 26., r.top()), pos2(value_x - 6., r.bottom()));
                    let r = Align2::LEFT_CENTER.anchor_size(label_area.left_center(), label.size());
                    if r.width() > label_area.width() {
                        b.clone().on_hover_text(s.label);
                    }
                    p.with_clip_rect(label_area)
                        .galley(r.min, label, color(a.nav_ink));
                    if !on {
                        p.hline(
                            r.intersect(label_area).x_range(),
                            y,
                            Stroke::new(1., color(a.muted)),
                        );
                    }
                    p.text(
                        pos2(value_x, y),
                        Align2::LEFT_CENTER,
                        value,
                        FontId::proportional(13.),
                        color(a.ink),
                    );
                });
            }
        });
    }

    fn table(&self, ui: &mut Ui, a: Appearance, state: &mut Cursor, h: f32) {
        let index = state.index(self.times);
        let cols = 1 + self.series.iter().filter(|s| state.visible(s.id)).count();
        let reveal = std::mem::take(&mut state.reveal);
        let row = |ui: &mut Ui, i: Option<usize>| {
            let selected = i == Some(index);
            let w = (ui.available_width() - 20.) / cols as f32;

            let (rect, _) = ui.allocate_exact_size(vec2(ui.available_width(), 32.), Sense::hover());
            if i.is_some() && !selected {
                ui.painter().hline(
                    rect.x_range(),
                    rect.bottom() - 0.5,
                    Stroke::new(1., color(a.separator).gamma_multiply(0.63)),
                );
            }
            if selected || i.is_none() {
                ui.painter()
                    .rect_filled(rect, 5, color(if selected { a.wash } else { a.panel }));
            }
            let cell = |column: usize, label: String| {
                let left = rect.left() + 10. + column as f32 * w;
                let bounds = Rect::from_min_size(pos2(left, rect.top()), vec2(w, 32.));
                let align = if column == 0 { Align::Min } else { Align::Max };
                let response = ui.interact(bounds, ui.next_auto_id().with(column), Sense::hover());
                let (pos, anchor) = if align == Align::Min {
                    (bounds.left_center(), Align2::LEFT_CENTER)
                } else {
                    (bounds.right_center(), Align2::RIGHT_CENTER)
                };
                ui.painter().text(
                    pos,
                    anchor,
                    &label,
                    FontId::proportional(13.),
                    color(if i.is_some() { a.ink } else { a.muted }),
                );
                response
                    .widget_info(|| WidgetInfo::labeled(egui::Role::Label, true, label.as_str()));
            };
            cell(
                0,
                i.map_or_else(|| "时间".to_owned(), |ix| self.times[ix].clone()),
            );
            for (col, s) in self
                .series
                .iter()
                .filter(|s| state.visible(s.id))
                .enumerate()
            {
                cell(
                    col + 1,
                    i.map_or_else(
                        || format!("{} ({})", s.label, self.unit),
                        |ix| number(s.values[ix], self.precision),
                    ),
                );
            }
        };
        row(ui, None);
        ui.scope(|ui| {
            ui.spacing_mut().item_spacing.y = 0.;
            let scroll = egui::ScrollArea::vertical()
                .id_salt((self.title, "values"))
                .max_height(((h - 32.) / 32.).floor() * 32.)
                .auto_shrink([false, false]);
            let scroll = if reveal {
                scroll.vertical_scroll_offset(
                    (index as f32 - ((h - 36.) / 64.).floor()).max(0.) * 32.,
                )
            } else {
                scroll
            };
            scroll.show(ui, |ui| {
                for i in 0..self.times.len() {
                    row(ui, Some(i));
                }
            });
        });
    }
    fn chart(&self, ui: &mut Ui, a: Appearance, state: &mut Cursor, h: f32) {
        let last = self.times.len() - 1;
        let peak = self
            .series
            .iter()
            .flat_map(|s| s.values.iter().flatten().copied())
            .fold(0., f64::max);
        let max = geometry::scale(peak, self.precision);
        let (r, resp) = ui.allocate_exact_size(vec2(ui.available_width(), h), Sense::click());
        let plot = Rect::from_min_max(r.min + vec2(53., 15.), r.max - vec2(22., 44.));
        let at = state.inspect(ui, &resp, plot, self.times);
        let active = state.key.is_some();
        let dx = plot.width() / last.max(1) as f32;
        let xy = |u: f64, v: f64| {
            pos2(
                if last == 0 {
                    plot.center().x
                } else {
                    plot.left() + dx * u as f32
                },
                plot.bottom() - plot.height() * (v / max) as f32,
            )
        };
        let x = xy(at as f64, 0.).x;
        let p = ui.painter().clone();
        for tick in 0..=3 {
            let value = tick as f64 * max / 3.;
            let y = xy(0., value).y;
            let stroke = Stroke::new(1., color(a.separator));
            if tick == 0 {
                p.hline(plot.x_range(), y, stroke);
            } else {
                p.extend(Shape::dashed_line(
                    &[pos2(plot.left(), y), pos2(plot.right(), y)],
                    stroke,
                    3.,
                    4.,
                ));
            }
            p.text(
                pos2(plot.left() - 12., y),
                Align2::RIGHT_CENTER,
                number(Some(value), self.precision),
                FontId::proportional(12.),
                color(a.muted),
            );
        }
        let interval = (self.times.len() as f32 * 109. / plot.width())
            .ceil()
            .max(1.) as usize;
        for (i, key) in self.times.iter().enumerate() {
            let pos = xy(i as f64, 0.);
            if (i == last || i % interval == 0 && (last - i) as f32 * dx >= 61.)
                && (!active || (pos.x - x).abs() > 53.)
            {
                p.text(
                    pos + vec2(0., 21.),
                    Align2::CENTER_CENTER,
                    key,
                    FontId::proportional(12.),
                    color(a.muted),
                );
            }
        }
        let mut runs = Vec::new();
        let steps = (dx / 2.5).ceil().clamp(1., 18.) as usize;
        for (i, s) in self.series.iter().enumerate() {
            if !state.visible(s.id) {
                continue;
            }
            let tint = ink(a, i == 1);
            let top = s.values.iter().flatten().copied().fold(0., f64::max);
            for (part, run) in segments(s.values).into_iter().enumerate() {
                let smooth = geometry::curve(&run, steps);
                if smooth.len() == 1 {
                    let [u, v] = smooth[0];
                    readout::marker(&p, xy(u, v), 3., i == 1, tint, None);
                    continue;
                }
                if !state.line_only {
                    let screen: Vec<_> = smooth.iter().map(|&[u, v]| xy(u, v)).collect();
                    wash(
                        &p,
                        &screen,
                        plot.bottom(),
                        plot.height() * (top / max) as f32,
                        tint,
                        if i == 0 { 0.195 } else { 0.145 },
                    );
                }
                if active && s.values[at].is_some() {
                    let near: Vec<_> = smooth
                        .iter()
                        .filter(|pt| (pt[0] - at as f64).abs() <= 1.)
                        .map(|&[u, v]| xy(u, v))
                        .collect();
                    for pair in near.windows(2) {
                        let distance = ((pair[0].x + pair[1].x) * 0.5 - x).abs();
                        let opacity = 0.16 * (1. - distance / dx).clamp(0., 1.);
                        p.line_segment(
                            [pair[0], pair[1]],
                            Stroke::new(8., tint.gamma_multiply(opacity)),
                        );
                    }
                }
                runs.push((i, part, smooth));
            }
        }
        if active {
            p.extend(Shape::dashed_line(
                &[pos2(x, plot.top()), pos2(x, plot.bottom())],
                Stroke::new(1., color(a.muted).gamma_multiply(0.68)),
                4.,
                3.,
            ));
            readout::stamp(&p, a, plot, x, &self.times[at]);
        }
        let mut layer = ui.new_child(egui::UiBuilder::new().max_rect(plot).sense(Sense::hover()));
        Plot::new(resp.id)
            .width(plot.width())
            .height(plot.height())
            .show_background(false)
            .show_grid(false)
            .show_axes(false)
            .show_x(false)
            .show_y(false)
            .allow_drag(false)
            .allow_zoom(false)
            .allow_scroll(false)
            .allow_boxed_zoom(false)
            .allow_double_click_reset(false)
            .sense(Sense::hover())
            .set_margin_fraction(vec2(0., 0.))
            .show(&mut layer, |plot_ui| {
                let (min_x, max_x) = if last == 0 {
                    (-0.5, 0.5)
                } else {
                    (0., last as f64)
                };
                plot_ui.set_plot_bounds_x(min_x..=max_x);
                plot_ui.set_plot_bounds_y(0. ..=max);

                for (i, part, points) in runs {
                    let style = if i == 0 {
                        LineStyle::Solid
                    } else {
                        LineStyle::Dashed { length: 6. }
                    };
                    let series = self.series[i].id;
                    plot_ui.line(
                        Line::new(format!("{series}-{part}"), points)
                            .color(ink(a, i == 1))
                            .width(if i == 0 { 2.45 } else { 2.1 })
                            // At high slopes subpixel bands thin out the stroke.
                            // Preserve a constant width through every measured extremum.
                            .allow_band(false)
                            .style(style)
                            .allow_hover(false),
                    );
                }
            });
        let centers = self
            .series
            .map(|s| s.values[at].map_or(13., |v| xy(at as f64, v).y - plot.top()));
        let centers = if self.series.iter().all(|s| state.visible(s.id)) {
            geometry::labels(centers, plot.height())
        } else {
            centers.map(|y| y.clamp(13., plot.height() - 13.))
        };
        let mut bubbles = p.clone();
        if a.soft_ms > 0 {
            let t = ui.ctx().animate_bool_with_time(
                resp.id.with("readout"),
                active,
                a.soft_ms as f32 / 1000.,
            );
            bubbles.multiply_opacity(0.35 + 0.65 * t);
        }
        let mut label = self.times[at].clone();
        for (i, s) in self.series.iter().enumerate() {
            if !state.visible(s.id) {
                continue;
            }
            let value = s.values[at];
            label.push_str(&format!(" · {} {}", s.label, number(value, self.precision)));
            if let Some(v) = value {
                label.push_str(self.unit);
                let spot = xy(at as f64, v);
                let tint = ink(a, i == 1);
                if active {
                    readout::marker(&p, spot, 10., i == 1, tint.gamma_multiply(0.15), None);
                }
                readout::marker(
                    &p,
                    spot,
                    if active { 5. } else { 4. },
                    i == 1,
                    tint,
                    Some(Stroke::new(2., color(a.base))),
                );
            }
            if active {
                readout::badge(
                    &bubbles,
                    a,
                    pos2(x, plot.top() + centers[i]),
                    x > plot.center().x,
                    i == 1,
                    value,
                    self.precision,
                );
            }
        }
        if kit::focus_visible(&resp) {
            p.rect_stroke(
                r.expand(1.),
                a.control_radius as u8,
                Stroke::new(1., color(a.field)),
                egui::StrokeKind::Outside,
            );
        }
        resp.widget_info(|| WidgetInfo::slider(ui.is_enabled(), at as f64, self.title));
        ui.ctx().accesskit_node_builder(resp.id, |node| {
            node.set_description(label.clone());
            node.set_value(label);
            node.set_min_numeric_value(0.);
            node.set_max_numeric_value(last as f64);
        });
    }
}
impl Cursor {
    // Pointer reads are transient. Keyboard reads survive a stationary mouse,
    // and a pinned key follows new samples without changing series visibility.
    fn inspect(&mut self, ui: &Ui, resp: &egui::Response, plot: Rect, times: &[String]) -> usize {
        let last = times.len() - 1;
        let before = self.index(times);
        let was_pinned = self.pinned;
        let was_reading = self.key.is_some();
        if std::mem::take(&mut self.focus_plot) {
            resp.request_focus()
        }
        let hit = |p: Pos2| {
            (((p.x - plot.left()) / plot.width()).clamp(0., 1.) * last as f32).round() as usize
        };
        if resp.hovered() {
            ui.ctx().set_cursor_icon(egui::CursorIcon::Crosshair)
        }
        let next = if resp.has_focus() {
            ui.memory_mut(|m| {
                m.set_focus_lock_filter(
                    resp.id,
                    egui::EventFilter {
                        horizontal_arrows: true,
                        vertical_arrows: true,
                        escape: true,
                        ..Default::default()
                    },
                )
            });
            ui.input_mut(|input| {
                let mut key = |k| input.consume_key(egui::Modifiers::NONE, k);
                if key(Key::Home) {
                    Some(0)
                } else if key(Key::End) {
                    Some(last)
                } else if key(Key::ArrowLeft) || key(Key::ArrowDown) {
                    Some(before.saturating_sub(1))
                } else if key(Key::ArrowRight) || key(Key::ArrowUp) {
                    Some((before + 1).min(last))
                } else {
                    None
                }
            })
        } else {
            None
        };
        if resp.clicked() {
            resp.request_focus();
            let index = resp.interact_pointer_pos().map_or(before, hit);
            if self.pinned && before == index {
                self.clear()
            } else {
                self.pinned = true;
                self.key = Some(times[index].clone());
            }
        } else if let Some(index) = next {
            self.key = Some(times[index].clone());
        } else if !self.pinned {
            // First entry has no previous position and can have zero delta.
            // An actual pointer event, unlike a repaint, may take over keyboard inspection.
            let event = ui.input(|i| {
                i.events.iter().rev().find_map(|e| match e {
                    egui::Event::PointerMoved(pos) => Some(Some(*pos)),
                    egui::Event::PointerGone => Some(None),
                    _ => None,
                })
            });
            if let Some(pointer) = event {
                self.key = pointer
                    .filter(|_| resp.hovered())
                    .map(|pos| times[hit(pos)].clone());
            } else if !resp.hovered() && !resp.has_focus() {
                self.key = None;
            }
        }
        let index = self.index(times);
        if index != before || self.pinned != was_pinned || was_reading != self.key.is_some() {
            ui.ctx().request_repaint()
        }
        index
    }
}
