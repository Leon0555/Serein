#![cfg_attr(all(windows, not(debug_assertions)), windows_subsystem = "windows")]

mod view;

use iced::advanced::input_method;
use iced::widget::operation;
use iced::{Event, Font, Size, Subscription, Task, Theme, event, keyboard, theme, window};
use serein_native_lab::{Control, Key, Screen, Workspace};
use std::{cell::RefCell, env, path::PathBuf};

const NAME: &str = "item-name";
const TITLE: &str = "拾光 · Serein Native Lab";

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let mut dir = None;
    let mut probe = false;
    let mut args = env::args_os().skip(1);
    while let Some(arg) = args.next() {
        if arg == "--data-dir" {
            dir = Some(PathBuf::from(args.next().ok_or("--data-dir 需要目录")?));
        } else if arg == "--probe" {
            probe = true;
        } else {
            return Err("用法：serein-native-lab [--data-dir 目录] [--probe]".into());
        }
    }
    let dir = dir.unwrap_or(env::current_exe()?.with_file_name("profile"));
    let list = Workspace::open(&dir)?;
    let font = Font::with_name(list.appearance(false, false).font);
    let initial = RefCell::new(Some(App {
        list,
        dark: false,
        input_focused: false,
        probe: probe.then_some(dir),
        saves: 0,
        settings_opens: 0,
        exiting: false,
    }));

    iced::application(
        move || {
            (
                initial.take().expect("single window"),
                iced::system::theme().map(Message::Mode),
            )
        },
        App::update,
        App::view,
    )
    .title(TITLE)
    .window(window::Settings {
        size: Size::new(720.0, 520.0),
        min_size: Some(Size::new(560.0, 400.0)),
        exit_on_close_request: false,
        position: window::Position::Centered,
        ..Default::default()
    })
    .default_font(font)
    .theme(|app: &App| if app.dark { Theme::Dark } else { Theme::Light })
    .subscription(|_| {
        Subscription::batch([
            event::listen_with(events),
            iced::system::theme_changes().map(Message::Mode),
        ])
    })
    .run()?;
    Ok(())
}

struct App {
    list: Workspace,
    dark: bool,
    input_focused: bool,
    probe: Option<PathBuf>,
    saves: usize,
    settings_opens: usize,
    exiting: bool,
}

#[derive(Clone, Debug)]
enum Message {
    Click(Control),
    Input(String),
    Key(Key),
    Composition(bool),
    QueryFocus,
    Focused(bool),
    Mode(theme::Mode),
    Opened,
    Close,
}

fn events(event: Event, status: event::Status, _: window::Id) -> Option<Message> {
    use keyboard::{Key as K, key::Named};
    match event {
        Event::Window(window::Event::Opened { .. }) => Some(Message::Opened),
        Event::Window(window::Event::CloseRequested) => Some(Message::Close),
        Event::Mouse(iced::mouse::Event::ButtonPressed(_)) => Some(Message::QueryFocus),
        // On Windows an IME session spans WM_IME_STARTCOMPOSITION through
        // WM_IME_ENDCOMPOSITION. Empty Preedit precedes Commit. TextInput alone
        // inserts the committed text. Never submit or append it a second time.
        Event::InputMethod(input_method::Event::Opened) => Some(Message::Composition(true)),
        Event::InputMethod(input_method::Event::Preedit(s, _)) if !s.is_empty() => {
            Some(Message::Composition(true))
        }
        Event::InputMethod(input_method::Event::Closed)
        | Event::Window(window::Event::Unfocused) => Some(Message::Composition(false)),
        Event::Keyboard(keyboard::Event::KeyPressed {
            key,
            modifiers,
            repeat: false,
            ..
        }) if !modifiers.alt() && !modifiers.logo() => {
            let key = match key.as_ref() {
                K::Character(",") if modifiers.control() && !modifiers.shift() => Key::Settings,
                K::Character("n" | "N") if modifiers.control() && !modifiers.shift() => Key::New,
                _ if modifiers.control() => return None,
                // TextInput captures Escape when it drops keyboard focus.
                K::Named(Named::Escape) => Key::Escape,
                _ if status == event::Status::Captured => return None,
                K::Named(Named::Tab) if modifiers.shift() => Key::BackTab,
                K::Named(Named::Tab) => Key::Tab,
                K::Named(Named::Enter) => Key::Enter,
                K::Named(Named::Space) => Key::Space,
                _ => return None,
            };
            Some(Message::Key(key))
        }
        _ => None,
    }
}

impl App {
    fn update(&mut self, message: Message) -> Task<Message> {
        let screen = self.list.screen();
        let prior_focus = self.list.focus().clone();
        let count = self.list.items().len();
        match message {
            Message::Opened => {}
            Message::Close if screen.editing() => {
                self.list.activate(Control::Cancel);
                self.exiting = self.list.screen() == Screen::Discard;
                if self.list.screen() == Screen::List {
                    return iced::exit();
                }
            }
            Message::Close if screen == Screen::Discard => self.exiting = true,
            Message::Close => return iced::exit(),
            Message::Click(control) => self.list.activate(control),
            Message::Input(value) => self.list.input(&value),
            Message::Key(key) => self.list.key(key),
            Message::Mode(mode) => self.dark = mode == theme::Mode::Dark,
            Message::Composition(active) => self.list.composition(active),
            Message::QueryFocus if screen.editing() => return Self::query_focus(),
            Message::QueryFocus => return Task::none(),
            Message::Focused(focused) => {
                self.input_focused = focused && screen.editing();
                if self.input_focused {
                    self.list.activate(Control::Name);
                }
                self.report();
                return Task::none();
            }
        }
        let next = self.list.screen();
        if self.exiting && screen == Screen::Discard {
            if next == Screen::List {
                return iced::exit();
            }
            if next.editing() {
                self.exiting = false;
            }
        }
        if next == Screen::Settings && screen != next {
            self.settings_opens += 1;
        }
        if self.list.items().len() > count {
            self.saves += 1;
        }
        if !next.editing() {
            self.input_focused = false;
        }
        self.report();
        if next.editing()
            && (screen != next
                || self.list.focus() != &prior_focus
                || (self.list.focus() == &Control::Name && !self.input_focused))
        {
            let target = if self.list.focus() == &Control::Name {
                NAME
            } else {
                "button"
            };
            return operation::focus(target).chain(Self::query_focus());
        }
        Task::none()
    }

    fn query_focus() -> Task<Message> {
        operation::is_focused(NAME).map(Message::Focused)
    }

    // No names, IDs, draft text, window handles, paths or raw keystrokes.
    fn report(&self) {
        let Some(dir) = &self.probe else { return };
        let state = serde_json::json!({
            "screen": format!("{:?}", self.list.screen()).to_lowercase(),
            "focus": match self.list.focus() {
                Control::Edit(_) => "edit".to_string(),
                Control::Toggle(_) => "toggle".to_string(),
                Control::Delete(_) => "delete".to_string(),
                other => format!("{other:?}").to_lowercase(),
            },
            "input_focused": self.input_focused,
            "composing": self.list.composing(),
            "items": self.list.items().len(),
            "saves": self.saves,
            "settings_opens": self.settings_opens,
            "error": self.list.error().is_some(),
            "theme": self.list.appearance(self.dark, false).theme,
        });
        if let Ok(mut file) = tempfile::NamedTempFile::new_in(dir)
            && serde_json::to_writer(&mut file, &state).is_ok()
        {
            let _ = file.persist(dir.join("progress.json"));
        }
    }
}
