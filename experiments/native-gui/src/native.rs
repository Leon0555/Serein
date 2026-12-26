mod symbols;
use crate::{Appearance, Control, Item, Key, Screen, Workspace};
use serein_native::eframe;
use serein_native::egui::{
    self, Align, Event, FontId, Id, Layout, RawInput, Rect, Response, RichText, Sense, Ui,
    ViewportCommand, WidgetInfo, accesskit, pos2, vec2,
};
use serein_native::ui::{
    self as kit, Button, Icon, Surface, card, color, mark, motion, rule, title,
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
    surface: Surface,
    probe: Option<PathBuf>,
    last_report: serde_json::Value,
    saves: usize,
    settings_opens: usize,
}

impl eframe::App for Desktop {
    fn raw_input_hook(&mut self, _: &egui::Context, input: &mut RawInput) {
        self.prepare_input(input);
    }

    fn clear_color(&self, visuals: &egui::Visuals) -> [f32; 4] {
        color(self.list.appearance(visuals.dark_mode, false).rail).to_normalized_gamma_f32()
    }

    fn ui(&mut self, ui: &mut Ui, frame: &mut eframe::Frame) {
        self.surface.sync(ui, frame, self.list.preferences.theme);
        self.show(ui);
    }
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
            surface: Surface::default(),
            probe: probe.then(|| profile.to_owned()),
            last_report: serde_json::Value::Null,
            saves: 0,
            settings_opens: 0,
        })
    }

    /// Install type roles once before the first layout pass.
    pub fn configure(&self, ctx: &egui::Context) {
        self.surface.install(ctx, self.list.preferences.theme);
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
        let ime = kit::guard_ime(input, self.list.composing());
        self.list.composition(ime.active);
        input.events.retain(|event| {
            match event {
                Event::PointerButton { pressed: true, .. } => self.show_focus = false,
                Event::AccessKitActionRequest(_) => self.show_focus = true,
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
                    if !ime.handling && (!repeat || matches!(action, Key::Up | Key::Down)) {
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
        let a = self.surface.appearance(ui, self.list.preferences.theme);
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
        kit::page(ui, a, modal, |ui| paint.home(ui));

        if modal {
            let name = match screen {
                Screen::Edit => "编辑事项",
                Screen::Discard => "放弃未保存的修改？",
                _ => "添加事项",
            };
            let response = kit::dialog(&ctx, a, Id::unique("editor"), name, |ui| {
                if screen == Screen::Discard {
                    ui.colored_label(color(a.muted), "关闭后会丢失刚才的输入。");
                    ui.add_space(8.0);
                    kit::footer(ui, a, |ui| {
                        paint.button(ui, "放弃修改", Control::Discard);
                        paint.button(ui, "继续编辑", Control::Keep);
                    });
                } else {
                    input_focused = paint.editor(ui, &mut self.input);
                }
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
        let (kind, icon) = match id {
            Control::Add => (Button::Primary, Some(Icon::Plus)),
            Control::Save => (Button::Primary, None),
            Control::Discard => (Button::Danger, None),
            Control::Settings => (Button::Quiet, Some(Icon::Sliders)),
            Control::Back => (Button::Quiet, Some(Icon::Back)),
            Control::Undo => (Button::Accent, Some(Icon::Undo)),
            _ => (Button::Secondary, None),
        };
        let response = kit::button(ui, self.a, label, kind, icon);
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
        if self.show_focus {
            kit::focus_ring(ui, a, response);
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
            ui.image((self.emblem, vec2(23.0, 23.0)));
            title(ui, a, "主题与密度");
            ui.with_layout(Layout::right_to_left(Align::Center), |ui| {
                ui.colored_label(
                    color(a.muted),
                    RichText::new("明暗跟随系统").size(a.caption as f32),
                );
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
        let state = motion::feedback(ui, self.a, response.id, &response);
        let selected = motion::towards(
            ui,
            self.a,
            response.id.with("selected"),
            f32::from(active),
            1.0,
        );
        let border = color(self.a.stroke).lerp_to_gamma(accent, selected.max(state.hot));
        p.rect_filled(
            rect,
            sample.control_radius as u8,
            color(sample.rail).lerp_to_gamma(color(sample.wash), selected.max(0.25 * state.down)),
        );
        p.rect_stroke(
            rect,
            sample.control_radius as u8,
            (1.0 + 0.5 * selected, border),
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
            color(self.a.ink).lerp_to_gamma(accent, selected),
        );
        mark(
            p,
            pos2(rect.right() - 23.0, mid),
            sample,
            selected,
            state.hot,
        );
        self.action(ui, &response, id);
    }

    fn home(&mut self, ui: &mut Ui) {
        let a = self.a;
        let settings = self.list.screen() == Screen::Settings;
        kit::header(ui, a, if settings { "外观" } else { "清单" }, |ui| {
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
                        RichText::new(format!("已删除 {} 条事项", self.list.undo_count()))
                            .size(a.caption as f32),
                    );
                }
            }
        });
        card(a).show(ui, |ui| {
            ui.set_width(ui.available_width());
            if settings {
                self.appearance(ui);
            } else {
                let items = self.list.items();
                let done = items.iter().filter(|i| i.done).count();
                ui.horizontal(|ui| {
                    // Align the meter and count with the checks and text beneath them.
                    ui.add_space(16.0);
                    let (icon, _) = ui.allocate_exact_size(vec2(18.0, 18.0), Sense::hover());
                    symbols::progress(
                        ui.painter(),
                        icon.center(),
                        a,
                        motion::towards(
                            ui,
                            a,
                            ui.scope_id().with("completed-fraction"),
                            done as f32 / items.len().max(1) as f32,
                            1.0,
                        ),
                    );
                    ui.label(
                        RichText::new(format!("{} 待办　·　{} 已完成", items.len() - done, done))
                            .size(a.caption as f32)
                            .color(color(a.muted)),
                    );
                    ui.with_layout(Layout::right_to_left(Align::Center), |ui| {
                        self.button(ui, "添加", Control::Add);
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
                        egui::TextStyle::Heading.resolve(ui.style()),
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
                    kit::list(ui, a, "items", |ui| {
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
        let row = kit::Row {
            label: &item.title,
            selection: kit::Selection::Check { checked: item.done },
            divider,
        };
        let (check, [rename, delete]) = row.show(
            ui,
            self.a,
            &item.id,
            [
                kit::RowAction {
                    label: "编辑",
                    icon: Icon::Pencil,
                    danger: false,
                },
                kit::RowAction {
                    label: "删除",
                    icon: Icon::Trash,
                    danger: true,
                },
            ],
        );
        self.action(ui, &check, Control::Toggle(item.id.clone()));
        self.action(ui, &rename, Control::Edit(item.id.clone()));
        self.action(ui, &delete, Control::Delete(item.id.clone()));
        rename.on_hover_text("编辑    F2");
        delete.on_hover_text("删除");
    }

    fn editor(&mut self, ui: &mut Ui, input: &mut String) -> bool {
        let a = self.a;
        let editing = self.list.screen() == Screen::Edit;
        ui.add_space(4.0);
        let id = Id::unique("item-name");
        if self.restore && self.list.focus() == &Control::Name {
            ui.memory_mut(|m| m.request_focus(id));
        }
        let field = kit::Field {
            id,
            label: "事项名称",
            hint: "输入事项名称",
            error: self.list.error(),
        };
        let focused = field.show(ui, a, input).has_focus();
        if focused && !self.restore {
            *self.selected = Some(Control::Name);
        }
        kit::footer(ui, a, |ui| {
            self.button(ui, if editing { "保存" } else { "添加" }, Control::Save);
            self.button(ui, "取消", Control::Cancel);
        });
        focused
    }
}
