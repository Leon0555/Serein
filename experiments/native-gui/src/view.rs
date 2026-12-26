use super::{App, Message};
use iced::{
    Border, Center, Color, Element, Fill, Font, Shadow, Theme, Vector, font,
    widget::{
        button, center, column, container, mouse_area, opaque, row, scrollable, space, stack, text,
        text_input,
    },
};
use serein_native_lab::{Appearance, Control, Screen};

fn color(value: u32) -> Color {
    let [r, g, b, a] = value.to_be_bytes();
    Color::from_rgba8(r, g, b, f32::from(a) / 255.0)
}

fn heading(label: &str, a: Appearance) -> Element<'_, Message> {
    text(label)
        .size(f32::from(a.heading))
        .color(color(a.ink))
        .font(Font {
            weight: font::Weight::Semibold,
            ..Font::with_name(a.font)
        })
        .into()
}

fn card(a: Appearance) -> container::Style {
    container::Style {
        background: Some(color(a.elevated).into()),
        text_color: Some(color(a.ink)),
        border: Border::default()
            .width(1)
            .color(color(a.stroke))
            .rounded(f32::from(a.card_radius)),
        shadow: a
            .shadow
            .map(|(c, y, blur)| Shadow {
                color: color(c),
                offset: Vector::new(0.0, y.into()),
                blur_radius: blur.into(),
            })
            .unwrap_or_default(),
        ..Default::default()
    }
}

