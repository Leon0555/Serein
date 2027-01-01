//! Custom 18 DIP restored frame. Keep WS_CAPTION, WS_THICKFRAME and
//! native sizing, system menu, shadow and snap behavior. No Rust object is
//! borrowed across the window procedure. Its data is a small value per HWND.
use super::super::{Appearance, color};
use super::shadow;
const DARK: usize = 0x8000;
use eframe::egui::{self, Color32, Rect, Sense, Stroke, Ui, ViewportCommand, vec2};
use std::{mem::size_of, ptr};
use windows_sys::Win32::{
    Foundation::{HWND, LPARAM, LRESULT, POINT, RECT, WPARAM},
    Graphics::{
        Dwm::{DwmDefWindowProc, DwmExtendFrameIntoClientArea},
        Gdi::{CreateRoundRectRgn, DeleteObject, InvalidateRect, ScreenToClient, SetWindowRgn},
    },
    UI::{
        Controls::MARGINS,
        Input::KeyboardAndMouse::{
            GetCapture, ReleaseCapture, SetCapture, TME_LEAVE, TME_NONCLIENT, TRACKMOUSEEVENT,
            TrackMouseEvent,
        },
        Shell::{DefSubclassProc, RemoveWindowSubclass, SetWindowSubclass},
        WindowsAndMessaging::*,
    },
};

// The inbox common controls DLL may not export GetWindowSubclass by name.
// Use an HWND property for this packed integer, never a pointer to application state.
const STATE: *const u8 = c"Serein.Native.Frame.v1".as_ptr().cast();
const ID: usize = 0x5352;
const H: f32 = 32.;
const W: f32 = 46.;
const BUTTONS: [u32; 3] = [HTCLOSE, HTMAXBUTTON, HTMINBUTTON];
#[derive(Clone, Copy, Default)]
pub(crate) struct Caption {
    hover: u32,
    down: u32,
    maximized: bool,
}

fn id(ui: &Ui) -> egui::Id {
    egui::Id::unique(("serein-frame", ui.ctx().viewport_id()))
}
pub(crate) fn current(ui: &Ui) -> Option<Caption> {
    let id = id(ui);
    ui.data(|d| d.get_temp(id))
}

fn hit(pt: POINT, width: i32, height: i32, scale: f32, maximized: bool) -> u32 {
    let x = pt.x as f32 / scale;
    let y = pt.y as f32 / scale;
    let w = width as f32 / scale;
    if x < 0. || x >= w || y < 0. {
        return HTNOWHERE;
    }
    if !maximized {
        let h = height as f32 / scale;
        if y < 5. || y >= h - 5. || x < 5. || x >= w - 5. {
            let left = x < 18.;
            let right = x >= w - 18.;
            return if y < 18. {
                if left {
                    HTTOPLEFT
                } else if right {
                    HTTOPRIGHT
                } else {
                    HTTOP
                }
            } else if y >= h - 18. {
                if left {
                    HTBOTTOMLEFT
                } else if right {
                    HTBOTTOMRIGHT
                } else {
                    HTBOTTOM
                }
            } else if left {
                HTLEFT
            } else {
                HTRIGHT
            };
        }
    }
    if y >= H {
        return HTCLIENT;
    }
    if x >= w - W {
        HTCLOSE
    } else if x >= w - 2. * W {
        HTMAXBUTTON
    } else if x >= w - 3. * W {
        HTMINBUTTON
    } else {
        HTCAPTION
    }
}

fn point(lp: LPARAM) -> POINT {
    POINT {
        x: lp as i16 as i32,
        y: (lp >> 16) as i16 as i32,
    }
}

// SAFETY: called only for this thread's live HWND, from its subclass or sync.
unsafe fn locate(hwnd: HWND, pt: POINT, data: usize) -> u32 {
    let mut rc = RECT::default();
    let scale = (data >> 16) as f32 / 1024.;
    unsafe {
        if GetClientRect(hwnd, &mut rc) == 0 || pt.y >= rc.bottom {
            return HTNOWHERE;
        }
        hit(pt, rc.right, rc.bottom, scale, IsZoomed(hwnd) != 0)
    }
}

