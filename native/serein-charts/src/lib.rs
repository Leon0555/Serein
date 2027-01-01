//! Paired time series for regularly spaced, non-negative metrics.
//! The host owns the data and passes stable, chronological keys and series IDs.
use serein_native::{
    Appearance,
    egui::{
        self, Align2, Color32, FontId, Pos2, Rect, Sense, Shape, Stroke, Ui, WidgetInfo, pos2, vec2,
    },
    ui::{self as kit, color},
};
mod comparison;
mod donut;
mod time_window;
pub use comparison::{BarChart, BarItem, BarView, ReadingState};
pub use donut::{DonutChart, Slice};
use series_color as ink;
pub use time_window::{TimeRangePicker, TimeWindow, clock};
mod geometry;
mod plot;
mod readout;
#[cfg(test)]
mod tests;
type Reading = Option<f64>;

pub fn number(value: Reading, precision: usize) -> String {
    let Some(value) = value.filter(|v| v.is_finite()) else {
        return "缺测".to_owned();
    };
    let raw = format!("{:.*}", precision.min(10), value.abs());
    let (whole, frac) = raw.split_once('.').unwrap_or((&raw, ""));
    let mut result = String::new();
    if value < 0. {
        result.push('-');
    }
    for (i, c) in whole.chars().enumerate() {
        if i > 0 && (whole.len() - i).is_multiple_of(3) {
            result.push(',')
        }
        result.push(c);
    }
    if !frac.is_empty() {
        result.push('.');
        result.push_str(frac)
    }
    result
}

fn change(current: Reading, previous: Reading) -> Reading {
    let previous = previous.filter(|n| *n != 0.)?;
    Some((current? - previous) * 100. / previous.abs())
}
fn segments(values: &[Reading]) -> Vec<Vec<[f64; 2]>> {
    let mut result: Vec<Vec<[f64; 2]>> = Vec::new();
    for (i, value) in values.iter().enumerate() {
        if let Some(v) = value {
            if i == 0 || values[i - 1].is_none() {
                result.push(Vec::new())
            }
            result.last_mut().unwrap().push([i as f64, *v])
        }
    }
    result
}
pub fn series_color(a: Appearance, second: bool) -> Color32 {
    if !second {
        return color(a.accent);
    }
    if a.theme == "mist" {
        return Color32::from_gray(if a.dark { 155 } else { 117 });
    }
    match (
        matches!(
            a.theme,
            "ocean" | "iris" | "nocturne" | "stellar" | "lavender"
        ),
        a.dark,
    ) {
        (true, true) => Color32::from_rgb(255, 172, 123),
        (true, false) => Color32::from_rgb(189, 91, 40),
        (false, true) => Color32::from_rgb(166, 180, 255),
        (false, false) => Color32::from_rgb(96, 114, 185),
    }
}

// A single strip per uninterrupted run prevents seams and leaves gaps transparent.
fn wash(p: &egui::Painter, points: &[Pos2], bottom: f32, height: f32, tint: Color32, opacity: f32) {
    if points.len() < 2 || height <= 0. {
        return;
    }
    let mut mesh = egui::Mesh::default();
    for (idx, &pos) in points.iter().enumerate() {
        let alpha = opacity * ((bottom - pos.y) / height).clamp(0., 1.);
        mesh.colored_vertex(pos, tint.gamma_multiply(alpha));
        mesh.colored_vertex(pos2(pos.x, bottom), Color32::TRANSPARENT);
        if idx > 0 {
            let j = idx as u32 * 2;
            mesh.add_triangle(j - 2, j - 1, j);
            mesh.add_triangle(j, j - 1, j + 1);
        }
    }
    p.add(Shape::mesh(mesh));
}

pub fn sparkline(ui: &Ui, rect: Rect, values: &[Reading], stroke: Color32, area: bool) {
    let mut points = values.iter().flatten().copied();
    let Some(first) = points.next() else { return };
    let (low, high) = points.fold((first, first), |(l, h), v| (l.min(v), h.max(v)));
    for part in segments(values) {
        let points: Vec<Pos2> = part
            .iter()
            .map(|[i, v]| {
                let x = if values.len() == 1 {
                    0.5
                } else {
                    *i / (values.len() - 1) as f64
                };
                let y = if high == low {
                    0.5
                } else {
                    (high - v) / (high - low)
                };
                pos2(
                    rect.left() + rect.width() * x as f32,
                    rect.top() + rect.height() * y as f32,
                )
            })
            .collect();
        if points.len() == 1 {
            ui.painter().circle_filled(points[0], 2., stroke);
            continue;
        }
        if area {
            wash(
                ui.painter(),
                &points,
                rect.bottom() + 3.,
                rect.height() + 3.,
                stroke,
                0.2,
            )
        }
        ui.painter()
            .add(Shape::line(points, Stroke::new(1.7, stroke)));
    }
}

