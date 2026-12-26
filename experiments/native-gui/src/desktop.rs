#![cfg_attr(windows, windows_subsystem = "windows")]

use serein_native::{eframe, egui};
use serein_native_lab::Desktop;
use std::{env, path::PathBuf};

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
    let app = Desktop::open(&dir, probe)?;
    let options = eframe::NativeOptions {
        viewport: egui::ViewportBuilder::default()
            .with_icon(app.window_icon())
            .with_inner_size([720.0, 520.0])
            .with_min_inner_size([560.0, 400.0]),
        renderer: eframe::Renderer::Glow,
        persist_window: false,
        ..Default::default()
    };
    eframe::run_native(
        "拾光 · Serein Native Lab",
        options,
        Box::new(move |cc| {
            app.configure(&cc.egui_ctx);
            Ok(Box::new(app))
        }),
    )?;
    Ok(())
}
