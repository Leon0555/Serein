//! Per-application storage. Leave the component library free of disk policy.
use serein_native::Mode;
use std::{
    fs, io,
    path::{Path, PathBuf},
};

pub fn viewport() -> serein_native::egui::ViewportBuilder {
    let icon = serein_native::eframe::icon_data::from_png_bytes(include_bytes!(concat!(
        env!("OUT_DIR"),
        "/window.png"
    )))
    .expect("Embedded window icon");
    serein_native::egui::ViewportBuilder::default().with_icon(icon)
}

pub fn preferences() -> PathBuf {
    std::env::var_os("LOCALAPPDATA")
        .map(PathBuf::from)
        .unwrap_or_else(std::env::temp_dir)
        .join(env!("CARGO_PKG_NAME"))
        .join("mode.json")
}

pub fn load(path: &Path) -> io::Result<Mode> {
    match fs::read(path) {
        Ok(bytes) => Ok(serde_json::from_slice(&bytes)?),
        Err(e) if e.kind() == io::ErrorKind::NotFound => Ok(Mode::System),
        Err(e) => Err(e),
    }
}

pub fn save(path: &Path, mode: Mode) -> io::Result<()> {
    let parent = path.parent().ok_or(io::ErrorKind::InvalidInput)?;
    fs::create_dir_all(parent)?;
    let mut tmp = tempfile::NamedTempFile::new_in(parent)?;
    serde_json::to_writer(&mut tmp, &mode)?;
    tmp.as_file().sync_all()?;
    tmp.persist(path)?;
    Ok(())
}
