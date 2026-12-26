//! Serein's experimental native Rust presentation layer.
mod design;
pub use design::{Appearance, Preset};

#[cfg(feature = "egui")]
pub use eframe::{self, egui};
#[cfg(feature = "egui")]
pub mod ui;