unsafe fn update(hwnd: HWND, data: usize, hover: u32, down: u32) {
    let next = (data & !0x7fff) | ((down as usize) << 8) | hover as usize;
    if next != data {
        unsafe {
            SetPropA(hwnd, STATE, next as _);
            InvalidateRect(hwnd, ptr::null(), 0);
        }
    }
}

// SetWindowRgn takes ownership of a successful region. Do not retain the handle.
unsafe fn shape(hwnd: HWND, scale: usize) {
    unsafe {
        if IsIconic(hwnd) != 0 {
            return;
        }
        if IsZoomed(hwnd) != 0 {
            SetWindowRgn(hwnd, ptr::null_mut(), 1);
            return;
        }
        let mut rect = RECT::default();
        if GetWindowRect(hwnd, &mut rect) == 0 {
            return;
        }
        let diameter = ((36 * scale + 512) / 1024) as i32;
        let region = CreateRoundRectRgn(
            0,
            0,
            rect.right - rect.left + 1,
            rect.bottom - rect.top + 1,
            diameter,
            diameter,
        );
        if !region.is_null() && SetWindowRgn(hwnd, region, 1) == 0 {
            DeleteObject(region);
        }
    }
}

// SAFETY: Windows supplies the message-specific parameters on the owning GUI
// thread. Never retain a pointer from a message, even across DefSubclassProc.
unsafe extern "system" fn frame_proc(
    hwnd: HWND,
    msg: u32,
    wp: WPARAM,
    lp: LPARAM,
    _: usize,
    _: usize,
) -> LRESULT {
    unsafe {
        let data = GetPropA(hwnd, STATE) as usize;
        let down = ((data >> 8) & 127) as u32;
        match msg {
            WM_SIZE => {
                if wp != SIZE_MINIMIZED as usize {
                    shape(hwnd, data >> 16);
                }
                shadow::follow(hwnd, data >> 16, data & DARK != 0);
            }
            WM_MOVE => shadow::follow(hwnd, data >> 16, data & DARK != 0),
            WM_DESTROY => shadow::detach(hwnd),
            WM_NCCALCSIZE if IsZoomed(hwnd) == 0 && IsIconic(hwnd) == 0 => return 0,
            WM_NCCALCSIZE if wp != 0 && lp != 0 && IsIconic(hwnd) == 0 => {
                let params = lp as *mut NCCALCSIZE_PARAMS;
                let outer = (*params).rgrc[0];
                DefSubclassProc(hwnd, msg, wp, lp);
                let rc = &mut (*params).rgrc[0];
                // Keep the invisible sizing border off-screen when maximized.
                rc.top = outer.top
                    + if IsZoomed(hwnd) != 0 {
                        rc.left - outer.left
                    } else {
                        0
                    };
                return 0;
            }
            WM_NCHITTEST => {
                // Let DWM observe caption queries before mapping our own button bounds.
                let mut result = 0;
                DwmDefWindowProc(hwnd, msg, wp, lp, &mut result);
                let mut pt = point(lp);
                if ScreenToClient(hwnd, &mut pt) != 0 {
                    let h = locate(hwnd, pt, data);
                    if h != HTNOWHERE {
                        return h as isize;
                    }
                }
            }
            WM_NCMOUSEMOVE if down == 0 => {
                let hover = if BUTTONS.contains(&(wp as u32)) {
                    wp as u32
                } else {
                    0
                };
                if hover != 0 && hover != HTMAXBUTTON && data & 255 != hover as usize {
                    TrackMouseEvent(&mut TRACKMOUSEEVENT {
                        cbSize: size_of::<TRACKMOUSEEVENT>() as u32,
                        dwFlags: TME_LEAVE | TME_NONCLIENT,
                        hwndTrack: hwnd,
                        dwHoverTime: u32::MAX,
                    });
                }
                update(hwnd, data, hover, 0);
                // Forward this message, in particular HTMAXBUTTON for Snap.
            }
            WM_MOUSEMOVE if down == 0 && data & 255 != 0 => update(hwnd, data, 0, 0),
            WM_NCMOUSELEAVE if down == 0 => update(hwnd, data, 0, 0),
            WM_NCLBUTTONDOWN | WM_NCLBUTTONDBLCLK if BUTTONS.contains(&(wp as u32)) => {
                SetCapture(hwnd);
                if GetCapture() == hwnd {
                    update(hwnd, data, wp as u32, wp as u32);
                }
                return 0;
            }
            WM_MOUSEMOVE if down != 0 => {
                let same = locate(hwnd, point(lp), data) == down;
                update(hwnd, data, if same { down } else { 0 }, down);
                return 0;
            }
            WM_LBUTTONUP if down != 0 => {
                let commit = GetCapture() == hwnd && locate(hwnd, point(lp), data) == down;
                update(hwnd, data, 0, 0);
                if GetCapture() == hwnd {
                    ReleaseCapture();
                }
                if commit {
                    let cmd = match down {
                        HTCLOSE => SC_CLOSE,
                        HTMINBUTTON => SC_MINIMIZE,
                        _ if IsZoomed(hwnd) != 0 => SC_RESTORE,
                        _ => SC_MAXIMIZE,
                    };
                    PostMessageW(hwnd, WM_SYSCOMMAND, cmd as usize, 0);
                }
                return 0;
            }
            WM_CAPTURECHANGED | WM_CANCELMODE => update(hwnd, data, 0, 0),
            WM_NCDESTROY => {
                RemovePropA(hwnd, STATE);
                RemoveWindowSubclass(hwnd, Some(frame_proc), ID);
            }
            _ => {}
        }
        DefSubclassProc(hwnd, msg, wp, lp)
    }
}

