//! Serein Native · desktop components and independent design preferences.
#[allow(dead_code)]
#[rustfmt::skip]
mod catalog;
mod design;
mod save;
mod transfer;
pub use catalog::ShadowLayer;
pub use design::{Appearance, Density, Mode, Motion, Preferences, Preset};
pub use save::{Autosave, SaveState, Write};
pub use transfer::{Design, DesignError};

#[cfg(feature = "egui")]
pub use eframe::{self, egui};
#[cfg(feature = "egui")]
pub mod ui;
