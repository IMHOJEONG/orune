use serde::{Deserialize, Serialize};
#[cfg(not(test))]
use std::{
    fs,
    io::Write,
    process::{Command, Stdio},
    thread,
    time::{Duration, SystemTime, UNIX_EPOCH},
};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PlatformInfo {
    pub family: &'static str,
    pub os: &'static str,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct OsAdapterCommandDefinition {
    pub id: &'static str,
    pub command: &'static str,
    pub adapter_kind: &'static str,
    pub effect_kind: &'static str,
    pub target_ref_kind: &'static str,
    pub required_capability: Option<&'static str>,
    pub runtime_phase: &'static str,
    pub implementation_status: &'static str,
    pub requires_preview_gate: bool,
    pub requires_approval_gate: bool,
    pub requires_payload_preview: bool,
    pub stores_raw_context: bool,
}

pub const OS_ADAPTER_COMMAND_DEFINITIONS: &[OsAdapterCommandDefinition] = &[
    OsAdapterCommandDefinition {
        id: "local-transform-text",
        command: "transform_text",
        adapter_kind: "none",
        effect_kind: "none",
        target_ref_kind: "none",
        required_capability: None,
        runtime_phase: "local-preview",
        implementation_status: "unavailable",
        requires_preview_gate: false,
        requires_approval_gate: false,
        requires_payload_preview: false,
        stores_raw_context: false,
    },
    OsAdapterCommandDefinition {
        id: "macos-selected-text-reference",
        command: "summarize_selected_text",
        adapter_kind: "macos-selected-text",
        effect_kind: "context-read",
        target_ref_kind: "none",
        required_capability: None,
        runtime_phase: "context-capture",
        implementation_status: "production",
        requires_preview_gate: false,
        requires_approval_gate: false,
        requires_payload_preview: false,
        stores_raw_context: false,
    },
    OsAdapterCommandDefinition {
        id: "macos-user-selected-screenshot",
        command: "analyze_user_selected_screenshot",
        adapter_kind: "macos-screenshot",
        effect_kind: "context-read",
        target_ref_kind: "screenshot",
        required_capability: Some("screen.capture.user-selected"),
        runtime_phase: "context-capture",
        implementation_status: "production",
        requires_preview_gate: false,
        requires_approval_gate: false,
        requires_payload_preview: false,
        stores_raw_context: false,
    },
    OsAdapterCommandDefinition {
        id: "macos-clipboard-read",
        command: "read_clipboard",
        adapter_kind: "macos-clipboard",
        effect_kind: "clipboard-read",
        target_ref_kind: "clipboard",
        required_capability: Some("clipboard.read"),
        runtime_phase: "context-capture",
        implementation_status: "production",
        requires_preview_gate: false,
        requires_approval_gate: false,
        requires_payload_preview: false,
        stores_raw_context: false,
    },
    OsAdapterCommandDefinition {
        id: "macos-dragged-file-reference",
        command: "read_dragged_file",
        adapter_kind: "macos-file",
        effect_kind: "file-read",
        target_ref_kind: "file",
        required_capability: Some("file.read"),
        runtime_phase: "context-capture",
        implementation_status: "planned",
        requires_preview_gate: false,
        requires_approval_gate: false,
        requires_payload_preview: false,
        stores_raw_context: false,
    },
    OsAdapterCommandDefinition {
        id: "macos-clipboard-write",
        command: "copy_to_clipboard",
        adapter_kind: "macos-clipboard",
        effect_kind: "clipboard-write",
        target_ref_kind: "clipboard",
        required_capability: Some("clipboard.write"),
        runtime_phase: "runtime-adapter",
        implementation_status: "production",
        requires_preview_gate: true,
        requires_approval_gate: false,
        requires_payload_preview: true,
        stores_raw_context: false,
    },
    OsAdapterCommandDefinition {
        id: "macos-file-rename",
        command: "rename_file",
        adapter_kind: "macos-file",
        effect_kind: "file-write",
        target_ref_kind: "file",
        required_capability: Some("file.write"),
        runtime_phase: "runtime-adapter",
        implementation_status: "fake",
        requires_preview_gate: true,
        requires_approval_gate: true,
        requires_payload_preview: false,
        stores_raw_context: false,
    },
    OsAdapterCommandDefinition {
        id: "macos-file-create",
        command: "create_file",
        adapter_kind: "macos-file",
        effect_kind: "file-write",
        target_ref_kind: "file",
        required_capability: Some("file.write"),
        runtime_phase: "runtime-adapter",
        implementation_status: "fake",
        requires_preview_gate: true,
        requires_approval_gate: true,
        requires_payload_preview: false,
        stores_raw_context: false,
    },
    OsAdapterCommandDefinition {
        id: "macos-notification-send",
        command: "send_notification",
        adapter_kind: "macos-notification",
        effect_kind: "notification",
        target_ref_kind: "none",
        required_capability: Some("notification.send"),
        runtime_phase: "runtime-adapter",
        implementation_status: "production",
        requires_preview_gate: true,
        requires_approval_gate: false,
        requires_payload_preview: false,
        stores_raw_context: false,
    },
    OsAdapterCommandDefinition {
        id: "provider-external-message",
        command: "send_external_message",
        adapter_kind: "provider-external",
        effect_kind: "external-write",
        target_ref_kind: "external",
        required_capability: Some("external.write"),
        runtime_phase: "runtime-adapter",
        implementation_status: "unavailable",
        requires_preview_gate: true,
        requires_approval_gate: true,
        requires_payload_preview: true,
        stores_raw_context: false,
    },
    OsAdapterCommandDefinition {
        id: "blocked-system-action",
        command: "blocked_system_action",
        adapter_kind: "none",
        effect_kind: "none",
        target_ref_kind: "none",
        required_capability: None,
        runtime_phase: "blocked",
        implementation_status: "unavailable",
        requires_preview_gate: false,
        requires_approval_gate: true,
        requires_payload_preview: false,
        stores_raw_context: false,
    },
    OsAdapterCommandDefinition {
        id: "unsupported-intent",
        command: "unsupported_intent",
        adapter_kind: "none",
        effect_kind: "none",
        target_ref_kind: "none",
        required_capability: None,
        runtime_phase: "blocked",
        implementation_status: "unavailable",
        requires_preview_gate: false,
        requires_approval_gate: true,
        requires_payload_preview: false,
        stores_raw_context: false,
    },
];

