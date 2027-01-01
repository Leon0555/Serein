//! Window and tray implementation for a Serein desktop app on Windows 11 x64.
mod outline;

use serde::{Deserialize, Serialize};
use std::sync::{
    atomic::{AtomicBool, Ordering},
    Mutex,
};
use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Manager, WebviewWindow, WindowEvent, Wry,
};
use windows_sys::Win32::UI::WindowsAndMessaging::{
    MessageBoxW, IDNO, IDYES, MB_ICONQUESTION, MB_YESNOCANCEL,
};

const TRAY_ID: &str = "serein-main";

#[derive(Clone, Copy, Debug, Default, Deserialize, PartialEq, Serialize)]
#[serde(rename_all = "lowercase")]
pub(crate) enum Action {
    #[default]
    Quit,
    Tray,
    Ask,
}

#[derive(Clone, Copy, Debug, Default, Serialize)]
pub(crate) struct Preferences {
    enabled: bool,
    action: Action,
}

impl Preferences {
    fn effective(enabled: bool, action: Action) -> Self {
        Self {
            enabled,
            action: if enabled { action } else { Action::Quit },
        }
    }
}

#[derive(Default)]
struct Desktop {
    tray_allowed: bool,
    revealed: AtomicBool,
    system_frame: AtomicBool,
    current: Mutex<(Preferences, bool)>,
}

// Independent of the renderer and of the IPC handshake. A failed WebView
// must still have a system close button. Never reopen a parked tray window.
fn arm_startup_guard(app: AppHandle) {
    std::thread::spawn(move || {
        std::thread::sleep(std::time::Duration::from_secs(12));
        let handle = app.clone();
        let _ = app.run_on_main_thread(move || {
            let state = handle.state::<Desktop>();
            if state.revealed.load(Ordering::Acquire) {
                return;
            }
            let Some(main) = handle.get_webview_window("main") else {
                return;
            };
            if main.is_visible().unwrap_or(true) {
                return;
            }
            if main.set_decorations(true).is_ok() {
                state.system_frame.store(true, Ordering::Release);
            }
            let _ = main.show();
        });
    });
}

fn restore(app: &AppHandle) {
    if let Some(main) = app.get_webview_window("main") {
        let was_hidden = !main.is_visible().unwrap_or(true);
        let _ = main.show();
        if main.is_minimized().unwrap_or(false) {
            let _ = main.unminimize();
        }
        let _ = main.set_focus();
        // Hiding a WebView to the tray need not fire a second DOM visibility
        // event on return. Reconcile the companion HWND on its owner thread.
        if was_hidden {
            let _ = main.run_on_main_thread(|| outline::changed("main", false));
        }
    }
}

fn configure_tray(app: &AppHandle, enabled: bool, english: bool) -> tauri::Result<()> {
    let existing = app.tray_by_id(TRAY_ID);
    if !enabled {
        if let Some(tray) = existing {
            tray.set_visible(false)?;
        }
        return Ok(());
    }
    let (open, quit) = if english {
        ("Show window", "Quit")
    } else {
        ("显示窗口", "退出")
    };
    let show = MenuItem::with_id(app, "serein.show", open, true, None::<&str>)?;
    let exit = MenuItem::with_id(app, "serein.exit", quit, true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&show, &exit])?;
    if let Some(tray) = existing {
        tray.set_menu(Some(menu))?;
        return tray.set_visible(true);
    }
    let mut builder = TrayIconBuilder::with_id(TRAY_ID)
        .tooltip(&app.package_info().name)
        .menu(&menu)
        .show_menu_on_left_click(false);
    if let Some(icon) = app.default_window_icon() {
        builder = builder.icon(icon.clone());
    }
    builder.build(app)?;
    Ok(())
}

