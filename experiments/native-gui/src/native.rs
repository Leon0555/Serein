mod symbols;
use crate::{Appearance, Control, Item, Key, Screen, Workspace};
use eframe::egui::{
    self, Align, Color32, Event, FontId, Frame, Id, ImeEvent, Layout, Margin, RawInput, Rect,
    Response, RichText, ScrollArea, Sense, Stroke, TextEdit, Ui, ViewportCommand, WidgetInfo,
    accesskit, pos2, vec2,
};
use std::{
    io,
    path::{Path, PathBuf},
};

pub struct Desktop {
    list: Workspace,
    input: String,
    keys: Vec<Key>,
    restore_focus: bool,
    emblem: Option<(u32, egui::TextureHandle)>,
    show_focus: bool,
    exiting: bool,
    probe: Option<PathBuf>,
    last_report: serde_json::Value,
    saves: usize,
    settings_opens: usize,
}

impl eframe::App for Desktop {
    fn raw_input_hook(&mut self, _: &egui::Context, input: &mut RawInput) {
        self.prepare_input(input);
    }

    fn ui(&mut self, ui: &mut Ui, _: &mut eframe::Frame) {
        self.show(ui);
    }
}

fn color(value: u32) -> Color32 {
    let [r, g, b, a] = value.to_be_bytes();
    Color32::from_rgba_unmultiplied(r, g, b, a)
}

fn card(a: Appearance) -> Frame {
    let mut frame = Frame::new()
        .inner_margin(a.padding as i8)
        .fill(color(a.elevated))
        .stroke(Stroke::new(1.0, color(a.stroke)))
        .corner_radius(a.card_radius as u8);
    if let Some((c, y, blur)) = a.shadow {
        frame = frame.shadow(egui::epaint::Shadow {
            offset: [0, y as i8],
            blur: blur as u8,
            spread: 0,
            color: color(c),
        });
    }
    frame
}

fn mark(p: &egui::Painter, center: egui::Pos2, a: Appearance, checked: bool, hovered: bool) {
    if checked {
        p.circle_filled(center, 8.5, color(a.accent));
        p.add(egui::Shape::line(
            vec![
                center + vec2(-4.0, 0.0),
                center + vec2(-1.3, 2.8),
                center + vec2(4.0, -3.1),
            ],
            (1.6, color(a.on_accent)),
        ));
    } else {
        p.circle_stroke(
            center,
            7.7,
            (1.4, color(if hovered { a.accent } else { a.muted })),
        );
    }
}

fn rule(ui: &mut Ui, a: Appearance) {
    let (rect, _) = ui.allocate_exact_size(vec2(ui.available_width(), 1.0), Sense::hover());
    ui.painter()
        .hline(rect.x_range(), rect.center().y, (1.0, color(a.separator)));
}

fn title(ui: &mut Ui, a: Appearance, label: &str) {
    ui.label(
        RichText::new(label)
            .size(a.heading as f32)
            .strong()
            .color(color(a.ink)),
    );
}

impl Desktop {
    pub fn open(profile: &Path, probe: bool) -> io::Result<Self> {
        Ok(Self {
            list: Workspace::open(profile)?,
            input: String::new(),
            keys: vec![],
            restore_focus: true,
            emblem: None,
            show_focus: false,
            exiting: false,
            probe: probe.then(|| profile.to_owned()),
            last_report: serde_json::Value::Null,
            saves: 0,
            settings_opens: 0,
        })
    }

    pub fn window_icon(&self) -> egui::IconData {
        symbols::sunrise(self.list.appearance(false, false))
    }

    fn emblem(&mut self, ctx: &egui::Context, a: Appearance) -> egui::TextureId {
        if let Some((color, texture)) = &self.emblem
            && *color == a.accent
        {
            return texture.id();
        }
        let icon = symbols::sunrise(a);
        let texture = ctx.load_texture(
            "sunrise",
            // Window icons store straight alpha. The texture renderer needs premultiplied pixels.
            egui::ColorImage::from_rgba_unmultiplied(
                [icon.width as usize, icon.height as usize],
                &icon.rgba,
            ),
            egui::TextureOptions::LINEAR,
        );
        let id = texture.id();
        self.emblem = Some((a.accent, texture));
        ctx.send_viewport_cmd(ViewportCommand::Icon(Some(icon.into())));
        id
    }

