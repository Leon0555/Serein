//! Sidebar workspaces may opt into an extended frame. Other hosts retain system chrome.
pub(super) mod chrome;
mod shadow;
use super::Appearance;
use raw_window_handle::{HasWindowHandle, RawWindowHandle};
use std::{
    mem::size_of,
    ptr,
    time::{Duration, Instant},
};
use windows_sys::Win32::{
    Graphics::Dwm::{
        DWMWA_BORDER_COLOR, DWMWA_CAPTION_COLOR, DWMWA_COLOR_DEFAULT, DWMWA_TEXT_COLOR,
        DWMWA_USE_IMMERSIVE_DARK_MODE, DWMWA_WINDOW_CORNER_PREFERENCE, DWMWCP_DONOTROUND,
        DWMWCP_ROUND, DwmSetWindowAttribute,
    },
    UI::{
        Accessibility::{HCF_HIGHCONTRASTON, HIGHCONTRASTW},
        WindowsAndMessaging::{
            SPI_GETCLIENTAREAANIMATION, SPI_GETHIGHCONTRAST, SystemParametersInfoW,
        },
    },
};

#[derive(Default)]
pub(super) struct Window {
    last_read: Option<Instant>,
    focused: bool,
    contrast: bool,
    reduced: bool,
    applied: Option<(isize, [u32; 5])>,
}

fn colorref(rgba: u32) -> u32 {
    let [r, g, b, _] = rgba.to_be_bytes();
    u32::from_le_bytes([r, g, b, 0])
}

impl Window {
    pub(super) fn sync(
        &mut self,
        frame: &impl HasWindowHandle,
        a: Appearance,
        focused: bool,
        ui: &eframe::egui::Ui,
        integrated: bool,
    ) -> bool {
        // Read on activation and during use. Never wake a quiet window to poll.
        if self.focused != focused
            || self
                .last_read
                .is_none_or(|t| t.elapsed() >= Duration::from_secs(1))
        {
            self.focused = focused;
            self.last_read = Some(Instant::now());
            let mut enabled = 0i32;
            let mut contrast = HIGHCONTRASTW {
                cbSize: size_of::<HIGHCONTRASTW>() as u32,
                ..Default::default()
            };
            // SAFETY: GET actions write to the indicated BOOL and sized HIGHCONTRASTW.
            // No profile or system setting is changed.
            unsafe {
                self.reduced = SystemParametersInfoW(
                    SPI_GETCLIENTAREAANIMATION,
                    0,
                    ptr::from_mut(&mut enabled).cast(),
                    0,
                ) == 0
                    || enabled == 0;
                self.contrast = SystemParametersInfoW(
                    SPI_GETHIGHCONTRAST,
                    contrast.cbSize,
                    ptr::from_mut(&mut contrast).cast(),
                    0,
                ) == 0
                    || contrast.dwFlags & HCF_HIGHCONTRASTON != 0;
            }
        }
        if let Ok(handle) = frame.window_handle()
            && let RawWindowHandle::Win32(raw) = handle.as_raw()
        {
            // SAFETY: the borrowed window belongs to the current eframe UI thread.
            let framed = unsafe {
                chrome::sync(
                    ui,
                    raw.hwnd.get() as _,
                    integrated
                        && !self.contrast
                        && !ui.input(|i| i.viewport().fullscreen.unwrap_or(false)),
                    a.dark,
                )
            };
            let tint = |color| {
                if self.contrast {
                    DWMWA_COLOR_DEFAULT
                } else {
                    colorref(color)
                }
            };
            let values = [
                u32::from(!self.contrast && a.dark),
                if framed {
                    DWMWCP_DONOTROUND
                } else {
                    DWMWCP_ROUND
                } as u32,
                tint(a.base),
                tint(if focused { a.ink } else { a.muted }),
                if framed { 0xFFFFFFFE } else { tint(a.stroke) },
            ];
            let key = (raw.hwnd.get(), values);
            if self.applied != Some(key) {
                let attrs = [
                    DWMWA_USE_IMMERSIVE_DARK_MODE,
                    DWMWA_WINDOW_CORNER_PREFERENCE,
                    DWMWA_CAPTION_COLOR,
                    DWMWA_TEXT_COLOR,
                    DWMWA_BORDER_COLOR,
                ];
                for (attr, value) in attrs.into_iter().zip(values) {
                    // SAFETY: this handle is borrowed on the UI thread and the attribute
                    // takes one 32-bit value. Unsupported attributes leave system chrome intact.
                    unsafe {
                        DwmSetWindowAttribute(
                            raw.hwnd.get() as _,
                            attr as u32,
                            ptr::from_ref(&value).cast(),
                            size_of::<u32>() as u32,
                        );
                    }
                }
                self.applied = Some(key);
            }
        }
        self.reduced
    }
}
