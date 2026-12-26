#[cfg(feature = "egui")]
mod native;
#[cfg(feature = "egui")]
pub use native::Desktop;
use serde::{Deserialize, Serialize};
pub use serein_native::Appearance;
use serein_native::Preset;
use std::{
    fs, io,
    path::{Path, PathBuf},
};
use tempfile::NamedTempFile;
use uuid::Uuid;

#[derive(Clone, Debug, Deserialize, Serialize)]
pub struct Item {
    pub id: String,
    pub title: String,
    pub done: bool,
}

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum Screen {
    List,
    Add,
    Edit,
    Discard,
    Settings,
}

impl Screen {
    pub fn editing(self) -> bool {
        matches!(self, Self::Add | Self::Edit)
    }
}

#[derive(Clone, Debug, Eq, PartialEq, Hash)]
pub enum Control {
    Add,
    Name,
    Cancel,
    Save,
    Keep,
    Discard,
    Settings,
    Back,
    Sunset,
    Ocean,
    Edit(String),
    Toggle(String),
    Delete(String),
    Undo,
}

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum Key {
    Enter,
    Space,
    Tab,
    BackTab,
    Escape,
    Settings,
    New,
    Undo,
    Up,
    Down,
    Rename,
}

#[derive(Default, Deserialize, Serialize)]
struct Preferences {
    theme: Preset,
}

pub struct Workspace {
    preferences: Preferences,
    composing: bool,
    resume_focus: Control,
    editor_origin: Control,
    editing: Option<usize>,
    profile: PathBuf,
    items: Vec<Item>,
    removed: Vec<(usize, Item)>,
    screen: Screen,
    focus: Control,
    draft: String,
    error: Option<&'static str>,
}

fn write_json(dir: &Path, name: &str, value: &impl Serialize) -> io::Result<()> {
    let mut file = NamedTempFile::new_in(dir)?;
    serde_json::to_writer(&mut file, value)?;
    file.as_file().sync_all()?;
    file.persist(dir.join(name))?;
    Ok(())
}

impl Workspace {
    pub fn open(profile: &Path) -> io::Result<Self> {
        fs::create_dir_all(profile)?;
        let items = match fs::read_to_string(profile.join("items.json")) {
            Ok(data) => serde_json::from_str(data.trim_start_matches('\u{feff}'))?,
            Err(err) if err.kind() == io::ErrorKind::NotFound => Vec::new(),
            Err(err) => return Err(err),
        };
        let preferences = match fs::read_to_string(profile.join("preferences.json")) {
            Ok(data) => serde_json::from_str(&data).unwrap_or_default(),
            Err(err) if err.kind() == io::ErrorKind::NotFound => Preferences::default(),
            Err(err) => return Err(err),
        };
        Ok(Self {
            preferences,
            composing: false,
            resume_focus: Control::Name,
            editor_origin: Control::Add,
            editing: None,
            profile: profile.to_owned(),
            items,
            removed: Vec::new(),
            screen: Screen::List,
            focus: Control::Add,
            draft: String::new(),
            error: None,
        })
    }

    pub fn appearance(&self, dark: bool, reduce_motion: bool) -> Appearance {
        self.preferences.theme.resolve(dark, reduce_motion)
    }

    pub fn undo_count(&self) -> usize {
        self.removed.len()
    }

    pub fn items(&self) -> &[Item] {
        &self.items
    }
    pub fn screen(&self) -> Screen {
        self.screen
    }
    pub fn focus(&self) -> &Control {
        &self.focus
    }

