//! Storage belongs to this demonstration app. The native library only schedules snapshots.
use serde::{Deserialize, Serialize};
use serein_native::{
    Autosave, Preferences, SaveState,
    egui::{self, Context, Ui, ViewportCommand},
};
use std::{
    fs, io,
    path::{Path, PathBuf},
    thread,
    time::{Duration, Instant},
};

#[derive(Clone, Copy, Default, Debug, PartialEq, Eq, Deserialize, Serialize)]
pub struct Profile {
    pub appearance: Preferences,
    #[serde(default)]
    pub collapsed: bool,
    #[serde(default)]
    pub sidebar: serein_native::ui::SidebarStyle,
    #[serde(default)]
    pub list_width: u16,
}

pub fn path() -> PathBuf {
    let mut args = std::env::args_os().skip(1);
    if args.next().as_deref() == Some(std::ffi::OsStr::new("--data-dir"))
        && let Some(dir) = args.next()
    {
        return PathBuf::from(dir).join("appearance.json");
    }
    std::env::var_os("LOCALAPPDATA")
        .map(PathBuf::from)
        .unwrap_or_else(std::env::temp_dir)
        .join("Serein")
        .join("NativeGallery")
        .join("appearance.json")
}

fn read(path: &Path) -> io::Result<Profile> {
    match fs::read(path) {
        Ok(data) => {
            let mut profile: Profile = serde_json::from_slice(&data)?;
            use serein_native::{Preset, ui::SidebarTone};
            // Preview builds persisted a separate rail. Migrate once, leaving layout and mode intact.
            if matches!(
                profile.appearance.theme,
                Preset::Sunset
                    | Preset::Ocean
                    | Preset::Turquoise
                    | Preset::Iris
                    | Preset::Nocturne
            ) {
                profile.appearance.theme = match profile.sidebar.tone {
                    SidebarTone::Theme => profile.appearance.theme,
                    SidebarTone::Jade => Preset::Jade,
                    SidebarTone::Orange => Preset::Vermilion,
                    SidebarTone::Iris => Preset::Lavender,
                    SidebarTone::Ocean => Preset::Stellar,
                    SidebarTone::Midnight => Preset::Mist,
                };
            }
            profile.sidebar.tone = SidebarTone::Theme;
            if !(8..=24).contains(&profile.appearance.card)
                || !(4..=16).contains(&profile.appearance.control)
            {
                return Err(io::ErrorKind::InvalidData.into());
            }
            Ok(profile)
        }
        Err(err) if err.kind() == io::ErrorKind::NotFound => Ok(Profile::default()),
        Err(err) => Err(err),
    }
}
pub(crate) fn save(path: &Path, snapshot: impl Serialize) -> io::Result<()> {
    let dir = path.parent().ok_or(io::ErrorKind::InvalidInput)?;
    fs::create_dir_all(dir)?;
    let mut file = tempfile::NamedTempFile::new_in(dir)?;
    serde_json::to_writer_pretty(&mut file, &snapshot)?;
    file.as_file().sync_all()?;
    file.persist(path)?;
    Ok(())
}

pub struct Store {
    file: PathBuf,
    base: Instant,
    queue: Autosave<Profile>,
    worker: Option<(u64, thread::JoinHandle<io::Result<()>>)>,
    saved_at: Option<Instant>,
    read_failed: bool,
    closing: bool,
    discard: bool,
}

impl Store {
    pub fn open(file: PathBuf) -> (Self, Profile) {
        let loaded = read(&file);
        let read_failed = loaded.is_err();
        let profile = loaded.unwrap_or_default();
        (
            Self {
                file,
                base: Instant::now(),
                queue: Autosave::new(profile),
                worker: None,
                read_failed,
                saved_at: None,
                closing: false,
                discard: false,
            },
            profile,
        )
    }

    pub fn flush(&mut self) {
        self.queue.flush()
    }