// SAFETY: caller holds the eframe borrow for the owner HWND on its UI thread.
pub(super) unsafe fn sync(ui: &Ui, hwnd: HWND, enabled: bool, dark: bool) -> bool {
    let key = id(ui);
    let scale = (ui.ctx().pixels_per_point() * 1024.)
        .round()
        .clamp(1., 65535.) as usize;
    unsafe {
        let data = GetPropA(hwnd, STATE) as usize;
        let installed = data != 0;
        let next = (scale << 16) | (data & 0x7fff) | if dark { DARK } else { 0 };
        let mut active = installed;
        if enabled && (!installed || data != next) {
            if SetPropA(hwnd, STATE, next as _) != 0 && !installed {
                active = SetWindowSubclass(hwnd, Some(frame_proc), ID, 0) != 0;
                if !active {
                    RemovePropA(hwnd, STATE);
                }
            }
        } else if !enabled && installed {
            if GetCapture() == hwnd && data & 0x7f00 != 0 {
                ReleaseCapture();
            }
            active = RemoveWindowSubclass(hwnd, Some(frame_proc), ID) == 0;
            if !active {
                shadow::detach(hwnd);
                RemovePropA(hwnd, STATE);
            }
        }
        if installed != active || (active && (data >> 16) != scale) {
            DwmExtendFrameIntoClientArea(
                hwnd,
                &MARGINS {
                    // Report the full drawn caption height to the Windows compositor.
                    cyTopHeight: if active {
                        (H * ui.ctx().pixels_per_point()).round() as i32
                    } else {
                        0
                    },
                    ..Default::default()
                },
            );
            SetWindowPos(
                hwnd,
                ptr::null_mut(),
                0,
                0,
                0,
                0,
                SWP_FRAMECHANGED | SWP_NOZORDER | SWP_NOACTIVATE | SWP_NOSIZE | SWP_NOMOVE,
            );
            if active {
                shape(hwnd, scale);
            } else {
                SetWindowRgn(hwnd, ptr::null_mut(), 1);
            }
            ui.ctx().request_repaint();
        }
        if active {
            shadow::follow(hwnd, scale, dark);
        }
        let state = Caption {
            hover: (data & 255) as u32,
            down: ((data >> 8) & 127) as u32,
            maximized: IsZoomed(hwnd) != 0,
        };
        ui.data_mut(|d| {
            if active {
                d.insert_temp(key, state);
            } else {
                d.remove::<Caption>(key)
            }
        });
        active
    }
}

