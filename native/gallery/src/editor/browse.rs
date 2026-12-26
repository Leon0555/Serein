use super::{
    fields::{CATEGORIES, STATES},
    *,
};
use egui::{
    Align, Align2, FontId, Layout, Rect, RichText, Sense, WidgetInfo, accesskit::Role, vec2,
};
use kit::color;

fn choice(set: &[(u8, &'static str)], code: Option<u8>) -> &'static str {
    set.iter()
        .find(|(v, _)| Some(*v) == code)
        .map(|(_, s)| *s)
        .unwrap_or("未分类")
}

fn artwork(ui: &Ui, image: &egui::TextureHandle, index: usize, rect: Rect, radius: u8) {
    let i = index % 5;
    let focus = [0.44, 0.35, 0.21, 0.36, 0.58][i];
    let size = image.resolution_vec2();
    let aspect = rect.width() / rect.height() * size.y / size.x;
    let dy = (1.0_f32 / 5.1).min(1. / aspect);
    let dx = dy * aspect;
    let uv = Rect::from_min_size(
        egui::pos2((1. - dx) * focus, (i as f32 + 0.5) / 5. - dy / 2.),
        vec2(dx, dy),
    );
    egui::Image::from_texture(image)
        .uv(uv)
        .corner_radius(radius)
        .paint_at(ui, rect);
}

fn row(
    ui: &mut Ui,
    a: Appearance,
    image: &egui::TextureHandle,
    i: usize,
    item: &Record,
    active: bool,
) -> egui::Response {
    let (_, rect) = ui.allocate_space(vec2(ui.available_width(), (a.row as f32 + 20.).max(66.)));
    let r = ui
        .interact(rect, ui.scope_id().with(i), Sense::click())
        .on_hover_cursor(egui::CursorIcon::PointingHand);
    r.widget_info(|| {
        WidgetInfo::selected(Role::ListBoxOption, ui.is_enabled(), active, &item.name)
    });
    ui.ctx()
        .accesskit_node_builder(r.id, |n| n.set_selected(active));
    let f = kit::motion::feedback(ui, a, r.id, &r);
    let radius = a.control_radius as u8;
    ui.painter().rect_filled(
        rect.shrink(f.down),
        radius,
        if active {
            color(a.wash)
        } else {
            color(a.hovered).gamma_multiply(f.hot)
        },
    );
    let thumb = Rect::from_center_size(rect.left_center() + vec2(34., 0.), vec2(46., 46.));
    artwork(ui, image, i, thumb, radius.min(10));
    let label = thumb.right_center() + vec2(12., 0.);
    let ink = color(if active { a.accent } else { a.ink });
    let mut job = egui::text::LayoutJob::simple_singleline(
        item.name.clone(),
        FontId::proportional(a.body as f32),
        ink,
    );
    job.wrap = egui::text::TextWrapping::truncate_at_width((rect.right() - label.x - 9.).max(24.));
    let name = ui.painter().layout_job(job);
    let elided = name.elided;
    ui.painter()
        .galley(label - vec2(0., name.size().y + 2.), name, ink);
    ui.painter().text(
        label + vec2(0., 3.),
        Align2::LEFT_TOP,
        format!(
            "{}   ·   {} 分钟",
            choice(CATEGORIES, item.category),
            item.duration
        ),
        FontId::proportional(a.caption as f32),
        color(a.muted),
    );
    kit::focus_ring(ui, a, &r);
    if elided {
        r.on_hover_text(&item.name)
    } else {
        r
    }
}

#[derive(Clone, Copy)]
enum Action {
    Edit,
    Duplicate,
    Complete,
}

fn menu(
    ui: &mut Ui,
    a: Appearance,
    item: &Record,
    anchor: &egui::Response,
    trigger: kit::MenuTrigger,
) -> Option<Action> {
    use kit::MenuItem;
    kit::action_menu(
        ui,
        a,
        anchor,
        trigger,
        &[
            MenuItem {
                label: "编辑",
                icon: Icon::Pencil,
                action: Action::Edit,
                enabled: true,
            },
            MenuItem {
                label: "创建副本",
                icon: Icon::Copy,
                action: Action::Duplicate,
                enabled: true,
            },
            MenuItem {
                label: "标为完成",
                icon: Icon::Check,
                action: Action::Complete,
                enabled: item.status != Some(3),
            },
        ],
    )
}

impl Records {
    pub(super) fn browse(&mut self, ui: &mut Ui, a: Appearance, image: &egui::TextureHandle) {
        let height = (ui.ctx().content_rect().height() - 172.).clamp(380., 720.);
        let mut width = if self.width == 0 { 284 } else { self.width };
        let original = width;
        let mut split = kit::Split::new(ui, a, "records", &mut width, height);
        if width != original {
            self.width = width;
        }
        let mut command = None;
        let left = &mut split.list;
        let size = left.available_size();
        let frame = kit::card(a)
            .shadow(egui::epaint::Shadow::NONE)
            .fill(color(a.panel))
            .inner_margin(10);
        frame.show(left, |ui| {
            ui.set_min_size(size - frame.total_margin().sum());
            ui.set_max_size(size - frame.total_margin().sum());
            ui.spacing_mut().item_spacing.y = 3.;
            let reveal = std::mem::take(&mut self.reveal);
            egui::ScrollArea::vertical()
                .id_salt("records")
                .auto_shrink([false, false])
                .show(ui, |ui| {
                    ui.add_space(3.);
                    for (i, item) in self.items.iter().enumerate() {
                        let current = Some(i) == self.selected;
                        let r = row(ui, a, image, i, item, current);
                        if r.clicked() {
                            self.selected = Some(i);
                            r.request_focus();
                        }
                        if r.double_clicked()
                            || (r.has_focus()
                                && ui.input_mut(|input| {
                                    input.consume_key(egui::Modifiers::NONE, egui::Key::F2)
                                }))
                        {
                            command = Some((i, r.id, Action::Edit));
                        }
                        if r.secondary_clicked() {
                            self.selected = Some(i);
                        }
                        if let Some(op) = menu(ui, a, item, &r, kit::MenuTrigger::Context) {
                            command = Some((i, r.id, op));
                        }
                        if (reveal && current) || r.gained_focus() {
                            r.scroll_to_me(None);
                        }
                    }
                });
        });
        if let Some(i) = self.selected {
            let right = &mut split.detail;
            let size = right.available_size();
            kit::panel(right, a, size, |ui| {
                let item = &self.items[i];
                let inner = ui.available_width();
                let (banner, _) = ui.allocate_exact_size(
                    vec2(inner, (size.y * 0.40).min(inner * 0.55)),
                    Sense::hover(),
                );
                artwork(ui, image, i, banner, a.control_radius as u8);
                ui.add_space(6.);
                ui.horizontal(|ui| {
                    ui.spacing_mut().interact_size.y = a.button as f32;
                    let font = egui::TextStyle::Heading.resolve(ui.style());
                    let w = (ui.available_width() - 164.).max(40.);
                    ui.allocate_ui(vec2(w, a.button as f32), |ui| {
                        ui.add(egui::Label::new(RichText::new(&item.name).font(font)).truncate())
                            .on_hover_text(&item.name);
                    });
                    ui.with_layout(Layout::right_to_left(Align::Center), |ui| {
                        let more = kit::icon_button(ui, a, "更多操作", Icon::More);
                        if let Some(op) = menu(ui, a, item, &more, kit::MenuTrigger::Click) {
                            command = Some((i, more.id, op));
                        }
                        let r =
                            kit::button(ui, a, "编辑记录", Button::Secondary, Some(Icon::Pencil));
                        kit::focus_ring(ui, a, &r);
                        if r.clicked() {
                            command = Some((i, r.id, Action::Edit));
                        }
                    });
                });
                ui.label(
                    RichText::new(format!(
                        "{}    ·    {} 分钟    ·    {}",
                        choice(CATEGORIES, item.category),
                        item.duration,
                        choice(STATES, item.status)
                    ))
                    .color(color(a.muted)),
                );
                ui.add_space(6.);
                kit::rule(ui, a);
                ui.add_space(4.);
                egui::ScrollArea::vertical()
                    .id_salt(("notes", i))
                    .show(ui, |ui| {
                        if item.notes.trim().is_empty() {
                            ui.colored_label(color(a.muted), "暂无备注");
                        } else {
                            ui.label(&item.notes);
                        }
                    });
            });
        }
        if let Some((i, id, op)) = command {
            self.selected = Some(i);
            self.start(Some(i), id);
            match op {
                Action::Edit => {}
                Action::Duplicate => {
                    self.editing_index = None;
                    let mut duplicate = self.items[i].clone();
                    duplicate.name = format!(
                        "{} · 副本",
                        duplicate.name.chars().take(35).collect::<String>()
                    );
                    self.session = Some(EditSession::new(duplicate, id, field("name")));
                }
                Action::Complete => {
                    let session = self.session.as_mut().unwrap();
                    session.draft.status = Some(3);
                    match file::persist(
                        self.file.as_deref(),
                        &self.items,
                        Some(i),
                        session.draft.clone(),
                    ) {
                        Ok((items, _)) => {
                            self.undo = Some(Undo {
                                index: i,
                                before: self.items[i].clone(),
                                origin: id,
                            });
                            self.notice = Some(kit::Notice::new("已标为完成", Some("撤销")));
                            self.items = items;
                            self.session = None;
                            self.return_to = Some(id);
                        }
                        Err(error) => self.save_error = Some(file::message(&error)),
                    }
                }
            }
            ui.ctx().request_repaint();
        }
    }
}
