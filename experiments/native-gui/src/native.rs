use crate::{Appearance, Control, Item, Key, Screen, Workspace};
use eframe::egui::{
    self, Align, Button, Color32, Event, FontId, Frame, Id, ImeEvent, Layout, Margin, RawInput,
    Rect, Response, RichText, ScrollArea, Sense, Stroke, TextEdit, Ui, ViewportCommand, WidgetInfo,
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
            exiting: false,
            probe: probe.then(|| profile.to_owned()),
            last_report: serde_json::Value::Null,
            saves: 0,
            settings_opens: 0,
        })
    }

    /// Route dialog shortcuts once, before egui also interprets Enter/Space as clicks.
    /// Leave all text, selection, clipboard and IME events to TextEdit.
    pub fn prepare_input(&mut self, input: &mut RawInput) {
        use egui::Key as K;
        let mut ime = self.list.composing();
        input.events.retain(|event| {
            match event {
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
                        K::Tab if modifiers.shift => Key::BackTab,
                        K::Tab => Key::Tab,
                        K::Enter => Key::Enter,
                        K::Escape => Key::Escape,
                        K::Space if self.list.focus() != &Control::Name => Key::Space,
                        _ => return true,
                    };
                    if !ime && !repeat {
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
            list: &self.list,
            a,
            restore: self.restore_focus,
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
                        ui.with_layout(Layout::right_to_left(Align::Center), |ui| {
                            paint.button(ui, "放弃修改", Control::Discard);
                            paint.button(ui, "继续编辑", Control::Keep);
                        });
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
    a: Appearance,
    restore: bool,
    click: &'a mut Option<Control>,
    selected: &'a mut Option<Control>,
}

impl Paint<'_> {
    fn button(&mut self, ui: &mut Ui, label: &str, id: Control) {
        let a = self.a;
        let primary = matches!(id, Control::Add | Control::Save | Control::Discard);
        let selected = matches!(
            (&id, a.theme),
            (Control::Sunset, "sunset") | (Control::Ocean, "ocean")
        );
        let accent = if id == Control::Discard {
            a.negative
        } else {
            a.accent
        };
        let fill = if primary {
            accent
        } else if selected {
            a.wash
        } else {
            a.elevated
        };
        let text = if primary {
            a.on_accent
        } else if selected {
            a.accent
        } else {
            a.ink
        };
        let stroke = if primary || selected {
            accent
        } else {
            a.stroke
        };
        let response = ui.add(
            Button::new(RichText::new(label).size(a.body as f32).color(color(text)))
                .min_size(vec2(64.0, a.button as f32))
                .corner_radius(a.control_radius as u8)
                .fill(color(fill))
                .stroke((1.0, color(stroke))),
        );
        ui.ctx()
            .accesskit_node_builder(response.id, |node| node.set_label(label));
        self.action(ui, &response, id);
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
        if response.has_focus() {
            ui.painter().rect_stroke(
                response.rect.expand(2.0),
                a.control_radius as u8,
                Stroke::new(1.5, color(a.accent)),
                egui::StrokeKind::Outside,
            );
            if !self.restore {
                *self.selected = Some(id.clone());
            }
        }
        if response.clicked() {
            *self.click = Some(id);
        }
    }

    fn home(&mut self, ui: &mut Ui) {
        let a = self.a;
        let settings = self.list.screen() == Screen::Settings;
        // Horizontal layouts place the leading label before they see the taller button.
        ui.spacing_mut().interact_size.y = a.button as f32;
        ui.horizontal(|ui| {
            title(ui, a, "拾光");
            ui.with_layout(Layout::right_to_left(Align::Center), |ui| {
                if settings {
                    self.button(ui, "返回", Control::Back);
                } else {
                    self.button(ui, "设置", Control::Settings);
                }
            });
        });
        ui.add_space(4.0);
        card(a).show(ui, |ui| {
            ui.set_width(ui.available_width());
            if settings {
                title(ui, a, "外观");
                ui.colored_label(color(a.muted), "显示模式跟随系统");
                ui.horizontal(|ui| {
                    self.button(ui, "落日 · 标准", Control::Sunset);
                    self.button(ui, "海洋 · 紧凑", Control::Ocean);
                });
            } else {
                let items = self.list.items();
                let done = items.iter().filter(|i| i.done).count();
                ui.horizontal(|ui| {
                    title(ui, a, "清单");
                    ui.with_layout(Layout::right_to_left(Align::Center), |ui| {
                        self.button(ui, "添加", Control::Add);
                        ui.colored_label(
                            color(a.muted),
                            format!("{} 待办　·　{} 已完成", items.len() - done, done),
                        );
                    });
                });
                ui.add_space(6.0);
                if self.list.undo_count() > 0 {
                    ui.horizontal(|ui| {
                        ui.colored_label(
                            color(a.muted),
                            format!("已删除 {} 条事项", self.list.undo_count()),
                        );
                        self.button(ui, "撤销", Control::Undo);
                    });
                }
                if self.list.screen() == Screen::List
                    && let Some(error) = self.list.error()
                {
                    ui.colored_label(color(a.negative), error);
                }
                if items.is_empty() {
                    ui.allocate_ui_with_layout(
                        vec2(ui.available_width(), 160.0),
                        Layout::centered_and_justified(egui::Direction::LeftToRight),
                        |ui| {
                            ui.colored_label(color(a.muted), "添加第一条事项");
                        },
                    );
                } else {
                    ScrollArea::vertical()
                        .id_salt("items")
                        .auto_shrink([false, true])
                        .show(ui, |ui| {
                            for item in items {
                                self.item(ui, item);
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

    fn item(&mut self, ui: &mut Ui, item: &Item) {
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
        if ui.is_rect_visible(rect) {
            let p = ui.painter();
            p.rect_filled(rect, a.control_radius as u8, color(a.base));
            p.rect_stroke(
                rect,
                a.control_radius as u8,
                (1.0, color(a.stroke)),
                egui::StrokeKind::Inside,
            );
            for response in [&check, &rename, &delete] {
                if response.hovered() || response.is_pointer_button_down_on() {
                    let bg = if response.is_pointer_button_down_on() {
                        a.fill
                    } else {
                        a.hovered
                    };
                    p.rect_filled(response.rect, a.control_radius as u8, color(bg));
                }
            }
            let tick = pos2(rect.left() + 25.0, mid);
            let mark = Stroke::new(
                1.35,
                color(if item.done || check.hovered() {
                    a.accent
                } else {
                    a.muted
                }),
            );
            p.circle_stroke(tick, 7.5, mark);
            if item.done {
                p.line_segment([tick + vec2(-3.0, 0.0), tick + vec2(-0.5, 2.2)], mark);
                p.line_segment([tick + vec2(-0.5, 2.2), tick + vec2(3.5, -2.2)], mark);
            }
            let ink = color(if item.done { a.muted } else { a.ink });
            let text_rect = Rect::from_min_max(pos2(rect.left() + 44.0, toggle.top()), toggle.max);
            let bounds = p.with_clip_rect(text_rect.intersect(ui.clip_rect())).text(
                text_rect.left_center(),
                egui::Align2::LEFT_CENTER,
                &item.title,
                FontId::proportional(a.body as f32),
                ink,
            );
            if item.done {
                p.line_segment(
                    [
                        text_rect.left_center(),
                        pos2(bounds.right().min(text_rect.right()), mid),
                    ],
                    (1.0, ink),
                );
            }
            let pen = Stroke::new(
                1.35,
                color(if rename.hovered() { a.accent } else { a.muted }),
            );
            let point = edit.center();
            p.line_segment([point + vec2(-5.0, 4.0), point + vec2(4.0, -5.0)], pen);
            p.line_segment([point + vec2(-3.0, 6.0), point + vec2(6.0, -3.0)], pen);
            p.line_segment([point + vec2(4.0, -5.0), point + vec2(6.0, -3.0)], pen);
            p.line_segment([point + vec2(-5.0, 4.0), point + vec2(-5.0, 6.0)], pen);
            p.line_segment([point + vec2(-5.0, 6.0), point + vec2(-3.0, 6.0)], pen);
            let bin = remove.center();
            let line = Stroke::new(
                1.25,
                color(if delete.hovered() {
                    a.negative
                } else {
                    a.muted
                }),
            );
            p.rect_stroke(
                Rect::from_center_size(bin + vec2(0.0, 1.0), vec2(9.0, 11.0)),
                2,
                line,
                egui::StrokeKind::Middle,
            );
            p.line_segment([bin + vec2(-6.5, -4.5), bin + vec2(6.5, -4.5)], line);
            p.line_segment([bin + vec2(-2.0, -6.5), bin + vec2(2.0, -6.5)], line);
            for x in [-1.5, 1.5] {
                p.line_segment([bin + vec2(x, -2.0), bin + vec2(x, 4.0)], line);
            }
        }
        self.action(ui, &check, Control::Toggle(item.id.clone()));
        self.action(ui, &rename, Control::Edit(item.id.clone()));
        self.action(ui, &delete, Control::Delete(item.id.clone()));
        rename.on_hover_text("编辑");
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
        ui.with_layout(Layout::right_to_left(Align::Center), |ui| {
            self.button(ui, if editing { "保存" } else { "添加" }, Control::Save);
            self.button(ui, "取消", Control::Cancel);
        });
        focused
    }
}