impl App {
    fn action<'a>(&self, a: Appearance, id: Control, label: &'a str) -> Element<'a, Message> {
        let focused = self.list.focus() == &id;
        let primary = matches!(id, Control::Add | Control::Save | Control::Discard);
        let destructive = id == Control::Discard;
        let selected = matches!(
            (&id, a.theme),
            (Control::Sunset, "sunset") | (Control::Ocean, "ocean")
        );
        let b = button(
            text(label)
                .size(f32::from(a.body))
                .align_y(Center)
                .height(Fill),
        )
        .height(f32::from(a.button))
        .padding([0, 14])
        .on_press(Message::Click(id));
        b.style(move |_: &Theme, status| {
            let accent = if destructive { a.negative } else { a.accent };
            let mut bg = if primary {
                color(accent)
            } else if selected {
                color(a.wash)
            } else {
                color(a.elevated)
            };
            if status == button::Status::Hovered {
                bg = if primary {
                    bg.scale_alpha(0.88)
                } else {
                    color(a.hovered)
                };
            } else if status == button::Status::Pressed {
                bg = if primary {
                    bg.scale_alpha(0.75)
                } else {
                    color(a.fill)
                };
            }
            button::Style {
                background: Some(bg.into()),
                text_color: color(if primary {
                    a.on_accent
                } else if selected {
                    a.accent
                } else {
                    a.ink
                }),
                border: Border::default()
                    .rounded(f32::from(a.control_radius))
                    .width(if focused { 2 } else { 1 })
                    .color(color(if focused && primary {
                        a.ink
                    } else if focused || selected || primary {
                        accent
                    } else {
                        a.stroke
                    })),
                ..Default::default()
            }
        })
        .into()
    }

    pub(super) fn view(&self) -> Element<'_, Message> {
        let a = self.list.appearance(self.dark, false);
        let settings = self.list.screen() == Screen::Settings;
        let header = row![
            heading("拾光", a),
            space::horizontal(),
            if settings {
                self.action(a, Control::Back, "返回")
            } else {
                self.action(a, Control::Settings, "设置")
            },
        ]
        .align_y(Center);
        let content = if settings {
            column![
                heading("外观", a),
                text("显示模式跟随系统")
                    .size(f32::from(a.caption))
                    .color(color(a.muted)),
                row![
                    self.action(a, Control::Sunset, "落日 · 标准"),
                    self.action(a, Control::Ocean, "海洋 · 紧凑")
                ]
                .spacing(12),
            ]
            .spacing(14)
        } else {
            let items = self.list.items();
            let done = items.iter().filter(|i| i.done).count();
            let summary = row![
                heading("清单", a),
                space::horizontal(),
                text(format!("{} 待办　·　{} 已完成", items.len() - done, done))
                    .size(f32::from(a.caption))
                    .color(color(a.muted)),
                self.action(a, Control::Add, "＋ 添加"),
            ]
            .align_y(Center)
            .spacing(20);
            let body: Element<'_, Message> = if items.is_empty() {
                center(
                    text("添加第一条事项")
                        .size(f32::from(a.body))
                        .color(color(a.muted)),
                )
                .height(160)
                .into()
            } else {
                let rows = column(items.iter().map(|item| {
                    container(
                        row![
                            text(&item.title)
                                .size(f32::from(a.body))
                                .color(color(if item.done { a.muted } else { a.ink }))
                                .width(Fill),
                            self.action(a, Control::Edit(item.id.clone()), "编辑")
                        ]
                        .spacing(12)
                        .align_y(Center),
                    )
                    .padding([0, 14])
                    .center_y(f32::from(a.row))
                    .width(Fill)
                    .style(move |_| container::Style {
                        background: Some(color(a.base).into()),
                        border: Border::default()
                            .width(1)
                            .rounded(f32::from(a.control_radius))
                            .color(color(a.stroke)),
                        ..Default::default()
                    })
                    .into()
                }))
                .spacing(8);
                scrollable(rows).id("items").spacing(6).into()
            };
            column![summary, body].spacing(14)
        };
        let mut content = content.width(Fill);
        if matches!(self.list.screen(), Screen::Settings | Screen::List)
            && let Some(error) = self.list.error()
        {
            content = content.push(
                text(error)
                    .color(color(a.negative))
                    .size(f32::from(a.caption)),
            );
        }
        let panel = container(content)
            .padding(f32::from(a.padding))
            .max_width(680)
            .width(Fill)
            .style(move |_| card(a));
        let base = container(column![header, panel].max_width(680).spacing(12))
            .center_x(Fill)
            .height(Fill)
            .padding([16, 20])
            .style(move |_| container::background(color(a.rail)));
        if !matches!(
            self.list.screen(),
            Screen::Add | Screen::Edit | Screen::Discard
        ) {
            return base.into();
        }
        let confirm = self.list.screen() == Screen::Discard;
        let body = if confirm {
            column![
                heading("放弃未保存的修改？", a),
                text("关闭后会丢失刚才的输入。")
                    .size(f32::from(a.body))
                    .color(color(a.muted)),
                row![
                    space::horizontal(),
                    self.action(a, Control::Keep, "继续编辑"),
                    self.action(a, Control::Discard, "放弃修改")
                ]
                .spacing(10),
            ]
            .spacing(20)
        } else {
            let invalid = self.list.error().is_some();
            // Only the keyboard event route submits. No duplicate on_submit.
            let input = text_input("输入事项名称", self.list.draft())
                .id(super::NAME)
                .on_input(Message::Input)
                .size(f32::from(a.body))
                .line_height(a.line_height)
                .padding([7, 11])
                .style(move |_, status| {
                    let focused = matches!(status, text_input::Status::Focused { .. });
                    text_input::Style {
                        background: color(a.base).into(),
                        border: Border::default()
                            .rounded(f32::from(a.control_radius))
                            .width(if focused { 2 } else { 1 })
                            .color(color(if invalid {
                                a.negative
                            } else if focused {
                                a.accent
                            } else {
                                a.field
                            })),
                        icon: color(a.ink),
                        value: color(a.ink),
                        placeholder: color(a.muted),
                        selection: color(a.wash),
                    }
                });
            column![
                heading(
                    if self.list.screen() == Screen::Edit {
                        "编辑事项"
                    } else {
                        "添加事项"
                    },
                    a
                ),
                column![
                    text("事项名称").size(f32::from(a.body)),
                    input,
                    text(self.list.error().unwrap_or(""))
                        .color(color(a.negative))
                        .size(f32::from(a.caption))
                ]
                .spacing(6),
                row![
                    space::horizontal(),
                    self.action(a, Control::Cancel, "取消"),
                    self.action(
                        a,
                        Control::Save,
                        if self.list.screen() == Screen::Edit {
                            "保存"
                        } else {
                            "添加"
                        }
                    )
                ]
                .spacing(10),
            ]
            .spacing(16)
        };
        let modal = container(body)
            .width(404)
            .padding(24)
            .style(move |_| card(a));
        let backdrop = mouse_area(
            center(opaque(modal))
                .style(|_| container::background(Color::from_rgba8(15, 16, 22, 0.36))),
        )
        .on_press(Message::Key(serein_native_lab::Key::Escape));
        stack![base, opaque(backdrop)].into()
    }
}