    /// Route dialog shortcuts once, before egui also interprets Enter/Space as clicks.
    /// Leave all text, selection, clipboard and IME events to TextEdit.
    pub fn prepare_input(&mut self, input: &mut RawInput) {
        use egui::Key as K;
        let mut ime = self.list.composing();
        input.events.retain(|event| {
            match event {
                Event::PointerButton { pressed: true, .. } => self.show_focus = false,
                Event::AccessKitActionRequest(_) => self.show_focus = true,
                Event::Ime(ImeEvent::Preedit { text, .. }) => {
                    ime = true;
                    self.list.composition(!text.is_empty());
                }
                Event::Ime(ImeEvent::Commit(_)) => {
                    ime = true;
                    self.list.composition(false);
                }
                Event::Key {
                    key,
                    pressed: true,
                    modifiers,
                    repeat,
                    ..
                } => {
                    if modifiers.alt || modifiers.mac_cmd {
                        return true;
                    }
                    let in_list = self.list.screen() == Screen::List && !modifiers.shift;
                    let action = match key {
                        K::Z if modifiers.ctrl
                            && !modifiers.shift
                            && self.list.screen() == Screen::List =>
                        {
                            Key::Undo
                        }
                        K::Comma if modifiers.ctrl && !modifiers.shift => Key::Settings,
                        K::N if modifiers.ctrl && !modifiers.shift => Key::New,
                        _ if modifiers.ctrl => return true,
                        K::ArrowUp if in_list => Key::Up,
                        K::ArrowDown if in_list => Key::Down,
                        K::F2 if in_list => Key::Rename,
                        K::Tab if modifiers.shift => Key::BackTab,
                        K::Tab => Key::Tab,
                        K::Enter => Key::Enter,
                        K::Escape => Key::Escape,
                        K::Space if self.list.focus() != &Control::Name => Key::Space,
                        _ => return true,
                    };
                    if !ime && (!repeat || matches!(action, Key::Up | Key::Down)) {
                        self.show_focus = true;
                        self.keys.push(action);
                    }
                    return false;
                }
                _ => {}
            }
            true
        });
    }

