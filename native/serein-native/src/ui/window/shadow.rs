//! An owned, click-through shadow for the 18 DIP frame. Windows clips its native
//! shadow to the smaller system radius. The bitmap is rebuilt on resize only.
use std::{mem::size_of, ptr};
use windows_sys::Win32::{
    Foundation::{HWND, POINT, RECT, SIZE},
    Graphics::Gdi::*,
    UI::WindowsAndMessaging::*,
};

const LAYER: *const u8 = c"Serein.Native.Shadow.v1".as_ptr().cast();
const STYLE: *const u8 = c"Serein.Native.ShadowStyle.v1".as_ptr().cast();
const PAD: f32 = 48.;

fn ink(x: f32, y: f32, bottom: bool, dark: bool) -> u32 {
    let distance = |height: f32| (18. - x).max(0.).hypot((18. - height).max(0.)) - 18.;
    let edge = distance(y);
    if edge < -0.5 {
        return 0;
    }
    let soft = |d: f32, sigma: f32| {
        let t = d / sigma;
        0.5 - 0.5 * (0.797885 * t * (1. + 0.044715 * t * t)).tanh()
    };
    let (strength, near, sigma, offset) = if dark {
        (0.42, 0.24, 18., 12.)
    } else {
        (0.19, 0.10, 16., 10.)
    };
    let sign = if bottom { 1. } else { -1. };
    let ambient = strength * soft(distance(y + sign * offset) + offset / 2., sigma);
    let contact = near * soft(distance(y + sign * 3.) + 2., 4.5);
    let alpha =
        (255. * (0.5 + edge).min(1.) * (1. - (1. - ambient) * (1. - contact))).round() as u32;
    alpha << 24
}

// Fill a top-down DIB. Mirror the corners and stretch the straight portions.
fn paint(buf: &mut [u32], width: usize, height: usize, pad: usize, scale: f32, dark: bool) {
    let cap = pad + (32. * scale).ceil() as usize;
    let span = cap.min(width / 2);
    let depth = cap.min(height / 2);
    let dip = |v: usize| (v as f32 + 0.5 - pad as f32) / scale;
    for top in 0..depth {
        for bottom in [false, true] {
            let row = if bottom { height - 1 - top } else { top };
            let line = &mut buf[row * width..(row + 1) * width];
            for x in 0..span {
                let pixel = ink(dip(x), dip(top), bottom, dark);
                line[x] = pixel;
                line[width - 1 - x] = pixel;
            }
            line[span..width - span].fill(ink(18., dip(top), bottom, dark));
        }
    }
    if depth > 0 {
        for row in depth..height - depth {
            buf.copy_within((depth - 1) * width..depth * width, row * width);
        }
    }
}

pub(super) unsafe fn detach(owner: HWND) {
    unsafe {
        let layer = RemovePropA(owner, LAYER);
        if !layer.is_null() && GetWindow(layer, GW_OWNER) == owner {
            DestroyWindow(layer);
        }
    }
}