impl Caption {
    pub(crate) fn draw(self, ui: &mut Ui, bounds: Rect, a: Appearance) {
        for (idx, kind) in BUTTONS.into_iter().enumerate() {
            let rect = Rect::from_min_size(
                bounds.right_top() - vec2((idx + 1) as f32 * W, 0.),
                vec2(W, H),
            );
            let (label, cmd) = match kind {
                HTCLOSE => ("关闭", ViewportCommand::Close),
                HTMINBUTTON => ("最小化", ViewportCommand::Minimized(true)),
                _ if self.maximized => ("还原", ViewportCommand::Maximized(false)),
                _ => ("最大化", ViewportCommand::Maximized(true)),
            };
            let response = ui.interact(rect, ui.scope_id().with(("caption", kind)), Sense::click());
            response.widget_info(|| {
                egui::WidgetInfo::labeled(egui::Role::Button, ui.is_enabled(), label)
            });
            if response.clicked() {
                ui.ctx().send_viewport_cmd(cmd)
            }
            let p = ui.painter();
            let mut ink = color(a.ink);
            if self.hover == kind || response.hovered() {
                let fill = if kind == HTCLOSE {
                    ink = Color32::WHITE;
                    if self.down == kind {
                        Color32::from_rgb(188, 25, 33)
                    } else {
                        Color32::from_rgb(196, 43, 28)
                    }
                } else {
                    ink.gamma_multiply(if self.down == kind { 0.18 } else { 0.11 })
                };
                p.rect_filled(rect, 0, fill);
            }
            if response.has_focus() {
                p.rect_stroke(
                    rect.shrink(2.),
                    2,
                    Stroke::new(1., ink),
                    egui::StrokeKind::Inside,
                );
            }
            let c = rect.center();
            let line = Stroke::new(1., ink);
            let s = vec2(5., 5.);
            match kind {
                HTCLOSE => {
                    p.line_segment([c - s, c + s], line);
                    p.line_segment([c - vec2(-5., 5.), c + vec2(-5., 5.)], line);
                }
                HTMINBUTTON => {
                    p.line_segment([c - vec2(5., 0.), c + vec2(5., 0.)], line);
                }
                _ if self.maximized => {
                    p.add(egui::Shape::line(
                        vec![
                            c + vec2(-3., -3.),
                            c + vec2(-3., -5.),
                            c + vec2(5., -5.),
                            c + vec2(5., 3.),
                            c + vec2(3., 3.),
                        ],
                        line,
                    ));
                    p.rect_stroke(
                        Rect::from_min_max(c + vec2(-5., -3.), c + vec2(3., 5.)),
                        0,
                        line,
                        egui::StrokeKind::Middle,
                    );
                }
                _ => {
                    p.rect_stroke(
                        Rect::from_center_size(c, s * 2.),
                        0,
                        line,
                        egui::StrokeKind::Middle,
                    );
                }
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn native_caption_hit_zones() {
        for scale in [1.0_f32, 1.25, 1.5, 2.] {
            let at = |x: f32, y: f32, zoom| {
                hit(
                    POINT {
                        x: ((1200. - x) * scale).round() as i32,
                        y: (y * scale).round() as i32,
                    },
                    (1200. * scale) as i32,
                    (800. * scale) as i32,
                    scale,
                    zoom,
                )
            };
            assert_eq!(at(23., 16., false), HTCLOSE);
            assert_eq!(at(69., 16., false), HTMAXBUTTON);
            assert_eq!(at(115., 16., false), HTMINBUTTON);
            assert_eq!(at(210., 16., false), HTCAPTION);
            assert_eq!(at(139., 16., false), HTCAPTION);
            assert_eq!(at(1201., 3., false), HTNOWHERE);
            assert_eq!(at(44., 32., false), HTCLIENT);
            assert_eq!(at(1., 1., false), HTTOPRIGHT);
            assert_eq!(at(1., 1., true), HTCLOSE);
            assert_eq!(at(6., 33., false), HTCLIENT);
            assert_eq!(at(1., 240., false), HTRIGHT);
            assert_eq!(at(1199., 230., false), HTLEFT);
            assert_eq!(at(12., 798., false), HTBOTTOMRIGHT);
            assert_eq!(at(440., 798., false), HTBOTTOM);
            assert_eq!(at(1., 240., true), HTCLIENT);
        }
    }
}