    pub fn show(&mut self, ui: &mut Ui) {
        let ctx = ui.ctx().clone();
        let a = self
            .list
            .appearance(ctx.system_theme() == Some(egui::Theme::Dark), false);
        let screen = self.list.screen();
        let modal = screen.editing() || screen == Screen::Discard;
        let mut click = None;
        let mut input_focused = false;
        let mut selected = None;
        let mut paint = Paint {
            emblem: self.emblem(&ctx, a),
            list: &self.list,
            a,
            restore: self.restore_focus,
            show_focus: self.show_focus,
            click: &mut click,
            selected: &mut selected,
        };
        ui.style_mut().visuals.override_text_color = Some(color(a.ink));
        ui.style_mut().animation_time = a.soft_ms as f32 / 1000.0;
        ui.spacing_mut().item_spacing = vec2(10.0, 8.0);
        Frame::new()
            .fill(color(a.rail))
            .inner_margin(Margin::symmetric(20, 14))
            .show(ui, |ui| {
                ui.set_min_size(ui.available_size());
                if modal {
                    ui.disable();
                }
                paint.home(ui);
            });

        if modal {
            let response = egui::Modal::new(Id::unique("editor"))
                .frame(card(a))
                .backdrop_color(Color32::from_black_alpha(92))
                .show(&ctx, |ui| {
                    ui.set_width(360.0);
                    ui.style_mut().visuals.override_text_color = Some(color(a.ink));
                    ui.spacing_mut().item_spacing = vec2(10.0, 10.0);
                    if screen == Screen::Discard {
                        title(ui, a, "放弃未保存的修改？");
                        ui.colored_label(color(a.muted), "关闭后会丢失刚才的输入。");
                        ui.add_space(8.0);
                        // A full-height child would inherit the previous editor's cached height.
                        ui.allocate_ui_with_layout(
                            vec2(ui.available_width(), a.button as f32),
                            Layout::right_to_left(Align::Center),
                            |ui| {
                                paint.button(ui, "放弃修改", Control::Discard);
                                paint.button(ui, "继续编辑", Control::Keep);
                            },
                        );
                    } else {
                        input_focused = paint.editor(ui, &mut self.input);
                    }
                });
            ctx.accesskit_node_builder(response.response.id, |node| {
                node.set_role(accesskit::Role::Dialog);
                node.set_label(match screen {
                    Screen::Edit => "编辑事项",
                    Screen::Discard => "放弃未保存的修改？",
                    _ => "添加事项",
                });
                node.set_modal();
            });
            if response.backdrop_response.clicked() {
                self.keys.push(Key::Escape);
            }
        }

        self.restore_focus = false;
        if let Some(focus) = selected {
            self.list.focus = focus;
        }
        if screen.editing() && !self.list.composing() && self.input != self.list.draft() {
            self.list.input(&self.input);
        }
        if ctx.input(|i| i.viewport().close_requested()) && modal {
            ctx.send_viewport_cmd(ViewportCommand::CancelClose);
            if screen.editing() {
                self.keys.push(Key::Escape);
            }
            self.exiting = true;
        }
        let before = self.list.focus().clone();
        let save = click == Some(Control::Save)
            || (self.keys.contains(&Key::Enter) && matches!(before, Control::Name | Control::Save))
            || (self.keys.contains(&Key::Space) && before == Control::Save);
        let acted = click.is_some() || !self.keys.is_empty();
        let rename = self.keys.contains(&Key::Rename);
        if let Some(control) = click {
            self.list.activate(control);
        }
        for key in self.keys.drain(..) {
            self.list.key(key);
        }
        let after = self.list.screen();
        if self.exiting && after == Screen::List {
            self.exiting = false;
            ctx.send_viewport_cmd(ViewportCommand::Close);
        }
        if screen == Screen::Discard && after.editing() {
            self.exiting = false;
        }
        if screen.editing() && after == Screen::List && save {
            self.saves += 1;
        }
        if after == Screen::Settings && after != screen {
            self.settings_opens += 1;
        }
        if after != screen {
            self.input = self.list.draft().to_owned();
            if screen == Screen::List && after.editing() {
                // Don't share the previous item's undo stack. Returning from Discard retains it.
                let mut state = egui::text_edit::TextEditState::default();
                if rename && after == Screen::Edit {
                    use egui::text::{CCursor, CCursorRange};
                    state.cursor.set_char_range(Some(CCursorRange::two(
                        CCursor::new(0),
                        CCursor::new(self.input.chars().count()),
                    )));
                }
                state.store(&ctx, Id::unique("item-name"));
            }
        }
        let input_selected =
            after.editing() && ctx.memory(|m| m.has_focus(Id::unique("item-name")));
        let window_focused = ctx.input(|i| i.focused);
        // A new Modal starts with an invisible sizing pass, in which egui
        // suppresses keyboard focus. Keep the request until the visible frame.
        if acted || (after.editing() && self.list.focus() == &Control::Name && !input_selected) {
            self.restore_focus = true;
            ctx.request_repaint();
        }
        self.report(
            input_focused && after.editing(),
            input_selected,
            window_focused,
            a,
        );
    }

    fn report(
        &mut self,
        input_focused: bool,
        input_selected: bool,
        window_focused: bool,
        a: Appearance,
    ) {
        let Some(dir) = &self.probe else { return };
        let focus = match self.list.focus() {
            Control::Edit(_) => "edit".into(),
            Control::Toggle(_) => "toggle".into(),
            Control::Delete(_) => "delete".into(),
            other => format!("{other:?}").to_lowercase(),
        };
        let state = serde_json::json!({
            "screen": format!("{:?}", self.list.screen()).to_lowercase(),
            "focus": focus, "input_focused": input_focused,
            "input_selected": input_selected, "window_focused": window_focused,
            "composing": self.list.composing(), "items": self.list.items().len(),
            "saves": self.saves, "settings_opens": self.settings_opens,
            "error": self.list.error().is_some(), "theme": a.theme,
        });
        if state != self.last_report
            && let Ok(mut file) = tempfile::NamedTempFile::new_in(dir)
            && serde_json::to_writer(&mut file, &state).is_ok()
            && file.persist(dir.join("progress.json")).is_ok()
        {
            self.last_report = state;
        }
    }
}

