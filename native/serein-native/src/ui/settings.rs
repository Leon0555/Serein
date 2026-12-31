use super::{Appearance, Icon, color, symbols};
use eframe::egui::{self, Align, FontId, Frame, Layout, Margin, Rect, Sense, Stroke, Ui, vec2};

pub fn settings_card<R>(ui: &mut Ui, a: Appearance, body: impl FnOnce(&mut Ui) -> R) -> R {
    let frame = Frame::new()
        .inner_margin(Margin::symmetric(a.padding as i8, 4))
        .fill(color(a.panel))
        .stroke(Stroke::new(1., color(a.stroke)))
        .corner_radius(a.card_radius as u8);
    let inner = ui.available_width() - frame.total_margin().sum().x;
    frame
        .show(ui, |ui| {
            ui.set_width(inner);
            ui.spacing_mut().item_spacing.y = 0.;
            body(ui)
        })
        .inner
}

/// Place a label and a trailing control in the same row. Controls can stack
/// below the label for small windows or long translated names.
pub fn setting_row<R>(
    ui: &mut Ui,
    a: Appearance,
    icon: Icon,
    label: &str,
    last: bool,
    body: impl FnOnce(&mut Ui) -> R,
) -> R {
    row_with_width(ui, a, icon, label, last, 218., body)
}

/// A settings row that moves all choices below its title when they no longer fit.
/// Keep the key stable when translating the row label.
pub fn segment_row<T: Copy + Eq>(
    ui: &mut Ui,
    a: Appearance,
    key: impl egui::AsIdSalt,
    title: (Icon, &str),
    last: bool,
    selected: &mut T,
    items: &[super::Segment<'_, T>],
) -> egui::Response {
    let width = super::controls::segments_width(ui, a, items);
    row_with_width(ui, a, title.0, title.1, last, width, |ui| {
        super::controls::segments_at_width(ui, a, key, selected, items, width)
    })
}

fn row_with_width<R>(
    ui: &mut Ui,
    a: Appearance,
    icon: Icon,
    label: &str,
    last: bool,
    control_width: f32,
    body: impl FnOnce(&mut Ui) -> R,
) -> R {
    let title = ui.painter().layout_no_wrap(
        label.into(),
        FontId::proportional(a.body as f32),
        color(a.ink),
    );
    let title_width = title.size().x + 36.;
    let width = ui.available_width();
    let stacked = width < title_width + control_width;
    let height = a.row as f32 + 12. + if stacked { a.button as f32 } else { 0. };
    let (row, _) = ui.allocate_exact_size(vec2(width, height), Sense::hover());
    let mid = if stacked {
        row.top() + 22.
    } else {
        row.center().y
    };
    let p = ui.painter();
    symbols::action(p, egui::pos2(row.left() + 9., mid), icon, color(a.muted));
    p.galley(
        egui::pos2(row.left() + 27., mid - title.size().y / 2.),
        title,
        color(a.ink),
    );
    if !last {
        p.hline(row.x_range(), row.bottom(), (1., color(a.separator)));
    }
    let from = if stacked {
        row.min + vec2(0., 32.)
    } else {
        row.min + vec2(title_width, 0.)
    };
    let controls = Rect::from_min_max(from, row.max);
    let mut inner = ui.new_child(
        egui::UiBuilder::new()
            .max_rect(controls)
            .layout(Layout::right_to_left(Align::Center)),
    );
    body(&mut inner)
}
