//! Windows 11 desktop frame. A non-activating, click-through companion HWND paints
//! ONLY the outer shadow. It has neither a WebView nor a second React tree.
use std::{cell::RefCell, collections::HashMap, mem::size_of, ptr::null_mut};
use windows_sys::Win32::{
    Foundation::{HWND, POINT, RECT, SIZE},
    Graphics::Gdi::*,
    UI::{HiDpi::GetDpiForWindow, WindowsAndMessaging::*},
};

#[derive(Clone, Copy, Default)]
pub struct Appearance {
    pub native_changed: bool,
    pub shaped: bool,
    pub shadow: bool,
    pub snapped: bool,
}

#[derive(Default)]
struct Outline {
    owner: HWND,
    halo: HWND,
    radius: i32,
    dark: bool,
    mask: Option<(i32, i32, i32)>,
    pixels: Option<(i32, i32, i32, u32, bool)>,
    suspended: bool,
    use_native: bool,
}

thread_local! {
    // Win32 HWND operations run on the same UI thread that owns the Tauri windows.
    static FRAMES: RefCell<HashMap<String, Outline>> = RefCell::new(HashMap::new());
}

pub fn apply(label: &str, hwnd: HWND, radius: i32, dark: bool, reveal: bool) -> Appearance {
    FRAMES.with(|f| {
        let Ok(mut frames) = f.try_borrow_mut() else {
            return Appearance::default();
        };
        let frame = frames.entry(label.to_string()).or_default();
        frame.owner = hwnd;
        frame.radius = radius;
        frame.dark = dark;
        if reveal {
            frame.suspended = false;
        }
        // SAFETY: the handle was obtained from this active WebviewWindow.
        let mut next = unsafe { frame.update() };
        next.native_changed = frame.use_native != (radius == 0);
        frame.use_native = radius == 0;
        next
    })
}

pub fn changed(label: &str, destroyed: bool) {
    FRAMES.with(|f| {
        // SetWindowRgn may synchronously cause another resize event.
        let Ok(mut frames) = f.try_borrow_mut() else {
            return;
        };
        if destroyed {
            if let Some(frame) = frames.remove(label) {
                // SAFETY: only operate on this window's own companion, on its UI thread.
                if !frame.halo.is_null() {
                    unsafe {
                        DestroyWindow(frame.halo);
                    }
                }
            }
        } else if let Some(frame) = frames.get_mut(label) {
            unsafe {
                frame.update();
            }
        }
    })
}

// CSS renders the visible curve. GDI is binary and would otherwise remove the
// partially covered pixels. Move its clip outward two physical pixels, keeping
// the same centre of curvature. This does not change the HWND's dimensions.
fn outer_mask(w: i32, h: i32, radius: i32) -> HRGN {
    let pad = 2;
    let d = 2 * (radius + pad);
    unsafe { CreateRoundRectRgn(-pad, -pad, w + 1 + pad, h + 1 + pad, d, d) }
}

impl Outline {
    unsafe fn hide(&self) {
        if !self.halo.is_null() && IsWindowVisible(self.halo) != 0 {
            ShowWindow(self.halo, SW_HIDE);
        }
    }

