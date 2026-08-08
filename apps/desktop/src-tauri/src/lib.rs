pub mod agents;
pub mod ai;
pub mod commands;
pub mod context;
pub mod credentials;
pub mod harness;
pub mod os;
pub mod policy;
pub mod runtime;
pub mod shortcuts;
pub mod storage;

pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            shortcuts::setup_global_shortcuts(app)?;
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::get_app_status,
            commands::capture_context,
            commands::capture_selected_text,
            commands::capture_clipboard_preview,
            commands::capture_screenshot_reference,
            commands::preview_command,
            commands::approve_command_preview,
            commands::execute_command,
            commands::run_command_execution,
            credentials::save_provider_credential,
            credentials::get_provider_credential_status,
            credentials::delete_provider_credential,
            credentials::prepare_external_model_call,
            ai::run_openai_compatible_text_model,
            ai::run_ollama_text_model,
            ai::get_ollama_model_status
        ])
        .run(tauri::generate_context!())
        .expect("failed to run Orune desktop app");
}
