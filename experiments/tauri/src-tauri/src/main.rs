#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod outline;

use serde::Serialize;
use tauri::{Manager, WebviewUrl, WebviewWindow, WebviewWindowBuilder, WindowEvent};

#[derive(Serialize)]
struct Metrics {
    width: u32,
    height: u32,
    scale: f64,
    maximized: bool,
    snapped: bool,
    shaped: bool,
    shadow: bool,
}

#[tauri::command]
fn frame(window: WebviewWindow, edge: &str, dark: bool, reveal: bool) -> Result<Metrics, String> {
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
fn caption(window: WebviewWindow, action: &str) -> Result<(), String> {
    match action {
        "ready" => window.show(),
        "minimize" => window.minimize(),
        "maximize" if window.is_maximized().unwrap_or(false) => window.unmaximize(),
        "maximize" => window.maximize(),
        "drag" => window.start_dragging(),
        "close" => window.close(),
        _ => return Err("Unknown window action".into()),
    }
    .map_err(|e| e.to_string())
}

#[tauri::command]
async fn preview(window: WebviewWindow) -> Result<bool, String> {
    if window.label() != "main" {
        return Ok(false);
    }
    let app = window.app_handle();
    if let Some(w) = app.get_webview_window("preview") {
        w.unminimize().map_err(|e| e.to_string())?;
        w.set_focus().map_err(|e| e.to_string())?;
        return Ok(true);
    }
    WebviewWindowBuilder::new(app, "preview", WebviewUrl::App("index.html".into()))
        .title("Serein · Preview")
        .visible(false)
        .decorations(false)
        .shadow(false)
        .transparent(true)
        .disable_drag_drop_handler()
        .inner_size(720.0, 520.0)
        .min_inner_size(560.0, 400.0)
        .center()
        .build()
        .map_err(|e| e.to_string())?;
    Ok(true)
}

#[tauri::command]
async fn save_text(
    window: WebviewWindow,
    name: String,
    format: String,
    text: String,
) -> &'static str {
    if window.label() != "main"
        || !matches!(format.as_str(), "css" | "json")
        || text.encode_utf16().count() > 8192
        || name.encode_utf16().count() > 64
    {
        return "error";
    }
    let clean: String = name
        .chars()
        .map(|c| {
            if c.is_control() || "\\/:*?\"<>|".contains(c) {
                '-'
            } else {
                c
            }
        })
        .collect();
    let clean = clean.trim().trim_end_matches(['.', ' ']);
    let stem = if clean.is_empty() { "serein" } else { clean };
    // Only the native chooser supplies a path. A renderer cannot choose the destination.
    let Some(path) = rfd::AsyncFileDialog::new()
        .set_parent(&window)
        .set_file_name(format!("{stem}.{format}"))
        .add_filter(format.to_ascii_uppercase(), &[&format])
        .save_file()
        .await
    else {
        return "cancel";
    };
    let ext = path
        .path()
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("");
    if !ext.eq_ignore_ascii_case(&format) || path.write(text.as_bytes()).await.is_err() {
        return "error";
    }
    "ok"
}

fn main() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![frame, caption, preview, save_text])
        .on_window_event(|window, event| {
            match event {
                WindowEvent::Destroyed => outline::changed(window.label(), true),
                WindowEvent::Moved(_)
                | WindowEvent::Resized(_)
                | WindowEvent::Focused(_)
                | WindowEvent::ScaleFactorChanged { .. } => outline::changed(window.label(), false),
                _ => {}
            }
            if window.label() == "main" && matches!(event, WindowEvent::Destroyed) {
                if let Some(w) = window.get_webview_window("preview") {
                    let _ = w.close();
                }
            }
        })
        .run(tauri::generate_context!())
        .expect("Failed to start Serein Atelier Lab");
}