    unsafe fn update(&mut self) -> Appearance {
        let h = self.owner;
        let mut state = Appearance::default();
        if h.is_null() || IsWindow(h) == 0 || IsIconic(h) != 0 {
            self.suspended = true;
            self.hide();
            return state;
        }
        let dpi = GetDpiForWindow(h).max(96);
        let scale = dpi as f64 / 96.0;
        let mut bounds = RECT::default();
        if GetWindowRect(h, &mut bounds) == 0 {
            self.hide();
            return state;
        }
        state.snapped = IsWindowArranged(h) != 0 && IsZoomed(h) == 0;
        if self.radius == 0 || state.snapped || IsZoomed(h) != 0 {
            self.hide();
            if self.mask.is_some() && SetWindowRgn(h, null_mut(), 1) != 0 {
                self.mask = None;
            }
            return state;
        }
        let radius = (self.radius as f64 * scale).round() as i32;
        let w = bounds.right - bounds.left;
        let height = bounds.bottom - bounds.top;
        if w < 2 * radius || height < 2 * radius {
            self.hide();
            return state;
        }
        if self.mask != Some((w, height, radius)) {
            let region = outer_mask(w, height, radius);
            if region.is_null() {
                self.hide();
                return state;
            }
            if SetWindowRgn(h, region, 1) == 0 {
                // Win32 takes ownership only on success.
                DeleteObject(region);
                self.hide();
                return state;
            }
            self.mask = Some((w, height, radius));
        }
        state.shaped = true;
        if self.suspended || IsWindowVisible(h) == 0 {
            self.hide();
            return state;
        }
        if self.halo.is_null() {
            self.halo = CreateWindowExW(
                WS_EX_LAYERED | WS_EX_NOACTIVATE | WS_EX_TOOLWINDOW | WS_EX_TRANSPARENT,
                windows_sys::core::w!("STATIC"),
                windows_sys::core::w!("Serein window shadow"),
                WS_POPUP,
                0,
                0,
                0,
                0,
                h,
                null_mut(),
                null_mut(),
                null_mut(),
            );
            if self.halo.is_null() {
                return state;
            }
        }
        // Use the physical client area, including at fractional DPI.
        let mut pos = POINT::default();
        let mut rect = RECT::default();
        if GetClientRect(h, &mut rect) == 0 || ClientToScreen(h, &mut pos) == 0 {
            self.hide();
            return state;
        }
        let (w, height) = (rect.right, rect.bottom);
        let pad = (60.0 * scale).round() as i32;
        pos.x -= pad;
        pos.y -= pad;
        let key = (w, height, radius, dpi, self.dark);
        if self.pixels != Some(key) {
            if !paint(
                self.halo,
                pos,
                w,
                height,
                pad,
                self.radius,
                self.dark,
                scale,
            ) {
                self.hide();
                return state;
            }
            self.pixels = Some(key);
        }
        state.shadow = SetWindowPos(
            self.halo,
            null_mut(),
            pos.x,
            pos.y,
            0,
            0,
            SWP_NOSIZE | SWP_NOZORDER | SWP_NOACTIVATE | SWP_SHOWWINDOW | SWP_NOOWNERZORDER,
        ) != 0;
        state
    }
}

// Same contact, ambient and rim weights as packages/electron/src/shadow.cjs.
fn shade(x: f64, y: f64, r: f64, bottom: bool, dark: bool, scale: f64) -> u32 {
    let dx = (r - x).max(0.0);
    let distance = |yy: f64| {
        let dy = (r - yy).max(0.0);
        (dx * dx + dy * dy).sqrt() - r
    };
    let edge = distance(y);
    let cover = (0.5 + edge * scale).clamp(0.0, 1.0);
    if cover <= 0.0 {
        return 0;
    }
    let falloff = |d: f64, sigma: f64| {
        let t = d / sigma;
        0.5 - 0.5 * (0.797885 * t * (1.0 + 0.044715 * t * t)).tanh()
    };
    let sign = if bottom { 1.0 } else { -1.0 };
    let soft = if dark {
        falloff(distance(y + sign * 12.0) + 6.0, 18.0) * 0.42
    } else {
        falloff(distance(y + sign * 10.0) + 5.0, 16.0) * 0.19
    };
    let near = falloff(distance(y + sign * 3.0) + 2.0, if dark { 5.0 } else { 4.5 })
        * if dark { 0.24 } else { 0.10 };
    let rim = (1.5 - edge).clamp(0.0, 1.0) * if dark { 0.17 } else { 0.045 };
    let a = (255.0 * cover * (1.0 - (1.0 - soft) * (1.0 - near) * (1.0 - rim))).round() as u32;
    let tint = |v: u32| (a * v + 127) / 255;
    (a << 24)
        | if dark {
            0
        } else {
            (tint(18) << 16) | (tint(25) << 8) | tint(38)
        }
}

// The centre is zero alpha and the straight sections reuse the corner's last
// pixel. Only compute the falloff in two small corners, never over the whole screen.
fn raster(data: &mut [u32], stride: usize, pad: usize, r: i32, dark: bool, scale: f64) {
    let rows = data.len() / stride;
    let span = pad + (r as f64 * scale).ceil() as usize + 1;
    data.fill(0);
    if rows < span * 2 || stride < span * 2 {
        return;
    }
    for bottom in [false, true] {
        for j in 0..span {
            let y = if bottom { rows - 1 - j } else { j };
            let row = &mut data[y * stride..(y + 1) * stride];
            let d = |i: usize| (i as f64 + 0.5 - pad as f64) / scale;
            for i in 0..span {
                let a = shade(d(i), d(j), r as f64, bottom, dark, scale);
                row[i] = a;
                row[stride - 1 - i] = a;
            }
            let fill = row[span - 1];
            if fill != 0 {
                row[span..stride - span].fill(fill);
            }
        }
    }
    for j in span..rows - span {
        data.copy_within((span - 1) * stride..span * stride, j * stride);
    }
}