#[tauri::command]
pub(crate) fn tray_preferences(
    window: WebviewWindow,
    enabled: bool,
    action: Action,
    language: &str,
) -> Result<Preferences, String> {
    let app = window.app_handle();
    let state = app.state::<Desktop>();
    if window.label() != "main" || (enabled && !state.tray_allowed) {
        return Err("Tray not enabled in this project".into());
    }
    let english = language == "en";
    let (previous, was_english) = *state.current.lock().map_err(|e| e.to_string())?;
    if enabled != previous.enabled || (enabled && english != was_english) {
        if enabled && app.default_window_icon().is_none() {
            return Err("No application icon".into());
        }
        configure_tray(app, enabled, english).map_err(|e| e.to_string())?;
    }
    let next = Preferences::effective(enabled, action);
    *state.current.lock().map_err(|e| e.to_string())? = (next, english);
    Ok(next)
}

fn confirm(window: &tauri::Window, english: bool) -> Option<Action> {
    let hwnd = window.hwnd().ok()?.0;
    let text = if english {
        windows_sys::core::w!("Keep running in the tray?\nYes: minimize to tray. No: quit.")
    } else {
        windows_sys::core::w!("是否继续在托盘运行？\n选择“是”收至托盘，选择“否”退出应用。")
    };
    let title: Vec<u16> = window
        .app_handle()
        .package_info()
        .name
        .encode_utf16()
        .chain([0])
        .collect();
    // SAFETY: HWND belongs to this live window. Both strings are NUL-terminated for the call.
    match unsafe { MessageBoxW(hwnd, text, title.as_ptr(), MB_YESNOCANCEL | MB_ICONQUESTION) } {
        IDYES => Some(Action::Tray),
        IDNO => Some(Action::Quit),
        _ => None,
    }
}

// Apply the last normal size before showing the first frame. Use the current
// work area, not the full display bounds (which would cover the taskbar).
#[tauri::command]
pub(crate) fn initial_size(
    window: WebviewWindow,
    width: Option<u32>,
    height: Option<u32>,
) -> Result<(), String> {
    if window.label() != "main" || window.is_visible().map_err(|e| e.to_string())? {
        return Ok(());
    }
    let Some(monitor) = window.current_monitor().map_err(|e| e.to_string())? else {
        return Ok(());
    };
    let Some(cfg) = window.config().app.windows.iter().find(|w| w.label == "main") else {
        return Ok(());
    };
    let area = monitor.work_area();
    let size = area.size.to_logical::<f64>(monitor.scale_factor());
    let min_w = cfg.min_width.unwrap_or(1.0).min(size.width);
    let min_h = cfg.min_height.unwrap_or(1.0).min(size.height);
    let w = width
        .map(f64::from)
        .unwrap_or(cfg.width)
        .clamp(min_w, size.width);
    let h = height
        .map(f64::from)
        .unwrap_or(cfg.height)
        .clamp(min_h, size.height);
    window
        .set_min_size(Some(tauri::LogicalSize::new(min_w, min_h)))
        .map_err(|e| e.to_string())?;
    window
        .set_size(tauri::LogicalSize::new(w, h))
        .map_err(|e| e.to_string())?;
    let left = area.position.x + ((size.width - w) * monitor.scale_factor() / 2.0).round() as i32;
    let top = area.position.y + ((size.height - h) * monitor.scale_factor() / 2.0).round() as i32;
    window
        .set_position(tauri::PhysicalPosition::new(left, top))
        .map_err(|e| e.to_string())
}

#[derive(Serialize)]
pub(crate) struct Metrics {
    width: u32,
    height: u32,
    scale: f64,
    maximized: bool,
    snapped: bool,
    shaped: bool,
    shadow: bool,
}