pub fn progress_ring(ui: &Ui, a: Appearance, center: Pos2, radius: f32, value: f64) {
    let p = ui.painter();
    let c = color(a.accent);
    let width = radius * 0.235;
    let arc = |fraction: f32| {
        (0..=80)
            .map(|i| {
                let rad = fraction * std::f32::consts::TAU * i as f32 / 80.;
                center + vec2(rad.sin(), -rad.cos()) * radius
            })
            .collect::<Vec<_>>()
    };
    p.add(Shape::line(
        arc(1.),
        Stroke::new(width, c.gamma_multiply(0.16)),
    ));
    let f = value.clamp(0., 100.) as f32 / 100.;
    if f > 0. {
        let points = arc(f);
        p.circle_filled(points[0], width / 2., c);
        p.circle_filled(points[points.len() - 1], width / 2., c);
        p.add(Shape::line(points, Stroke::new(width, c)));
    }
    let d = radius * 0.30;
    let corner = center + vec2(d, -d);
    let pen = Stroke::new(1.8, c);
    p.line_segment([center + vec2(-d, d), corner], pen);
    p.add(Shape::line(
        vec![center + vec2(-d, -d), corner, center + vec2(d, d)],
        pen,
    ));
}
#[derive(Clone, Copy)]
pub enum Better {
    Higher,
    Lower,
    Neutral,
}
pub enum Detail<'a> {
    Trend {
        values: &'a [Reading],
        previous: Reading,
        better: Better,
        secondary: bool,
        area: bool,
    },
    Percent,
}
pub struct Metric<'a> {
    pub time: Option<&'a str>,
    pub label: &'a str,
    pub unit: &'a str,
    pub value: Reading,
    pub precision: usize,
    pub caption: &'a str,
    pub detail: Detail<'a>,
}