struct Paint<'a> {
    list: &'a Workspace,
    emblem: egui::TextureId,
    a: Appearance,
    restore: bool,
    show_focus: bool,
    click: &'a mut Option<Control>,
    selected: &'a mut Option<Control>,
}

impl Paint<'_> {
    fn button(&mut self, ui: &mut Ui, label: &str, id: Control) {
        let a = self.a;
        let primary = matches!(id, Control::Add | Control::Save | Control::Discard);
        let icon = matches!(
            id,
            Control::Add | Control::Settings | Control::Back | Control::Undo
        );
        let accent = color(if id == Control::Discard {
            a.negative
        } else {
            a.accent
        });
        let font = FontId::proportional(a.body as f32);
        let text = ui
            .painter()
            .layout_no_wrap(label.to_owned(), font, Color32::PLACEHOLDER);
        let lead = if icon { 22.0 } else { 0.0 };
        let width = (text.size().x + lead + 26.0).max(64.0);
        let (rect, response) = ui.allocate_exact_size(vec2(width, a.button as f32), Sense::click());
        response
            .widget_info(|| WidgetInfo::labeled(accesskit::Role::Button, ui.is_enabled(), label));
        let pressed = response.is_pointer_button_down_on();
        let hot = response.hovered() || pressed;
        let ink = color(if primary {
            a.on_accent
        } else if id == Control::Undo || hot {
            a.accent
        } else {
            a.ink
        });
        let p = ui.painter();
        let radius = a.control_radius as u8;
        if primary {
            let t = if pressed {
                0.18
            } else if hot {
                0.09
            } else {
                0.0
            };
            p.rect_filled(rect, radius, accent.lerp_to_gamma(color(a.ink), t));
        } else if hot {
            p.rect_filled(
                rect,
                radius,
                color(if pressed { a.fill } else { a.hovered }),
            );
        } else if !icon {
            p.rect_filled(rect, radius, color(a.fill));
        }
        let start = rect.center() - vec2((text.size().x + lead) * 0.5, 0.0);
        if icon {
            symbols::action(p, start + vec2(7.0, 0.0), &id, ink);
        }
        p.galley_with_override_text_color(start + vec2(lead, -text.size().y * 0.5), text, ink);
        let hint = match id {
            Control::Add => Some("添加事项    Ctrl+N"),
            Control::Settings => Some("打开设置    Ctrl+,"),
            Control::Undo => Some("撤销上次删除    Ctrl+Z"),
            Control::Back => Some("返回清单    Esc"),
            _ => None,
        };
        self.action(ui, &response, id);
        if let Some(hint) = hint {
            response.on_hover_text(hint);
        }
    }

    fn action(&mut self, ui: &Ui, response: &Response, id: Control) {
        let a = self.a;
        if self.restore && self.list.focus() == &id && response.enabled() {
            response.request_focus();
            if matches!(
                id,
                Control::Toggle(_) | Control::Edit(_) | Control::Delete(_)
            ) {
                response.scroll_to_me(None);
            }
        }
        if response.hovered() {
            ui.ctx().set_cursor_icon(egui::CursorIcon::PointingHand);
        }
        if self.show_focus && response.has_focus() {
            ui.painter().rect_stroke(
                response.rect.expand(2.0),
                a.control_radius as u8,
                Stroke::new(1.5, color(a.accent)),
                egui::StrokeKind::Outside,
            );
        }
        if !self.restore && response.has_focus() {
            *self.selected = Some(id.clone());
        }
        if response.clicked() {
            *self.click = Some(id);
        }
    }

    fn appearance(&mut self, ui: &mut Ui) {
        let a = self.a;
        ui.horizontal(|ui| {
            title(ui, a, "外观");
            ui.with_layout(Layout::right_to_left(Align::Center), |ui| {
                ui.colored_label(color(a.muted), "明暗跟随系统");
            });
        });
        ui.add_space(4.0);
        let width = (ui.available_width() - ui.spacing().item_spacing.x) * 0.5;
        ui.horizontal(|ui| {
            self.preset(
                ui,
                width,
                crate::Preset::Sunset,
                "落日 · 标准",
                Control::Sunset,
            );
            self.preset(
                ui,
                width,
                crate::Preset::Ocean,
                "海洋 · 紧凑",
                Control::Ocean,
            );
        });
    }

    fn preset(&mut self, ui: &mut Ui, width: f32, preset: crate::Preset, label: &str, id: Control) {
        let sample = preset.resolve(self.a.dark, false);
        let active = sample.theme == self.a.theme;
        let (rect, response) = ui.allocate_exact_size(vec2(width, 140.0), Sense::click());
        response.widget_info(|| {
            WidgetInfo::selected(accesskit::Role::RadioButton, ui.is_enabled(), active, label)
        });
        let p = ui.painter();
        let accent = color(sample.accent);
        let border = if active || response.hovered() {
            accent
        } else {
            color(self.a.stroke)
        };
        p.rect_filled(
            rect,
            sample.control_radius as u8,
            color(if active { sample.wash } else { sample.rail }),
        );
        p.rect_stroke(
            rect,
            sample.control_radius as u8,
            (if active { 1.5 } else { 1.0 }, border),
            egui::StrokeKind::Inside,
        );

        // A miniature list uses the sampled row heights, not the active preset's density.
        let preview = Rect::from_min_max(rect.min + vec2(14.0, 14.0), rect.max - vec2(14.0, 46.0));
        p.rect_filled(preview, 7, color(sample.elevated));
        let step = sample.row as f32 * 0.42;
        for (i, width) in [0.55, 0.82, 0.40, 0.66].iter().enumerate() {
            let y = preview.top() + 17.0 + i as f32 * step;
            if y > preview.bottom() - 10.0 {
                break;
            }
            let center = pos2(preview.left() + 16.0, y);
            let ink = if i == 0 { accent } else { color(sample.field) };
            if i == 0 {
                p.circle_filled(center, 4.0, ink);
            } else {
                p.circle_stroke(center, 3.5, (1.0, ink));
            }
            let start = center + vec2(12.0, 0.0);
            p.line_segment(
                [start, start + vec2((preview.width() - 42.0) * width, 0.0)],
                (4.0, ink),
            );
        }

        let mid = rect.bottom() - 23.0;
        p.text(
            pos2(rect.left() + 16.0, mid),
            egui::Align2::LEFT_CENTER,
            label,
            FontId::proportional(sample.body as f32),
            color(if active { sample.accent } else { self.a.ink }),
        );
        mark(
            p,
            pos2(rect.right() - 23.0, mid),
            sample,
            active,
            response.hovered(),
        );
        self.action(ui, &response, id);
    }

    fn home(&mut self, ui: &mut Ui) {
        let a = self.a;
        let settings = self.list.screen() == Screen::Settings;
        // Horizontal layouts place the leading label before they see the taller button.
        ui.spacing_mut().interact_size.y = a.button as f32;
        ui.horizontal(|ui| {
            ui.image((self.emblem, vec2(26.0, 26.0)));
            title(ui, a, "拾光");
            ui.with_layout(Layout::right_to_left(Align::Center), |ui| {
                if settings {
                    self.button(ui, "返回", Control::Back);
                } else {
                    self.button(ui, "设置", Control::Settings);
                    // Keep the undo action in the existing toolbar so the list stays put.
                    if self.list.undo_count() > 0 {
                        ui.add_space(6.0);
                        self.button(ui, "撤销", Control::Undo);
                        ui.colored_label(
                            color(a.muted),
                            format!("已删除 {} 条事项", self.list.undo_count()),
                        );
                    }
                }
            });
        });
        ui.add_space(4.0);
        card(a).show(ui, |ui| {
            ui.set_width(ui.available_width());
            if settings {
                self.appearance(ui);
            } else {
                let items = self.list.items();
                let done = items.iter().filter(|i| i.done).count();
                ui.horizontal(|ui| {
                    let (icon, _) = ui.allocate_exact_size(vec2(18.0, 18.0), Sense::hover());
                    symbols::checklist(ui.painter(), icon.center(), color(a.accent));
                    title(ui, a, "清单");
                    ui.with_layout(Layout::right_to_left(Align::Center), |ui| {
                        self.button(ui, "添加", Control::Add);
                        ui.colored_label(
                            color(a.muted),
                            format!("{} 待办　·　{} 已完成", items.len() - done, done),
                        );
                    });
                });
                rule(ui, a);
                if self.list.screen() == Screen::List
                    && let Some(error) = self.list.error()
                {
                    ui.colored_label(color(a.negative), error);
                }
                if items.is_empty() {
                    let h = ui.available_height().clamp(120.0, 232.0);
                    let (empty, _) =
                        ui.allocate_exact_size(vec2(ui.available_width(), h), Sense::hover());
                    let center = empty.center() - vec2(0.0, 24.0);
                    let p = ui.painter();
                    p.circle_filled(center, 23.0, color(a.wash));
                    symbols::checklist(p, center, color(a.accent));
                    p.text(
                        center + vec2(0.0, 48.0),
                        egui::Align2::CENTER_CENTER,
                        "清单还是空的",
                        FontId::proportional(a.heading as f32),
                        color(a.ink),
                    );
                    p.text(
                        center + vec2(0.0, 75.0),
                        egui::Align2::CENTER_CENTER,
                        "点击「添加」或按 Ctrl+N，记下第一件事",
                        FontId::proportional(a.caption as f32),
                        color(a.muted),
                    );
                } else {
                    ui.spacing_mut().scroll.fade.strength = 0.0;
                    ScrollArea::vertical()
                        .id_salt("items")
                        .auto_shrink([false, true])
                        .show(ui, |ui| {
                            ui.spacing_mut().item_spacing.y = 0.0;
                            for (i, item) in items.iter().enumerate() {
                                self.item(ui, item, i + 1 < items.len());
                            }
                        });
                }
            }
            if self.list.screen() == Screen::Settings
                && let Some(error) = self.list.error()
            {
                ui.colored_label(color(a.negative), error);
            }
        });
    }

    fn item(&mut self, ui: &mut Ui, item: &Item, divider: bool) {
        let a = self.a;
        let (rect, _) =
            ui.allocate_exact_size(vec2(ui.available_width(), a.row as f32), Sense::hover());
        let id = ui.scope_id().with(&item.id);
        let mid = rect.center().y;
        let remove = Rect::from_center_size(pos2(rect.right() - 25.0, mid), vec2(32.0, 32.0));
        let edit = remove.translate(vec2(-36.0, 0.0));
        let toggle = Rect::from_min_max(
            rect.min + vec2(6.0, 4.0),
            pos2(edit.left() - 4.0, rect.bottom() - 4.0),
        );
        let check = ui.interact(toggle, id.with("toggle"), Sense::click());
        check.widget_info(|| {
            WidgetInfo::selected(
                accesskit::Role::CheckBox,
                ui.is_enabled(),
                item.done,
                &item.title,
            )
        });
        let rename = ui.interact(edit, id.with("edit"), Sense::click());
        rename.widget_info(|| {
            WidgetInfo::labeled(
                accesskit::Role::Button,
                ui.is_enabled(),
                format!("编辑 {}", item.title),
            )
        });
        let delete = ui.interact(remove, id.with("delete"), Sense::click());
        delete.widget_info(|| {
            WidgetInfo::labeled(
                accesskit::Role::Button,
                ui.is_enabled(),
                format!("删除 {}", item.title),
            )
        });
        let edit_id = Control::Edit(item.id.clone());
        let delete_id = Control::Delete(item.id.clone());
        if ui.is_rect_visible(rect) {
            let p = ui.painter();
            if divider {
                p.hline(
                    rect.left() + 44.0..=rect.right() - 8.0,
                    rect.bottom(),
                    (1.0, color(a.separator)),
                );
            }
            if check.hovered() || rename.hovered() || delete.hovered() {
                p.rect_filled(
                    rect.shrink2(vec2(0.0, 2.0)),
                    a.control_radius as u8,
                    color(a.hovered),
                );
            }
            for response in [&rename, &delete] {
                if response.hovered() || response.is_pointer_button_down_on() {
                    let bg = if response.is_pointer_button_down_on() {
                        a.fill
                    } else {
                        a.elevated
                    };
                    p.rect_filled(response.rect, a.control_radius as u8, color(bg));
                }
            }
            let tick = pos2(rect.left() + 25.0, mid);
            mark(p, tick, a, item.done, check.hovered());
            let ink = color(if item.done { a.muted } else { a.ink });
            let text_rect = Rect::from_min_max(pos2(rect.left() + 44.0, toggle.top()), toggle.max);
            let mut job = egui::text::LayoutJob::simple_singleline(
                item.title.clone(),
                FontId::proportional(a.body as f32),
                ink,
            );
            job.wrap = egui::text::TextWrapping::truncate_at_width(text_rect.width());
            let text = p.layout_job(job);
            if text.elided {
                check.clone().on_hover_text(&item.title);
            }
            if item.done {
                p.line_segment(
                    [
                        text_rect.left_center(),
                        text_rect.left_center() + vec2(text.size().x, 0.0),
                    ],
                    (1.0, ink),
                );
            }
            let position = text_rect.left_center() - vec2(0.0, text.size().y * 0.5);
            p.galley(position, text, ink);
            symbols::action(
                p,
                edit.center(),
                &edit_id,
                color(if rename.hovered() { a.accent } else { a.muted }),
            );
            symbols::action(
                p,
                remove.center(),
                &delete_id,
                color(if delete.hovered() {
                    a.negative
                } else {
                    a.muted
                }),
            );
        }
        self.action(ui, &check, Control::Toggle(item.id.clone()));
        self.action(ui, &rename, edit_id);
        self.action(ui, &delete, delete_id);
        rename.on_hover_text("编辑    F2");
        delete.on_hover_text("删除");
    }

    fn editor(&mut self, ui: &mut Ui, input: &mut String) -> bool {
        let a = self.a;
        let editing = self.list.screen() == Screen::Edit;
        title(
            ui,
            a,
            if editing {
                "编辑事项"
            } else {
                "添加事项"
            },
        );
        ui.add_space(4.0);
        ui.label("事项名称");
        ui.visuals_mut().selection.bg_fill = color(a.accent).gamma_multiply(0.32);
        ui.visuals_mut().text_cursor.stroke.color = color(a.accent);
        let id = Id::unique("item-name");
        if self.restore && self.list.focus() == &Control::Name {
            ui.memory_mut(|m| m.request_focus(id));
        }
        let error = self.list.error();
        let outline = if error.is_some() {
            a.negative
        } else if ui.input(|i| i.focused) && ui.memory(|m| m.has_focus(id)) {
            a.accent
        } else {
            a.field
        };
        // A single frame keeps fill and outline on the same curve in every state.
        let field = Frame::new()
            .inner_margin(Margin::symmetric(9, 7))
            .corner_radius(a.control_radius as u8)
            .fill(color(a.base))
            .stroke(Stroke::new(1.5, color(outline)));
        let response = ui.add(
            TextEdit::singleline(input)
                .id(id)
                .return_key(None)
                .desired_width(f32::INFINITY)
                .frame(field)
                .text_color(color(a.ink))
                .hint_text("输入事项名称"),
        );
        let focused = response.has_focus();
        if focused && !self.restore {
            *self.selected = Some(Control::Name);
        }
        ui.ctx().accesskit_node_builder(id, |node| {
            node.set_label("事项名称");
            if let Some(err) = error {
                node.set_invalid(accesskit::Invalid::True);
                node.set_description(err);
            }
        });
        ui.colored_label(color(a.negative), error.unwrap_or(" "));
        ui.allocate_ui_with_layout(
            vec2(ui.available_width(), a.button as f32),
            Layout::right_to_left(Align::Center),
            |ui| {
                self.button(ui, if editing { "保存" } else { "添加" }, Control::Save);
                self.button(ui, "取消", Control::Cancel);
            },
        );
        focused
    }
}
