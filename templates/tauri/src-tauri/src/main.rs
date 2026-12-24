#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

#[path = "../../node_modules/@serein/tauri/native/mod.rs"]
mod desktop;

// Add project commands here. Framework upgrades only replace the adapter in vendor/.
#[tauri::command]
fn app_info(app: tauri::AppHandle) -> AppInfo {
    AppInfo {
        id: app.config().identifier.clone(),
        version: app.package_info().version.to_string(),
    }
}

#[derive(serde::Serialize)]
struct AppInfo {
    id: String,
    version: String,
}

fn main() {
    let project: serde_json::Value =
        serde_json::from_str(include_str!("../../project.json")).expect("Invalid project.json");
    let tray = project["features"]["tray"] == true && project["features"]["settings"] == true;
    desktop::builder(tray)
        .invoke_handler(tauri::generate_handler![
            app_info,
            desktop::initial_size,
            desktop::frame,
            desktop::caption,
            desktop::tray_preferences,
        ])
        .run(tauri::generate_context!())
        .expect("Unable to start the desktop application");
}