unsafe fn paint(
    h: HWND,
    pos: POINT,
    w: i32,
    height: i32,
    pad: i32,
    r: i32,
    dark: bool,
    scale: f64,
) -> bool {
    let size = SIZE {
        cx: w + 2 * pad,
        cy: height + 2 * pad,
    };
    let count = i64::from(size.cx) * i64::from(size.cy);
    if w <= 0 || height <= 0 || !(1..=32_000_000).contains(&count) {
        return false;
    }
    let dc = CreateCompatibleDC(null_mut());
    if dc.is_null() {
        return false;
    }
    let mut info = BITMAPINFO::default();
    info.bmiHeader.biSize = size_of::<BITMAPINFOHEADER>() as u32;
    info.bmiHeader.biWidth = size.cx;
    info.bmiHeader.biHeight = -size.cy;
    info.bmiHeader.biPlanes = 1;
    info.bmiHeader.biBitCount = 32;
    info.bmiHeader.biCompression = BI_RGB;
    let mut bits = null_mut();
    let bitmap = CreateDIBSection(dc, &info, DIB_RGB_COLORS, &mut bits, null_mut(), 0);
    if bitmap.is_null() || bits.is_null() {
        if !bitmap.is_null() {
            DeleteObject(bitmap);
        }
        DeleteDC(dc);
        return false;
    }
    // SAFETY: a top-down 32 bpp DIB has an aligned 4 * cx byte stride,
    // is exclusively owned by this call and is not yet selected into a DC.
    let pixels = std::slice::from_raw_parts_mut(bits.cast::<u32>(), count as usize);
    raster(pixels, size.cx as usize, pad as usize, r, dark, scale);
    let old = SelectObject(dc, bitmap);
    let blend = BLENDFUNCTION {
        BlendOp: AC_SRC_OVER as u8,
        BlendFlags: 0,
        SourceConstantAlpha: 255,
        AlphaFormat: AC_SRC_ALPHA as u8,
    };
    let ok = UpdateLayeredWindow(
        h,
        null_mut(),
        &pos,
        &size,
        dc,
        &POINT::default(),
        0,
        &blend,
        ULW_ALPHA,
    );
    SelectObject(dc, old);
    DeleteObject(bitmap);
    DeleteDC(dc);
    ok != 0
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn native_mask_keeps_the_antialias_band_in_all_four_corners() {
        for r in [16, 18, 20, 23, 25, 32, 36, 40] {
            let mask = outer_mask(1200, 800, r);
            assert!(!mask.is_null());
            unsafe {
                assert_eq!(PtInRegion(mask, 0, 0), 0);
                for x in 0..r {
                    for y in 0..r {
                        let dx = (r - x) as f64 - 0.5;
                        let dy = (r - y) as f64 - 0.5;
                        if dx.hypot(dy) <= r as f64 + 0.5 {
                            for xx in [x, 1199 - x] {
                                for yy in [y, 799 - y] {
                                    assert_ne!(PtInRegion(mask, xx, yy), 0, "r={r} x={xx} y={yy}");
                                }
                            }
                        }
                    }
                }
                DeleteObject(mask);
            }
        }
    }

    #[test]
    fn the_shadow_has_no_opaque_centre_or_click_surface() {
        for (pad, scale) in [(60, 1.0), (75, 1.25), (120, 2.0)] {
            let mut pixels = vec![1; 800 * 600];
            raster(&mut pixels, 800, pad, 18, false, scale);
            assert_eq!(pixels[300 * 800 + 400], 0);
            assert_eq!(pixels[0], 0);
            assert!(pixels[300 * 800 + pad - 2] >> 24 > 0);
            assert_eq!(
                pixels[300 * 800 + pad - 2],
                pixels[300 * 800 + 799 - (pad - 2)]
            );
            assert!(pixels[(600 - pad) * 800 + 400] > pixels[(pad - 1) * 800 + 400]);
        }
    }
}