    pub fn header(&mut self, ui: &mut Ui, a: serein_native::Appearance) -> Option<Profile> {
        use serein_native::ui::{Button, button, color, focus_ring};
        if self.read_failed || self.queue.state() == SaveState::Failed {
            if self.closing {
                let quit = button(ui, a, "不保存退出", Button::Quiet, None);
                focus_ring(ui, a, &quit);
                if quit.clicked() {
                    self.discard = true;
                    ui.ctx().send_viewport_cmd(ViewportCommand::Close);
                }
            }
            let retry = button(ui, a, "重试", Button::Secondary, None);
            focus_ring(ui, a, &retry);
            if retry.clicked() {
                if self.read_failed {
                    if let Ok(p) = read(&self.file) {
                        self.read_failed = false;
                        if self.queue.state() == SaveState::Clean {
                            self.queue = Autosave::new(p);
                            return Some(p);
                        }
                        self.queue.flush();
                    }
                } else {
                    self.queue.retry();
                }
            }
            let msg = if self.read_failed {
                "偏好无法读取"
            } else {
                "保存失败"
            };
            ui.label(egui::RichText::new(msg).color(color(a.negative)))
                .on_hover_text("当前修改已保留。请检查偏好文件和目录权限后重试。");
        } else {
            let message = match self.queue.state() {
                SaveState::Editing => "待保存",
                SaveState::Saving => "保存中…",
                SaveState::Saved
                    if self
                        .saved_at
                        .is_some_and(|t| t.elapsed() < Duration::from_secs(2)) =>
                {
                    "已保存"
                }
                _ => "",
            };
            if !message.is_empty() {
                ui.label(
                    egui::RichText::new(message)
                        .color(color(a.muted))
                        .size(a.caption as f32),
                );
            }
        }
        None
    }

    pub fn tick(&mut self, ctx: &Context, profile: Profile, quit: bool) {
        if self.discard {
            return;
        }
        let now = self.base.elapsed();
        if *self.queue.draft() != profile {
            self.queue.edit(profile, now);
            self.closing = false;
            ctx.request_repaint();
        }
        if self
            .worker
            .as_ref()
            .is_some_and(|(_, job)| job.is_finished())
        {
            let (id, job) = self.worker.take().unwrap();
            let success = matches!(job.join(), Ok(Ok(())));
            self.queue
                .finish(id, if success { Ok(()) } else { Err(()) });
            ctx.request_repaint();
            if success {
                self.saved_at = Some(Instant::now());
                ctx.request_repaint_after(Duration::from_millis(2050));
            }
        }
        let pending = matches!(
            self.queue.state(),
            SaveState::Editing | SaveState::Saving | SaveState::Failed
        );
        if quit && pending {
            ctx.send_viewport_cmd(ViewportCommand::CancelClose);
            self.closing = true;
            self.flush();
            ctx.request_repaint();
        } else if (self.closing || (quit && !ctx.input(|i| i.viewport().close_requested())))
            && !pending
        {
            ctx.send_viewport_cmd(ViewportCommand::Close);
        }
        if self.read_failed {
            return;
        }
        if let Some(write) = self.queue.next(now) {
            let path = self.file.clone();
            let wake = ctx.clone();
            let result = thread::Builder::new()
                .name("serein-save".into())
                .spawn(move || {
                    let result = save(&path, write.value);
                    wake.request_repaint();
                    result
                });
            match result {
                Ok(worker) => self.worker = Some((write.id, worker)),
                Err(_) => {
                    self.queue.finish(write.id, Err(()));
                    ctx.request_repaint();
                }
            }
        }
        if self.worker.is_some() {
            // The worker can wake us just before JoinHandle::is_finished flips.
            ctx.request_repaint_after(Duration::from_millis(50));
        } else if let Some(delay) = self.queue.wake_after(now) {
            ctx.request_repaint_after(delay);
        }
    }
}
