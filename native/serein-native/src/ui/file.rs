//! An optional, synchronous host capability. The caller owns the selected value.
use super::{Appearance, Button, Icon, button, focus_ring};
use eframe::egui::Ui;
use std::{io, path::PathBuf};

#[derive(Debug, Copy, Clone, Eq, PartialEq)]
pub enum FileKind {
    Any,
    Design,
}

pub trait FilePicker {
    /// Success yields a new path. Cancellation yields no change.
    fn pick_file(&mut self, kind: FileKind) -> io::Result<Option<PathBuf>>;
}

/// Trigger by click, keyboard activation, or the caller's shortcut. Without a
/// picker the control is disabled. No file is read by the component.
pub fn file_input(
    ui: &mut Ui,
    a: Appearance,
    label: &str,
    variant: Button,
    kind: FileKind,
    picker: Option<&mut dyn FilePicker>,
    shortcut: bool,
) -> io::Result<Option<PathBuf>> {
    let response = ui
        .add_enabled_ui(picker.is_some(), |ui| {
            let b = button(ui, a, label, variant, Some(Icon::Document));
            focus_ring(ui, a, &b);
            b
        })
        .inner;
    if let Some(host) = picker
        && response.enabled()
        && (shortcut || response.clicked())
    {
        response.request_focus();
        host.pick_file(kind)
    } else {
        Ok(None)
    }
}

#[cfg(windows)]
impl FilePicker for eframe::Frame {
    fn pick_file(&mut self, kind: FileKind) -> io::Result<Option<PathBuf>> {
        use raw_window_handle::{HasWindowHandle, RawWindowHandle};
        use std::{ffi::OsString, os::windows::ffi::OsStringExt};
        use windows_sys::Win32::UI::Controls::Dialogs::{
            CommDlgExtendedError, GetOpenFileNameW, OFN_DONTADDTORECENT, OFN_EXPLORER,
            OFN_FILEMUSTEXIST, OFN_HIDEREADONLY, OFN_NOCHANGEDIR, OFN_PATHMUSTEXIST, OPENFILENAMEW,
        };
        let handle = self
            .window_handle()
            .map_err(|_| io::ErrorKind::NotConnected)?;
        let RawWindowHandle::Win32(owner) = handle.as_raw() else {
            return Err(io::ErrorKind::Unsupported.into());
        };
        let filter: Vec<u16> = match kind {
            FileKind::Any => "所有文件 (*.*)\0*.*\0\0",
            FileKind::Design => "设计值 JSON (*.json)\0*.json\0\0",
        }
        .encode_utf16()
        .collect();
        let mut path = vec![0u16; 32768];
        let mut dialog = OPENFILENAMEW {
            lStructSize: std::mem::size_of::<OPENFILENAMEW>() as u32,
            hwndOwner: owner.hwnd.get() as _,
            lpstrFilter: filter.as_ptr(),
            nFilterIndex: 1,
            lpstrFile: path.as_mut_ptr(),
            nMaxFile: path.len() as u32,
            Flags: OFN_EXPLORER
                | OFN_FILEMUSTEXIST
                | OFN_PATHMUSTEXIST
                | OFN_HIDEREADONLY
                | OFN_NOCHANGEDIR
                | OFN_DONTADDTORECENT,
            ..Default::default()
        };
        // SAFETY: this is a synchronous dialog owned by the live frame. Both
        // UTF-16 buffers remain allocated for the entire call, including its message loop.
        if unsafe { GetOpenFileNameW(&mut dialog) } == 0 {
            // SAFETY: read this thread's dialog result before another system call.
            return match unsafe { CommDlgExtendedError() } {
                0 => Ok(None),
                code => Err(io::Error::other(format!("File dialog error {code}"))),
            };
        }
        let len = path
            .iter()
            .position(|&c| c == 0)
            .ok_or(io::ErrorKind::InvalidData)?;
        Ok(Some(OsString::from_wide(&path[..len]).into()))
    }
}