    pub fn draft(&self) -> &str {
        &self.draft
    }
    pub fn error(&self) -> Option<&'static str> {
        self.error
    }

    pub fn input(&mut self, text: &str) {
        if self.screen.editing() {
            self.draft = text.to_owned();
            self.error = None;
        }
    }

    pub fn composing(&self) -> bool {
        self.composing
    }

    pub fn composition(&mut self, active: bool) {
        self.composing = active && self.focus == Control::Name;
    }

    pub fn key(&mut self, key: Key) {
        if self.composing {
            return;
        }
        match key {
            Key::Enter if self.focus == Control::Name => self.activate(Control::Save),
            Key::Space if self.focus == Control::Name => {}
            Key::Enter | Key::Space => self.activate(self.focus.clone()),
            Key::Tab | Key::BackTab => {
                let order = self.controls();
                let index = order.iter().position(|c| *c == self.focus).unwrap_or(0);
                let step = if key == Key::Tab { 1 } else { order.len() - 1 };
                self.focus = order[(index + step) % order.len()].clone();
            }
            Key::Up | Key::Down | Key::Rename => self.row_key(key),
            Key::Undo => self.activate(Control::Undo),
            Key::Settings => self.activate(Control::Settings),
            Key::New => self.activate(Control::Add),
            Key::Escape => match self.screen {
                Screen::Discard => self.activate(Control::Keep),
                Screen::Add | Screen::Edit => self.activate(Control::Cancel),
                Screen::Settings => self.activate(Control::Back),
                Screen::List => {}
            },
        }
    }

    fn row_key(&mut self, key: Key) {
        if self.screen != Screen::List || self.items.is_empty() {
            return;
        }
        use Control::{Delete, Edit, Toggle};
        let (Toggle(id) | Edit(id) | Delete(id)) = &self.focus else {
            if key == Key::Down {
                self.focus = Toggle(self.items[0].id.clone());
            }
            return;
        };
        if key == Key::Rename {
            let origin = self.focus.clone();
            self.activate(Edit(id.clone()));
            self.editor_origin = origin;
            return;
        }
        let Some(index) = self.items.iter().position(|item| &item.id == id) else {
            return;
        };
        let next = if key == Key::Up {
            index.saturating_sub(1)
        } else {
            (index + 1).min(self.items.len() - 1)
        };
        let id = self.items[next].id.clone();
        self.focus = match self.focus {
            Edit(_) => Edit(id),
            Delete(_) => Delete(id),
            _ => Toggle(id),
        };
    }

    fn controls(&self) -> Vec<Control> {
        use Control::*;
        match self.screen {
            Screen::List => {
                let mut order = vec![Add, Settings];
                if !self.removed.is_empty() {
                    order.push(Undo);
                }
                for item in &self.items {
                    order.extend([
                        Toggle(item.id.clone()),
                        Edit(item.id.clone()),
                        Delete(item.id.clone()),
                    ]);
                }
                order
            }
            Screen::Add | Screen::Edit => vec![Name, Cancel, Save],
            Screen::Discard => vec![Keep, Discard],
            Screen::Settings => vec![Back, Sunset, Ocean],
        }
    }

    fn close_editor(&mut self) {
        self.screen = Screen::List;
        self.editing = None;
        self.focus = std::mem::replace(&mut self.editor_origin, Control::Add);
        self.draft.clear();
        self.error = None;
        self.composing = false;
    }

    fn save_items(&mut self, next: Vec<Item>) -> bool {
        if write_json(&self.profile, "items.json", &next).is_err() {
            self.error = Some("本机保存失败，请重试。");
            return false;
        }
        self.items = next;
        self.error = None;
        true
    }

    pub fn activate(&mut self, control: Control) {
        if self.composing {
            return;
        }
        match (self.screen, control) {
            (Screen::List, Control::Settings) => {
                self.screen = Screen::Settings;
                self.focus = Control::Back;
            }
            (Screen::Settings, selected @ (Control::Sunset | Control::Ocean)) => {
                let theme = if selected == Control::Ocean {
                    Preset::Ocean
                } else {
                    Preset::Sunset
                };
                self.focus = selected;
                let next = Preferences { theme };
                if write_json(&self.profile, "preferences.json", &next).is_ok() {
                    self.preferences = next;
                    self.error = None;
                } else {
                    self.error = Some("偏好尚未保存");
                }
            }
            (Screen::Settings, Control::Back) => {
                self.screen = Screen::List;
                self.focus = Control::Settings;
            }
            (Screen::Add | Screen::Edit, Control::Name) => self.focus = Control::Name,
            (Screen::Add | Screen::Edit, Control::Cancel)
                if self.draft
                    == self
                        .editing
                        .map(|i| self.items[i].title.as_str())
                        .unwrap_or("") =>
            {
                self.close_editor()
            }
            (Screen::Add | Screen::Edit, Control::Cancel) => {
                self.screen = Screen::Discard;
                self.resume_focus = self.focus.clone();
                self.focus = Control::Keep;
            }
            (Screen::Discard, Control::Keep) => {
                self.screen = if self.editing.is_some() {
                    Screen::Edit
                } else {
                    Screen::Add
                };
                self.focus = self.resume_focus.clone();
            }
            (Screen::Discard, Control::Discard) => self.close_editor(),
            (Screen::List, Control::Toggle(id)) => {
                let mut next = self.items.clone();
                let Some(item) = next.iter_mut().find(|item| item.id == id) else {
                    return;
                };
                item.done = !item.done;
                if self.save_items(next) {
                    self.focus = Control::Toggle(id);
                }
            }
            (Screen::List, Control::Delete(id)) => {
                let Some(index) = self.items.iter().position(|item| item.id == id) else {
                    return;
                };
                let mut next = self.items.clone();
                let removed = next.remove(index);
                if self.save_items(next) {
                    // New entries go on top. Distance from the end survives
                    // insertion while newer deletions are undone in reverse order.
                    self.removed.push((self.items.len() - index, removed));
                    self.focus = Control::Undo;
                }
            }
            (Screen::List, Control::Undo) => {
                let Some((trailing, item)) = self.removed.last().cloned() else {
                    return;
                };
                if self
                    .items
                    .iter()
                    .any(|r| r.id == item.id || r.title == item.title)
                {
                    self.error = Some("已存在同名事项");
                    return;
                }
                let mut next = self.items.clone();
                next.insert(next.len().saturating_sub(trailing), item.clone());
                if self.save_items(next) {
                    self.removed.pop();
                    self.focus = if self.removed.is_empty() {
                        Control::Toggle(item.id)
                    } else {
                        Control::Undo
                    };
                }
            }
            (Screen::List, Control::Edit(id)) => {
                let Some(index) = self.items.iter().position(|item| item.id == id) else {
                    return;
                };
                self.editing = Some(index);
                self.editor_origin = Control::Edit(id);
                self.draft = self.items[index].title.clone();
                self.screen = Screen::Edit;
                self.focus = Control::Name;
                self.error = None;
            }
            (Screen::List, Control::Add) => {
                self.error = None;
                self.screen = Screen::Add;
                self.focus = Control::Name;
            }
            (Screen::Add | Screen::Edit, Control::Save) => {
                // ECMAScript trim includes BOM and excludes NEXT LINE.
                let title = self.draft.trim_matches(|ch: char| {
                    ch == '\u{feff}' || (ch.is_whitespace() && ch != '\u{85}')
                });
                self.focus = Control::Name;
                if !(1..=80).contains(&title.encode_utf16().count()) {
                    self.error = Some("请输入 1 至 80 个字符");
                    return;
                }
                if self
                    .items
                    .iter()
                    .enumerate()
                    .any(|(i, item)| Some(i) != self.editing && item.title == title)
                {
                    self.error = Some("已有同名事项");
                    return;
                }
                let mut next = self.items.clone();
                if let Some(index) = self.editing {
                    next[index].title = title.to_owned();
                } else {
                    next.insert(
                        0,
                        Item {
                            id: Uuid::new_v4().to_string(),
                            title: title.to_owned(),
                            done: false,
                        },
                    );
                }
                if self.save_items(next) {
                    self.close_editor();
                }
            }
            _ => {}
        }
    }
}