impl Metric<'_> {
    pub fn show(&self, ui: &mut Ui, a: Appearance, width: f32) {
        let (r, response) = ui.allocate_exact_size(vec2(width, 124.), Sense::hover());
        ui.painter().rect(
            r,
            a.card_radius as u8,
            color(a.panel),
            Stroke::new(1., color(a.stroke)),
            egui::StrokeKind::Inside,
        );
        let reading = self.paint(ui, a, r.shrink2(vec2(15., 20.)), true, true);
        response.widget_info(|| WidgetInfo::labeled(egui::Role::Label, true, reading.as_str()));
    }

    fn paint(&self, ui: &Ui, a: Appearance, r: Rect, on: bool, compare: bool) -> String {
        let small = r.width() < 198.;
        let left = r.left();
        let right = r.right();
        let center = r.center().y;
        let p = ui
            .painter()
            .with_clip_rect(r.expand(3.).intersect(ui.clip_rect()));
        let text = |x, y, text: &str, size, c| {
            p.text(
                pos2(x, y),
                Align2::LEFT_CENTER,
                text,
                FontId::proportional(size),
                color(c),
            )
        };
        let label_x = match self.detail {
            Detail::Trend { secondary, .. } => {
                readout::marker(
                    &p,
                    pos2(left + 5., r.top() + 10.),
                    4.4,
                    secondary,
                    ink(a, secondary),
                    None,
                );
                left + 17.
            }
            Detail::Percent => left,
        };
        let label = text(
            label_x,
            r.top() + 10.,
            self.label,
            13.,
            if on { a.nav_ink } else { a.muted },
        );
        if !on {
            p.hline(
                label.x_range(),
                label.center().y,
                Stroke::new(1., color(a.muted)),
            );
        }
        if let Some(time) = self.time {
            p.text(
                pos2(right, r.top() + 10.),
                Align2::RIGHT_CENTER,
                time,
                FontId::proportional(12.),
                color(a.muted),
            );
        }
        let progress = matches!(self.detail, Detail::Percent);
        let value = if progress && self.value.is_none() {
            "—".to_owned()
        } else {
            number(self.value, self.precision)
        };
        let size = if self.value.is_none() {
            22.
        } else if small {
            24.
        } else if r.width() < 235. {
            29.
        } else {
            32.
        };
        let bounds = p.text(
            pos2(left, center),
            Align2::LEFT_CENTER,
            &value,
            FontId::new(size, egui::TextStyle::Heading.resolve(ui.style()).family),
            color(if on { a.ink } else { a.muted }),
        );
        let unit = if self.value.is_some() { self.unit } else { "" };
        let end = text(
            bounds.right() + if progress { 3. } else { 6. },
            center + size * 0.14,
            unit,
            if progress { size * 0.55 } else { 12. },
            if progress { a.ink } else { a.muted },
        )
        .right();
        let mut x = left;
        let mut delta = String::new();
        let bottom = r.bottom() - 10.;
        match self.detail {
            Detail::Percent => {
                let radius = if small { 16. } else { 22. };
                if let Some(v) = self.value
                    && right - end > 2. * radius + 10.
                {
                    progress_ring(ui, a, pos2(right - radius - 4., center), radius, v)
                }
            }
            Detail::Trend {
                previous,
                values,
                secondary,
                area,
                better,
            } => {
                let change = change(self.value, previous);
                let c = match (change, better) {
                    (None, _) | (Some(0.), _) | (_, Better::Neutral) => a.nav_ink,
                    (Some(v), b) if (v > 0.) == matches!(b, Better::Higher) => a.positive,
                    _ => a.negative,
                };
                if compare {
                    delta = match change {
                        None => "不可比".into(),
                        Some(0.) => "持平".into(),
                        Some(v) => format!("{:.1}%", v.abs()),
                    };
                    if let Some(v) = change
                        && v != 0.
                    {
                        let d = if v > 0. { -1. } else { 1. };
                        let pen = Stroke::new(1.4, ink(a, secondary));
                        let tip = pos2(left + 10., bottom + 4. * d);
                        p.line_segment([pos2(left + 2., bottom - 4. * d), tip], pen);
                        p.add(Shape::line(
                            vec![tip - vec2(6., 0.), tip, tip - vec2(0., 6. * d)],
                            pen,
                        ));
                        x += 15.;
                    }
                    x = text(x, bottom, &delta, 12., c).right() + 7.;
                    if let Some(v) = change
                        && v != 0.
                    {
                        delta.insert(0, if v > 0. { '+' } else { '−' })
                    }
                }
                let start = (end + 12.).max(right - 95.);
                if right - start > 37. {
                    let line = ink(a, secondary);
                    let height = (right - start) * 0.135;
                    sparkline(
                        ui,
                        Rect::from_min_max(
                            pos2(start, center - height),
                            pos2(right, center + height),
                        ),
                        values,
                        if on { line } else { line.gamma_multiply(0.24) },
                        area,
                    );
                }
            }
        }
        text(
            x,
            bottom,
            self.caption,
            if small { 11.5 } else { 12. },
            a.muted,
        );
        format!(
            "{} {} {value} {unit} {delta} {}",
            self.time.unwrap_or(""),
            self.label,
            self.caption
        )
    }
}
#[derive(Default)]
pub struct Cursor {
    key: Option<String>,
    hidden: Option<String>,
    pinned: bool,
    table: bool,
    reveal: bool,
    line_only: bool,
    focus_plot: bool,
}
impl Cursor {
    pub fn visible(&self, id: &str) -> bool {
        self.hidden.as_deref() != Some(id)
    }
    pub fn toggle(&mut self, id: &str, other: &str) {
        if self.visible(other) {
            self.hidden = self.visible(id).then(|| id.to_owned())
        }
    }
    fn index(&self, times: &[String]) -> usize {
        times
            .iter()
            .position(|t| Some(t) == self.key.as_ref())
            .unwrap_or(times.len().saturating_sub(1))
    }
    pub fn pinned(&self) -> bool {
        self.pinned
    }
    pub fn clear(&mut self) {
        self.key = None;
        self.pinned = false
    }
}
#[derive(Clone, Copy)]
pub struct Series<'a> {
    pub id: &'a str,
    pub label: &'a str,
    pub values: &'a [Reading],
}
pub struct Trend<'a> {
    pub title: &'a str,
    pub times: &'a [String],
    pub series: [Series<'a>; 2],
    pub unit: &'a str,
    pub precision: usize,
}

#[derive(Clone, Copy)]
pub struct Summary<'a> {
    pub labels: [&'a str; 3],
    pub comparison: &'a str,
    pub goal: f64,
}

#[cfg(test)]
mod comparison_tests;