// SAFETY: called on the owner's GUI thread. The popup is destroyed with its
// owner. Put no Rust references in the window data or across message dispatch.
pub(super) unsafe fn follow(owner: HWND, scale_key: usize, dark: bool) {
    unsafe {
        let mut layer = GetPropA(owner, LAYER);
        if !layer.is_null() && GetWindow(layer, GW_OWNER) != owner {
            return;
        }
        if IsIconic(owner) != 0 || IsZoomed(owner) != 0 || IsWindowVisible(owner) == 0 {
            if !layer.is_null() {
                ShowWindow(layer, SW_HIDE);
            }
            return;
        }
        let mut rect = RECT::default();
        if GetWindowRect(owner, &mut rect) == 0 {
            return;
        }
        let scale = scale_key as f32 / 1024.;
        let pad = (PAD * scale).round() as i32;
        let size = SIZE {
            cx: rect.right - rect.left + 2 * pad,
            cy: rect.bottom - rect.top + 2 * pad,
        };
        let pos = POINT {
            x: rect.left - pad,
            y: rect.top - pad,
        };
        if size.cx <= 2 * pad || size.cy <= 2 * pad || size.cx.saturating_mul(size.cy) > 32_000_000
        {
            if !layer.is_null() {
                ShowWindow(layer, SW_HIDE);
            }
            return;
        }
        if layer.is_null() {
            layer = CreateWindowExW(
                WS_EX_LAYERED | WS_EX_NOACTIVATE | WS_EX_TOOLWINDOW | WS_EX_TRANSPARENT,
                windows_sys::w!("STATIC"),
                ptr::null(),
                WS_POPUP,
                0,
                0,
                0,
                0,
                owner,
                ptr::null_mut(),
                ptr::null_mut(),
                ptr::null(),
            );
            if layer.is_null() {
                return;
            }
            if SetPropA(owner, LAYER, layer) == 0 {
                DestroyWindow(layer);
                return;
            }
        }
        let style = scale_key * 2 + usize::from(dark);
        let mut old = RECT::default();
        if GetWindowRect(layer, &mut old) != 0
            && old.right - old.left == size.cx
            && old.bottom - old.top == size.cy
            && GetPropA(layer, STYLE) as usize == style
        {
            if pos.x != old.left || pos.y != old.top || IsWindowVisible(layer) == 0 {
                SetWindowPos(
                    layer,
                    ptr::null_mut(),
                    pos.x,
                    pos.y,
                    0,
                    0,
                    SWP_NOSIZE | SWP_NOZORDER | SWP_NOACTIVATE | SWP_SHOWWINDOW,
                );
            }
            return;
        }
        let info = BITMAPINFO {
            bmiHeader: BITMAPINFOHEADER {
                biSize: size_of::<BITMAPINFOHEADER>() as u32,
                biWidth: size.cx,
                biHeight: -size.cy,
                biPlanes: 1,
                biBitCount: 32,
                ..Default::default()
            },
            ..Default::default()
        };
        let dc = CreateCompatibleDC(ptr::null_mut());
        if dc.is_null() {
            return;
        }
        let mut bits = ptr::null_mut();
        let bitmap = CreateDIBSection(dc, &info, DIB_RGB_COLORS, &mut bits, ptr::null_mut(), 0);
        if !bitmap.is_null() && !bits.is_null() {
            // The checked dimensions above are positive, 32-bit BGRA has no row padding.
            let buf =
                std::slice::from_raw_parts_mut(bits.cast::<u32>(), (size.cx * size.cy) as usize);
            paint(
                buf,
                size.cx as usize,
                size.cy as usize,
                pad as usize,
                scale,
                dark,
            );
            let prev = SelectObject(dc, bitmap);
            let blend = BLENDFUNCTION {
                BlendOp: AC_SRC_OVER as u8,
                BlendFlags: 0,
                SourceConstantAlpha: 255,
                AlphaFormat: AC_SRC_ALPHA as u8,
            };
            if UpdateLayeredWindow(
                layer,
                ptr::null_mut(),
                &pos,
                &size,
                dc,
                &POINT::default(),
                0,
                &blend,
                ULW_ALPHA,
            ) != 0
            {
                SetPropA(layer, STYLE, style as _);
                if IsWindowVisible(layer) == 0 {
                    ShowWindow(layer, SW_SHOWNOACTIVATE);
                }
            } else {
                ShowWindow(layer, SW_HIDE);
            }
            SelectObject(dc, prev);
        }
        if !bitmap.is_null() {
            DeleteObject(bitmap);
        }
        DeleteDC(dc);
    }
}
#[test]
fn shadow_has_an_open_center_and_symmetric_edges() {
    for scale in [1., 1.25, 1.5, 2.] {
        let mut buf = vec![u32::MAX; 641 * 451];
        let pad = (PAD * scale).round() as usize;
        paint(&mut buf, 641, 451, pad, scale, true);
        let at = |x: usize, y: usize| buf[y * 641usize + x];
        assert_eq!(at(320usize, 225usize), 0);
        assert!(at(pad - 2, 225usize) > 0);
        assert_eq!(at(pad - 2, 225usize), at(642 - pad, 225usize));
        assert!(at(320, 451 - pad) > at(320, pad - 1));
    }
}
