use serde::Serialize;
use tauri::{App, Emitter, Manager};

const OPEN_COMMAND_PALETTE_EVENT: &str = "orune:shortcut:open-command-palette";

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct ShortcutPayload {
    shortcut: &'static str,
    action: &'static str,
}

#[cfg(desktop)]
pub fn setup_global_shortcuts(app: &mut App) -> tauri::Result<()> {
    use tauri_plugin_global_shortcut::{
        Code, GlobalShortcutExt, Modifiers, Shortcut, ShortcutState,
    };

    let open_palette_shortcut = Shortcut::new(
        Some(platform_primary_modifier() | Modifiers::SHIFT),
        Code::Space,
    );
    let registered_shortcut = open_palette_shortcut.clone();

    app.handle().plugin(
        tauri_plugin_global_shortcut::Builder::new()
            .with_handler(move |app, shortcut, event| {
                if shortcut != &open_palette_shortcut || event.state() != ShortcutState::Pressed {
                    return;
                }

                if let Some(window) = app.get_webview_window("main") {
                    let _ = window.show();
                    let _ = window.unminimize();
                    let _ = window.set_focus();
                    let _ = window.emit(
                        OPEN_COMMAND_PALETTE_EVENT,
                        ShortcutPayload {
                            shortcut: OPEN_COMMAND_PALETTE_SHORTCUT_LABEL,
                            action: "open-command-palette",
                        },
                    );
                }
            })
            .build(),
    )?;

    if let Err(error) = app.global_shortcut().register(registered_shortcut) {
        tracing::warn!(%error, "failed to register Orune global shortcut");
    }

    Ok(())
}

#[cfg(not(desktop))]
pub fn setup_global_shortcuts(_app: &mut App) -> tauri::Result<()> {
    Ok(())
}

#[cfg(target_os = "macos")]
const OPEN_COMMAND_PALETTE_SHORTCUT_LABEL: &str = "Command+Shift+Space";

#[cfg(not(target_os = "macos"))]
const OPEN_COMMAND_PALETTE_SHORTCUT_LABEL: &str = "Control+Shift+Space";

#[cfg(all(desktop, target_os = "macos"))]
fn platform_primary_modifier() -> tauri_plugin_global_shortcut::Modifiers {
    tauri_plugin_global_shortcut::Modifiers::SUPER
}

#[cfg(all(desktop, not(target_os = "macos")))]
fn platform_primary_modifier() -> tauri_plugin_global_shortcut::Modifiers {
    tauri_plugin_global_shortcut::Modifiers::CONTROL
}