pub fn platform_info() -> PlatformInfo {
    PlatformInfo {
        family: std::env::consts::FAMILY,
        os: std::env::consts::OS,
    }
}

pub fn production_adapter_definition(command: &str) -> Option<OsAdapterCommandDefinition> {
    OS_ADAPTER_COMMAND_DEFINITIONS
        .iter()
        .copied()
        .find(|definition| {
            definition.command == command && definition.runtime_phase == "runtime-adapter"
        })
}

pub fn is_fake_production_supported(command: &str) -> bool {
    production_adapter_definition(command)
        .map(|definition| definition.implementation_status == "fake")
        .unwrap_or(false)
}

pub fn is_real_production_supported(command: &str) -> bool {
    production_adapter_definition(command)
        .map(|definition| definition.implementation_status == "production")
        .unwrap_or(false)
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct OsAdapterExecutionResult {
    pub actual_status: &'static str,
    pub detail_code: &'static str,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct OsContextCaptureResult {
    pub actual_status: &'static str,
    pub detail_code: &'static str,
    pub preview: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct OsScreenshotCaptureResult {
    pub actual_status: &'static str,
    pub detail_code: &'static str,
    pub hash: Option<String>,
    pub byte_length: Option<u64>,
}

pub fn capture_selected_text_preview() -> OsContextCaptureResult {
    capture_selected_text()
}

pub fn capture_clipboard_preview() -> OsContextCaptureResult {
    capture_clipboard()
}

pub fn capture_user_selected_screenshot_reference() -> OsScreenshotCaptureResult {
    capture_user_selected_screenshot()
}

pub fn run_real_production_adapter(
    command: &str,
    payload: Option<&str>,
) -> OsAdapterExecutionResult {
    match command {
        "copy_to_clipboard" => copy_to_clipboard(payload),
        "send_notification" => send_notification(),
        _ => OsAdapterExecutionResult {
            actual_status: "adapter-unavailable",
            detail_code: "adapter-unavailable",
        },
    }
}

#[cfg(not(test))]
fn capture_selected_text() -> OsContextCaptureResult {
    if !cfg!(target_os = "macos") {
        return OsContextCaptureResult {
            actual_status: "failed",
            detail_code: "selected-text-platform-unavailable",
            preview: None,
        };
    }

    let previous_clipboard = match read_clipboard_text() {
        Ok(value) => value,
        Err(_) => {
            return OsContextCaptureResult {
                actual_status: "failed",
                detail_code: "selected-text-clipboard-snapshot-failed",
                preview: None,
            };
        }
    };
    let copy_status = Command::new("osascript")
        .arg("-e")
        .arg(r#"tell application "System Events" to keystroke "c" using command down"#)
        .status();

    if !matches!(copy_status, Ok(status) if status.success()) {
        restore_clipboard(&previous_clipboard);
        return OsContextCaptureResult {
            actual_status: "failed",
            detail_code: "selected-text-copy-failed",
            preview: None,
        };
    }

    thread::sleep(Duration::from_millis(120));

    let selected_text = read_clipboard_text().unwrap_or_default();
    restore_clipboard(&previous_clipboard);
    let preview = truncate_context_preview(&selected_text);

    if preview.is_empty() {
        return OsContextCaptureResult {
            actual_status: "failed",
            detail_code: "selected-text-empty",
            preview: None,
        };
    }

    OsContextCaptureResult {
        actual_status: "captured",
        detail_code: "selected-text-captured",
        preview: Some(preview),
    }
}

#[cfg(test)]
fn capture_selected_text() -> OsContextCaptureResult {
    OsContextCaptureResult {
        actual_status: "captured",
        detail_code: "selected-text-captured",
        preview: Some("Selected text from focused app".into()),
    }
}

#[cfg(not(test))]
fn capture_clipboard() -> OsContextCaptureResult {
    if !cfg!(target_os = "macos") {
        return OsContextCaptureResult {
            actual_status: "failed",
            detail_code: "clipboard-platform-unavailable",
            preview: None,
        };
    }

    let clipboard_text = match read_clipboard_text() {
        Ok(value) => value,
        Err(_) => {
            return OsContextCaptureResult {
                actual_status: "failed",
                detail_code: "clipboard-read-failed",
                preview: None,
            };
        }
    };
    let preview = truncate_context_preview(&clipboard_text);

    if preview.is_empty() {
        return OsContextCaptureResult {
            actual_status: "failed",
            detail_code: "clipboard-empty",
            preview: None,
        };
    }

    OsContextCaptureResult {
        actual_status: "captured",
        detail_code: "clipboard-captured",
        preview: Some(preview),
    }
}

#[cfg(test)]
fn capture_clipboard() -> OsContextCaptureResult {
    OsContextCaptureResult {
        actual_status: "captured",
        detail_code: "clipboard-captured",
        preview: Some("Clipboard text from pasteboard".into()),
    }
}

#[cfg(not(test))]
fn capture_user_selected_screenshot() -> OsScreenshotCaptureResult {
    if !cfg!(target_os = "macos") {
        return OsScreenshotCaptureResult {
            actual_status: "failed",
            detail_code: "screenshot-platform-unavailable",
            hash: None,
            byte_length: None,
        };
    }

    let mut path = std::env::temp_dir();
    let timestamp = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|duration| duration.as_nanos())
        .unwrap_or_default();
    path.push(format!("orune-screenshot-{timestamp}.png"));

    let capture_status = Command::new("screencapture")
        .arg("-i")
        .arg("-x")
        .arg(&path)
        .status();

    if !matches!(capture_status, Ok(status) if status.success()) {
        let _ = fs::remove_file(&path);
        return OsScreenshotCaptureResult {
            actual_status: "failed",
            detail_code: "screenshot-capture-failed",
            hash: None,
            byte_length: None,
        };
    }

    let Ok(bytes) = fs::read(&path) else {
        let _ = fs::remove_file(&path);
        return OsScreenshotCaptureResult {
            actual_status: "cancelled",
            detail_code: "screenshot-empty-or-cancelled",
            hash: None,
            byte_length: None,
        };
    };
    let _ = fs::remove_file(&path);

    if bytes.is_empty() {
        return OsScreenshotCaptureResult {
            actual_status: "cancelled",
            detail_code: "screenshot-empty-or-cancelled",
            hash: None,
            byte_length: None,
        };
    }

    OsScreenshotCaptureResult {
        actual_status: "captured",
        detail_code: "screenshot-captured",
        hash: Some(stable_bytes_hash(&bytes)),
        byte_length: Some(bytes.len() as u64),
    }
}

#[cfg(test)]
fn capture_user_selected_screenshot() -> OsScreenshotCaptureResult {
    OsScreenshotCaptureResult {
        actual_status: "captured",
        detail_code: "screenshot-captured",
        hash: Some("ref:screenshot-test".into()),
        byte_length: Some(2048),
    }
}

#[cfg(not(test))]
fn copy_to_clipboard(payload: Option<&str>) -> OsAdapterExecutionResult {
    if !cfg!(target_os = "macos") {
        return OsAdapterExecutionResult {
            actual_status: "failed",
            detail_code: "clipboard-platform-unavailable",
        };
    }

    let Some(payload) = payload else {
        return OsAdapterExecutionResult {
            actual_status: "failed",
            detail_code: "clipboard-payload-missing",
        };
    };

    let child = Command::new("pbcopy").stdin(Stdio::piped()).spawn();
    let mut child = match child {
        Ok(child) => child,
        Err(_) => {
            return OsAdapterExecutionResult {
                actual_status: "failed",
                detail_code: "clipboard-write-failed",
            };
        }
    };

    let Some(mut stdin) = child.stdin.take() else {
        return OsAdapterExecutionResult {
            actual_status: "failed",
            detail_code: "clipboard-write-failed",
        };
    };

    if stdin.write_all(payload.as_bytes()).is_err() {
        return OsAdapterExecutionResult {
            actual_status: "failed",
            detail_code: "clipboard-write-failed",
        };
    }

    drop(stdin);

    match child.wait() {
        Ok(status) if status.success() => OsAdapterExecutionResult {
            actual_status: "executed",
            detail_code: "clipboard-written",
        },
        _ => OsAdapterExecutionResult {
            actual_status: "failed",
            detail_code: "clipboard-write-failed",
        },
    }
}

#[cfg(test)]
fn copy_to_clipboard(payload: Option<&str>) -> OsAdapterExecutionResult {
    match payload {
        Some(_) => OsAdapterExecutionResult {
            actual_status: "executed",
            detail_code: "clipboard-written",
        },
        None => OsAdapterExecutionResult {
            actual_status: "failed",
            detail_code: "clipboard-payload-missing",
        },
    }
}

#[cfg(not(test))]
fn read_clipboard_text() -> Result<String, String> {
    let output = Command::new("pbpaste")
        .output()
        .map_err(|_| "clipboard-read-failed".to_string())?;

    if !output.status.success() {
        return Err("clipboard-read-failed".into());
    }

    Ok(String::from_utf8_lossy(&output.stdout).into_owned())
}

#[cfg(not(test))]
fn restore_clipboard(value: &str) {
    let _ = write_clipboard_text(value);
}

#[cfg(not(test))]
fn write_clipboard_text(value: &str) -> Result<(), String> {
    let mut child = Command::new("pbcopy")
        .stdin(Stdio::piped())
        .spawn()
        .map_err(|_| "clipboard-write-failed".to_string())?;
    let Some(mut stdin) = child.stdin.take() else {
        return Err("clipboard-write-failed".into());
    };

    stdin
        .write_all(value.as_bytes())
        .map_err(|_| "clipboard-write-failed".to_string())?;
    drop(stdin);

    match child.wait() {
        Ok(status) if status.success() => Ok(()),
        _ => Err("clipboard-write-failed".into()),
    }
}

#[cfg(not(test))]
fn truncate_context_preview(value: &str) -> String {
    const MAX_LENGTH: usize = 160;
    let normalized = value.split_whitespace().collect::<Vec<_>>().join(" ");

    normalized.chars().take(MAX_LENGTH).collect()
}

#[cfg(not(test))]
fn stable_bytes_hash(bytes: &[u8]) -> String {
    let mut hash = 0xcbf29ce484222325_u64;

    for byte in bytes {
        hash ^= u64::from(*byte);
        hash = hash.wrapping_mul(0x100000001b3);
    }

    format!("ref:{hash:016x}")
}

#[cfg(not(test))]
fn send_notification() -> OsAdapterExecutionResult {
    if !cfg!(target_os = "macos") {
        return OsAdapterExecutionResult {
            actual_status: "failed",
            detail_code: "notification-platform-unavailable",
        };
    }

    let status = Command::new("osascript")
        .arg("-e")
        .arg(r#"display notification "Command completed." with title "Orune""#)
        .status();

    match status {
        Ok(status) if status.success() => OsAdapterExecutionResult {
            actual_status: "executed",
            detail_code: "notification-sent",
        },
        _ => OsAdapterExecutionResult {
            actual_status: "failed",
            detail_code: "notification-send-failed",
        },
    }
}

#[cfg(test)]
fn send_notification() -> OsAdapterExecutionResult {
    OsAdapterExecutionResult {
        actual_status: "executed",
        detail_code: "notification-sent",
    }
}

#[cfg(test)]
mod tests {
    use super::{
        capture_clipboard_preview, capture_selected_text_preview,
        capture_user_selected_screenshot_reference, is_fake_production_supported,
        is_real_production_supported, production_adapter_definition, run_real_production_adapter,
        OS_ADAPTER_COMMAND_DEFINITIONS,
    };
    use serde_json::Value;

    #[test]
    fn adapter_definitions_do_not_store_raw_context() {
        assert!(!OS_ADAPTER_COMMAND_DEFINITIONS.is_empty());

        for definition in OS_ADAPTER_COMMAND_DEFINITIONS {
            assert!(
                !definition.stores_raw_context,
                "{} must not store raw context",
                definition.id
            );
        }
    }

    #[test]
    fn context_capture_adapters_are_not_runtime_supported_yet() {
        for command in [
            "summarize_selected_text",
            "analyze_user_selected_screenshot",
            "read_clipboard",
        ] {
            assert!(
                !is_fake_production_supported(command),
                "{command} is context capture, not a fake production effect"
            );
        }
    }

    #[test]
    fn selected_text_context_capture_adapter_is_production_ready() {
        let definition = OS_ADAPTER_COMMAND_DEFINITIONS
            .iter()
            .find(|definition| definition.command == "summarize_selected_text")
            .expect("selected text adapter definition");
        let result = capture_selected_text_preview();

        assert_eq!(definition.runtime_phase, "context-capture");
        assert_eq!(definition.implementation_status, "production");
        assert!(!is_fake_production_supported("summarize_selected_text"));
        assert!(!is_real_production_supported("summarize_selected_text"));
        assert_eq!(result.actual_status, "captured");
        assert_eq!(result.detail_code, "selected-text-captured");
        assert_eq!(
            result.preview.as_deref(),
            Some("Selected text from focused app")
        );
    }

    #[test]
    fn screenshot_context_capture_adapter_is_production_ready() {
        let definition = OS_ADAPTER_COMMAND_DEFINITIONS
            .iter()
            .find(|definition| definition.command == "analyze_user_selected_screenshot")
            .expect("screenshot adapter definition");
        let result = capture_user_selected_screenshot_reference();

        assert_eq!(definition.runtime_phase, "context-capture");
        assert_eq!(definition.implementation_status, "production");
        assert!(!is_fake_production_supported(
            "analyze_user_selected_screenshot"
        ));
        assert!(!is_real_production_supported(
            "analyze_user_selected_screenshot"
        ));
        assert_eq!(result.actual_status, "captured");
        assert_eq!(result.detail_code, "screenshot-captured");
        assert_eq!(result.hash.as_deref(), Some("ref:screenshot-test"));
        assert_eq!(result.byte_length, Some(2048));
    }

    #[test]
    fn clipboard_context_capture_adapter_is_production_ready() {
        let definition = OS_ADAPTER_COMMAND_DEFINITIONS
            .iter()
            .find(|definition| definition.command == "read_clipboard")
            .expect("clipboard read adapter definition");
        let result = capture_clipboard_preview();

        assert_eq!(definition.runtime_phase, "context-capture");
        assert_eq!(definition.implementation_status, "production");
        assert!(!is_fake_production_supported("read_clipboard"));
        assert!(!is_real_production_supported("read_clipboard"));
        assert_eq!(result.actual_status, "captured");
        assert_eq!(result.detail_code, "clipboard-captured");
        assert_eq!(
            result.preview.as_deref(),
            Some("Clipboard text from pasteboard")
        );
    }

    #[test]
    fn fake_production_allowlist_is_explicit_and_narrow() {
        assert!(!is_fake_production_supported("copy_to_clipboard"));
        assert!(is_fake_production_supported("rename_file"));
        assert!(is_fake_production_supported("create_file"));
        assert!(!is_fake_production_supported("send_notification"));
        assert!(!is_fake_production_supported("send_external_message"));
        assert!(!is_fake_production_supported("blocked_system_action"));
        assert!(!is_fake_production_supported("unsupported_intent"));
    }

    #[test]
    fn real_production_allowlist_is_explicit_and_narrow() {
        assert!(is_real_production_supported("copy_to_clipboard"));
        assert!(is_real_production_supported("send_notification"));
        assert!(!is_real_production_supported("rename_file"));
        assert!(!is_real_production_supported("create_file"));
        assert!(!is_real_production_supported("send_external_message"));
    }

    #[test]
    fn clipboard_runtime_adapter_keeps_payload_preview_gate_in_production() {
        let definition =
            production_adapter_definition("copy_to_clipboard").expect("clipboard definition");

        assert_eq!(definition.implementation_status, "production");
        assert_eq!(definition.effect_kind, "clipboard-write");
        assert!(definition.requires_payload_preview);
        assert!(is_real_production_supported("copy_to_clipboard"));
    }

    #[test]
    fn real_adapters_use_bounded_test_effects() {
        let clipboard_result =
            run_real_production_adapter("copy_to_clipboard", Some("final summary"));
        let result = run_real_production_adapter("send_notification", None);

        assert_eq!(clipboard_result.actual_status, "executed");
        assert_eq!(clipboard_result.detail_code, "clipboard-written");
        assert_eq!(result.actual_status, "executed");
        assert_eq!(result.detail_code, "notification-sent");
    }

    #[test]
    fn clipboard_real_adapter_requires_transient_payload() {
        let result = run_real_production_adapter("copy_to_clipboard", None);

        assert_eq!(result.actual_status, "failed");
        assert_eq!(result.detail_code, "clipboard-payload-missing");
    }

    #[test]
    fn external_write_stays_unavailable_until_provider_scope_exists() {
        let definition = production_adapter_definition("send_external_message")
            .expect("external write definition");

        assert_eq!(definition.implementation_status, "unavailable");
        assert_eq!(definition.required_capability, Some("external.write"));
        assert!(definition.requires_approval_gate);
    }

    #[test]
    fn native_adapter_definitions_match_generated_shared_contract() {
        let schema: Value = serde_json::from_str(include_str!(
            "../../../../../packages/shared/src/generated/command-preview.schema.json"
        ))
        .expect("shared command preview schema");
        let shared_contracts = schema["$defs"]["CommandAdapterContract"]["properties"]
            .as_object()
            .expect("CommandAdapterContract properties");

        for definition in OS_ADAPTER_COMMAND_DEFINITIONS {
            let shared = &shared_contracts[definition.command]["properties"];

            assert_eq!(
                shared["adapterKind"]["const"].as_str(),
                Some(definition.adapter_kind),
                "{}",
                definition.id
            );
            assert_eq!(
                shared["effectKind"]["const"].as_str(),
                Some(definition.effect_kind),
                "{}",
                definition.id
            );
            assert_eq!(
                shared["runtimePhase"]["const"].as_str(),
                Some(definition.runtime_phase),
                "{}",
                definition.id
            );
            assert_eq!(
                shared["supportState"]["const"].as_str(),
                Some(definition.implementation_status),
                "{}",
                definition.id
            );
            assert_eq!(
                shared["requiresPayloadPreview"]["const"].as_bool(),
                Some(definition.requires_payload_preview),
                "{}",
                definition.id
            );
        }
    }
}