#[tauri::command]
pub(crate) fn frame(
    window: WebviewWindow,
    edge: &str,
    dark: bool,
    reveal: bool,
) -> Result<Metrics, String> {
    if window.label() != "main" {
        return Err("Unexpected window".into());
    }
    if !matches!(edge, "native" | "16" | "18" | "20") {
        return Err("Invalid window outline".into());
    }
    let scale = window.scale_factor().map_err(|e| e.to_string())?;
    let size = window
        .inner_size()
        .map_err(|e| e.to_string())?
        .to_logical::<u32>(scale);
    let maximized = window.is_maximized().map_err(|e| e.to_string())?;
    let radius = edge.parse::<i32>().unwrap_or(0);
    let hwnd = window.hwnd().map_err(|e| e.to_string())?.0;
    let mode = outline::apply(window.label(), hwnd, radius, dark, reveal);
    if mode.native_changed {
        window.set_shadow(radius == 0).map_err(|e| e.to_string())?;
    }
    Ok(Metrics {
        width: size.width,
        height: size.height,
        scale,
        maximized,
        snapped: mode.snapped,
        shaped: mode.shaped,
        shadow: mode.shadow,
    })
}

#[tauri::command]
pub(crate) fn caption(window: WebviewWindow, action: &str) -> Result<(), String> {
    if window.label() != "main" {
        return Err("Unexpected window".into());
    }
    match action {
        "ready" => {
            let state = window.state::<Desktop>();
            if state.system_frame.swap(false, Ordering::AcqRel) {
                let _ = window.set_decorations(false);
            }
            window.show().map(|()| state.revealed.store(true, Ordering::Release))
        }
        "minimize" => window.minimize(),
        "maximize" if window.is_maximized().unwrap_or(false) => window.unmaximize(),
        "maximize" => window.maximize(),
        "drag" => window.start_dragging(),
        "close" => window.close(),
        _ => return Err("Unknown window action".into()),
    }
    .map_err(|e| e.to_string())
}

pub(crate) fn builder(tray_allowed: bool) -> tauri::Builder<Wry> {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _, _| restore(app)))
        .manage(Desktop {
            tray_allowed,
            ..Default::default()
        })
        .setup(|app| {
            arm_startup_guard(app.handle().clone());
            Ok(())
        })
        .on_menu_event(|app, event| match event.id().as_ref() {
            "serein.show" => restore(app),
            "serein.exit" => app.exit(0),
            _ => {}
        })
        .on_tray_icon_event(|app, event| {
            if matches!(
                event,
                TrayIconEvent::Click {
                    button: MouseButton::Left,
                    button_state: MouseButtonState::Up,
                    ..
                }
            ) && event.id() == &tauri::tray::TrayIconId::new(TRAY_ID)
            {
                restore(app);
            }
        })
        .on_window_event(|window, event| {
            if window.label() != "main" {
                return;
            }
            match event {
                WindowEvent::CloseRequested { api, .. } => {
                    let app = window.app_handle();
                    let state = app.state::<Desktop>();
                    let Ok((prefs, english)) = state.current.lock().map(|value| *value) else {
                        return;
                    };
                    if !prefs.enabled || app.tray_by_id(TRAY_ID).is_none() {
                        return;
                    }
                    let choice = match prefs.action {
                        Action::Ask => confirm(window, english),
                        value => Some(value),
                    };
                    match choice {
                        Some(Action::Quit) => {}
                        Some(Action::Tray) => {
                            api.prevent_close();
                            if window.hide().is_ok() {
                                outline::changed(window.label(), false);
                            }
                        }
                        _ => api.prevent_close(),
                    }
                }
                WindowEvent::Destroyed => outline::changed(window.label(), true),
                WindowEvent::Moved(_)
                | WindowEvent::Resized(_)
                | WindowEvent::Focused(_)
                | WindowEvent::ScaleFactorChanged { .. } => outline::changed(window.label(), false),
                _ => {}
            }
        })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn hiding_a_tray_icon_cancels_background_close() {
        assert_eq!(
            Preferences::effective(false, Action::Tray).action,
            Action::Quit
        );
        assert_eq!(
            Preferences::effective(false, Action::Ask).action,
            Action::Quit
        );
        assert_eq!(
            Preferences::effective(true, Action::Tray).action,
            Action::Tray
        );
    }
}
