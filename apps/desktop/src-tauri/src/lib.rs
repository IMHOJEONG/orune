pub mod agents;
pub mod ai;
pub mod commands;
pub mod context;
pub mod harness;
pub mod os;
pub mod policy;
pub mod storage;

pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            commands::get_app_status,
            commands::preview_command,
            commands::execute_command
        ])
        .run(tauri::generate_context!())
        .expect("failed to run Orune desktop app");
}
