use serde::Serialize;
use std::{
    collections::HashMap,
    sync::{Mutex, OnceLock},
};

use crate::os::{
    is_fake_production_supported, is_real_production_supported, run_real_production_adapter,
    OsAdapterExecutionResult,
};

static EXECUTION_RUNTIME: OnceLock<Mutex<ExecutionRuntimeState>> = OnceLock::new();

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CommandExecutionTargetRef {
    pub kind: &'static str,
    pub hash: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CommandExecutionPayloadRef {
    pub kind: &'static str,
    pub handle: Option<String>,
    pub hash: Option<String>,
    pub byte_length: Option<usize>,
}

#[derive(Debug, Clone)]
pub struct CommandExecutionPayload {
    pub kind: &'static str,
    pub handle: String,
    pub text: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CommandExecutionRequest {
    pub mode: &'static str,
    pub preview_id: String,
    pub instruction_hash: String,
    pub command: &'static str,
    pub risk: &'static str,
    pub idempotency_key: String,
    pub approval_token: Option<String>,
    pub target_ref: Option<CommandExecutionTargetRef>,
    pub payload_ref: Option<CommandExecutionPayloadRef>,
}

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct RuntimeAuditMetadata {
    pub event_name: &'static str,
    pub status: &'static str,
    pub command: &'static str,
    pub risk: &'static str,
    pub preview_id: String,
    pub phase: &'static str,
    pub detail_code: &'static str,
    pub target_ref_kind: &'static str,
    pub target_ref_hash: Option<String>,
    pub payload_ref_kind: &'static str,
    pub payload_ref_hash: Option<String>,
    pub payload_ref_byte_length: Option<usize>,
}

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct CommandExecutionResult {
    pub mode: &'static str,
    pub phase: &'static str,
    pub command: &'static str,
    pub status: &'static str,
    pub actual_status: &'static str,
    pub would_execute: bool,
    pub idempotency_key: String,
    pub reason: String,
    pub audit: RuntimeAuditMetadata,
}

#[derive(Debug, Clone)]
struct StoredExecutionResult {
    idempotency_key: String,
    result: CommandExecutionResult,
}

#[derive(Debug, Default)]
struct ExecutionRuntimeState {
    consumed_previews: HashMap<String, StoredExecutionResult>,
    idempotency_keys: HashMap<String, String>,
    fake_adapter_calls: u64,
    fail_next_fake_adapter: bool,
}

pub fn run_production_execution(
    request: CommandExecutionRequest,
) -> Result<CommandExecutionResult, String> {
    run_production_execution_with_payload(request, None)
}

pub fn run_production_execution_with_payload(
    request: CommandExecutionRequest,
    payload: Option<CommandExecutionPayload>,
) -> Result<CommandExecutionResult, String> {
    run_production_execution_with_adapter(request, payload, run_real_production_adapter)
}

fn run_production_execution_with_adapter(
    request: CommandExecutionRequest,
    payload: Option<CommandExecutionPayload>,
    mut real_adapter: impl FnMut(&str, Option<&str>) -> OsAdapterExecutionResult,
) -> Result<CommandExecutionResult, String> {
    if request.mode != "production" {
        return Err("Production runtime only accepts production execution requests.".into());
    }

    if request.idempotency_key.trim().is_empty() {
        return Err("Production runtime requires an idempotency key.".into());
    }

    let mut state = runtime_state()?
        .lock()
        .map_err(|_| "Native execution runtime lock was poisoned.".to_string())?;

    if let Some(consumed_preview_id) = state.idempotency_keys.get(&request.idempotency_key) {
        if consumed_preview_id != &request.preview_id {
            return Err("Idempotency key was already used for another preview.".into());
        }

        let stored = state
            .consumed_previews
            .get(consumed_preview_id)
            .ok_or_else(|| "Idempotency key has no stored execution result.".to_string())?;
        return Ok(stored.result.clone());
    }

    if let Some(stored) = state.consumed_previews.get(&request.preview_id) {
        if stored.idempotency_key == request.idempotency_key {
            return Ok(stored.result.clone());
        }

        return Err("Preview was already consumed with a different idempotency key.".into());
    }

    let result = if is_real_production_supported(request.command) {
        if let Some(detail_code) = validate_payload_for_real_adapter(&request, payload.as_ref()) {
            build_result(&request, "failed", detail_code)
        } else {
            let adapter_result = real_adapter(
                request.command,
                payload.as_ref().map(|payload| payload.text.as_str()),
            );
            build_result(
                &request,
                adapter_result.actual_status,
                adapter_result.detail_code,
            )
        }
    } else if is_fake_production_supported(request.command) {
        state.fake_adapter_calls += 1;

        if state.fail_next_fake_adapter {
            state.fail_next_fake_adapter = false;
            build_result(&request, "failed", "adapter-failed")
        } else {
            build_result(&request, "executed", "fake-adapter-executed")
        }
    } else {
        build_result(&request, "adapter-unavailable", "adapter-unavailable")
    };

    state.consumed_previews.insert(
        request.preview_id.clone(),
        StoredExecutionResult {
            idempotency_key: request.idempotency_key.clone(),
            result: result.clone(),
        },
    );
    state
        .idempotency_keys
        .insert(request.idempotency_key, request.preview_id);

    Ok(result)
}

fn validate_payload_for_real_adapter(
    request: &CommandExecutionRequest,
    payload: Option<&CommandExecutionPayload>,
) -> Option<&'static str> {
    if request.command != "copy_to_clipboard" {
        return None;
    }

    let Some(payload_ref) = request.payload_ref.as_ref() else {
        return Some("payload-ref-missing");
    };
    let Some(payload) = payload else {
        return Some("payload-missing");
    };

    if payload_ref.kind != "clipboard-text" || payload.kind != "clipboard-text" {
        return Some("payload-kind-mismatch");
    }

    if payload_ref.handle.as_deref() != Some(payload.handle.as_str()) {
        return Some("payload-handle-mismatch");
    }

    if payload_ref.hash.as_deref() != Some(stable_hash(&payload.text).as_str()) {
        return Some("payload-hash-mismatch");
    }

    if payload_ref.byte_length != Some(payload.text.len()) {
        return Some("payload-length-mismatch");
    }

    None
}

pub fn stable_hash(value: &str) -> String {
    let mut hash = 0xcbf29ce484222325_u64;

    for byte in value.as_bytes() {
        hash ^= u64::from(*byte);
        hash = hash.wrapping_mul(0x100000001b3);
    }

    format!("ref:{hash:016x}")
}

fn build_result(
    request: &CommandExecutionRequest,
    actual_status: &'static str,
    detail_code: &'static str,
) -> CommandExecutionResult {
    let status = if actual_status == "executed" {
        "would-execute"
    } else {
        "blocked"
    };
    let target_ref_kind = request
        .target_ref
        .as_ref()
        .map(|target_ref| target_ref.kind)
        .unwrap_or("none");
    let target_ref_hash = request
        .target_ref
        .as_ref()
        .and_then(|target_ref| target_ref.hash.clone());
    let payload_ref_kind = request
        .payload_ref
        .as_ref()
        .map(|payload_ref| payload_ref.kind)
        .unwrap_or("none");
    let payload_ref_hash = request
        .payload_ref
        .as_ref()
        .and_then(|payload_ref| payload_ref.hash.clone());
    let payload_ref_byte_length = request
        .payload_ref
        .as_ref()
        .and_then(|payload_ref| payload_ref.byte_length);

    CommandExecutionResult {
        mode: "production",
        phase: "runtime-adapter",
        command: request.command,
        status,
        actual_status,
        would_execute: actual_status == "executed",
        idempotency_key: request.idempotency_key.clone(),
        reason: build_reason(request.command, actual_status),
        audit: RuntimeAuditMetadata {
            event_name: "command.production.execute",
            status: actual_status,
            command: request.command,
            risk: request.risk,
            preview_id: request.preview_id.clone(),
            phase: "runtime-adapter",
            detail_code,
            target_ref_kind,
            target_ref_hash,
            payload_ref_kind,
            payload_ref_hash,
            payload_ref_byte_length,
        },
    }
}

fn build_reason(command: &str, actual_status: &str) -> String {
    match actual_status {
        "executed" => format!("{command} executed through the production adapter."),
        "adapter-unavailable" => {
            format!("{command} has no allowlisted production adapter yet.")
        }
        "failed" => format!("{command} failed inside the production adapter."),
        _ => format!("{command} returned {actual_status} from the production runtime."),
    }
}

fn runtime_state() -> Result<&'static Mutex<ExecutionRuntimeState>, String> {
    Ok(EXECUTION_RUNTIME.get_or_init(|| Mutex::new(ExecutionRuntimeState::default())))
}

#[cfg(test)]
pub fn reset_runtime_for_tests() {
    let mut state = runtime_state()
        .expect("runtime state")
        .lock()
        .expect("runtime state lock");
    *state = ExecutionRuntimeState::default();
}

#[cfg(test)]
pub fn fake_adapter_call_count_for_tests() -> u64 {
    runtime_state()
        .expect("runtime state")
        .lock()
        .expect("runtime state lock")
        .fake_adapter_calls
}

#[cfg(test)]
pub fn fail_next_fake_adapter_for_tests() {
    runtime_state()
        .expect("runtime state")
        .lock()
        .expect("runtime state lock")
        .fail_next_fake_adapter = true;
}

#[cfg(test)]
pub fn runtime_test_lock() -> std::sync::MutexGuard<'static, ()> {
    static TEST_LOCK: OnceLock<Mutex<()>> = OnceLock::new();
    TEST_LOCK
        .get_or_init(|| Mutex::new(()))
        .lock()
        .expect("runtime test lock")
}

#[cfg(test)]
mod tests {
    use super::{
        fail_next_fake_adapter_for_tests, fake_adapter_call_count_for_tests,
        reset_runtime_for_tests, run_production_execution, run_production_execution_with_adapter,
        runtime_test_lock, stable_hash, CommandExecutionPayload, CommandExecutionPayloadRef,
        CommandExecutionRequest, CommandExecutionTargetRef,
    };
    use crate::os::OsAdapterExecutionResult;

    #[test]
    fn production_runtime_reuses_same_idempotency_key_without_repeating_effect() {
        let _guard = runtime_test_lock();
        reset_runtime_for_tests();
        let request = request_for("preview-repeat", "rename_file", "file-write", "same-key");

        let first = run_production_execution(request.clone()).expect("first run");
        let second = run_production_execution(request).expect("retry");

        assert_eq!(first, second);
        assert_eq!(fake_adapter_call_count_for_tests(), 1);
    }

    #[test]
    fn production_runtime_rejects_consumed_preview_with_new_idempotency_key() {
        let _guard = runtime_test_lock();
        reset_runtime_for_tests();

        run_production_execution(request_for(
            "preview-consumed",
            "rename_file",
            "file-write",
            "first-key",
        ))
        .expect("first run");
        let error = run_production_execution(request_for(
            "preview-consumed",
            "rename_file",
            "file-write",
            "second-key",
        ))
        .expect_err("different key should fail");

        assert!(error.contains("already consumed"));
        assert_eq!(fake_adapter_call_count_for_tests(), 1);
    }

    #[test]
    fn production_runtime_rejects_reused_idempotency_key_for_another_preview() {
        let _guard = runtime_test_lock();
        reset_runtime_for_tests();

        run_production_execution(request_for(
            "preview-first",
            "rename_file",
            "file-write",
            "shared-key",
        ))
        .expect("first run");
        let error = run_production_execution(request_for(
            "preview-second",
            "rename_file",
            "file-write",
            "shared-key",
        ))
        .expect_err("reused key should fail");

        assert!(error.contains("already used"));
        assert_eq!(fake_adapter_call_count_for_tests(), 1);
    }

    #[test]
    fn unsupported_command_returns_adapter_unavailable_without_adapter_call() {
        let _guard = runtime_test_lock();
        reset_runtime_for_tests();

        let result = run_production_execution(request_for(
            "preview-transform",
            "transform_text",
            "read-free",
            "transform-key",
        ))
        .expect("adapter unavailable result");

        assert_eq!(result.actual_status, "adapter-unavailable");
        assert_eq!(result.audit.detail_code, "adapter-unavailable");
        assert_eq!(fake_adapter_call_count_for_tests(), 0);
    }

    #[test]
    fn external_write_returns_adapter_unavailable_without_adapter_call() {
        let _guard = runtime_test_lock();
        reset_runtime_for_tests();

        let result = run_production_execution(request_for(
            "preview-external",
            "send_external_message",
            "external-write",
            "external-key",
        ))
        .expect("adapter unavailable result");

        assert_eq!(result.actual_status, "adapter-unavailable");
        assert_eq!(result.audit.command, "send_external_message");
        assert_eq!(fake_adapter_call_count_for_tests(), 0);
    }

    #[test]
    fn notification_uses_real_adapter_runner_without_fake_effect() {
        let _guard = runtime_test_lock();
        reset_runtime_for_tests();
        let mut calls = 0;

        let result = run_production_execution_with_adapter(
            request_for(
                "preview-notification",
                "send_notification",
                "read-free",
                "notification-key",
            ),
            None,
            |command, payload| {
                calls += 1;
                assert_eq!(command, "send_notification");
                assert!(payload.is_none());
                OsAdapterExecutionResult {
                    actual_status: "executed",
                    detail_code: "notification-sent",
                }
            },
        )
        .expect("notification execution");

        assert_eq!(calls, 1);
        assert_eq!(fake_adapter_call_count_for_tests(), 0);
        assert_eq!(result.actual_status, "executed");
        assert_eq!(result.audit.detail_code, "notification-sent");
    }

    #[test]
    fn clipboard_write_uses_real_adapter_runner_with_payload_ref() {
        let _guard = runtime_test_lock();
        reset_runtime_for_tests();
        let mut calls = 0;

        let result = run_production_execution_with_adapter(
            CommandExecutionRequest {
                payload_ref: Some(CommandExecutionPayloadRef {
                    kind: "clipboard-text",
                    handle: Some("payload-preview-clipboard".into()),
                    hash: Some(stable_hash("final private summary")),
                    byte_length: Some("final private summary".len()),
                }),
                ..request_for(
                    "preview-clipboard",
                    "copy_to_clipboard",
                    "clipboard-write",
                    "clipboard-key",
                )
            },
            Some(CommandExecutionPayload {
                kind: "clipboard-text",
                handle: "payload-preview-clipboard".into(),
                text: "final private summary".into(),
            }),
            |command, payload| {
                calls += 1;
                assert_eq!(command, "copy_to_clipboard");
                assert_eq!(payload, Some("final private summary"));
                OsAdapterExecutionResult {
                    actual_status: "executed",
                    detail_code: "clipboard-written",
                }
            },
        )
        .expect("clipboard execution");

        assert_eq!(calls, 1);
        assert_eq!(fake_adapter_call_count_for_tests(), 0);
        assert_eq!(result.actual_status, "executed");
        assert_eq!(result.audit.detail_code, "clipboard-written");
        assert_eq!(result.audit.payload_ref_kind, "clipboard-text");
        assert_eq!(
            result.audit.payload_ref_hash,
            Some(stable_hash("final private summary"))
        );
        assert_eq!(
            result.audit.payload_ref_byte_length,
            Some("final private summary".len())
        );
    }

    #[test]
    fn clipboard_write_rejects_payload_ref_mismatch_before_adapter() {
        let _guard = runtime_test_lock();
        reset_runtime_for_tests();
        let mut calls = 0;

        let result = run_production_execution_with_adapter(
            CommandExecutionRequest {
                payload_ref: Some(CommandExecutionPayloadRef {
                    kind: "clipboard-text",
                    handle: Some("payload-preview-clipboard-mismatch".into()),
                    hash: Some(stable_hash("final private summary")),
                    byte_length: Some("final private summary".len()),
                }),
                ..request_for(
                    "preview-clipboard-mismatch",
                    "copy_to_clipboard",
                    "clipboard-write",
                    "clipboard-mismatch-key",
                )
            },
            Some(CommandExecutionPayload {
                kind: "clipboard-text",
                handle: "payload-preview-clipboard-mismatch".into(),
                text: "different summary".into(),
            }),
            |_command, _payload| {
                calls += 1;
                OsAdapterExecutionResult {
                    actual_status: "executed",
                    detail_code: "clipboard-written",
                }
            },
        )
        .expect("clipboard execution result");
        let serialized = serde_json::to_string(&result).expect("serialized result");

        assert_eq!(calls, 0);
        assert_eq!(fake_adapter_call_count_for_tests(), 0);
        assert_eq!(result.actual_status, "failed");
        assert_eq!(result.audit.detail_code, "payload-hash-mismatch");
        assert!(!serialized.contains("final private summary"));
        assert!(!serialized.contains("different summary"));
    }

    #[test]
    fn clipboard_write_rejects_payload_byte_length_mismatch_before_adapter() {
        let _guard = runtime_test_lock();
        reset_runtime_for_tests();
        let mut calls = 0;
        let payload = "요약";

        let result = run_production_execution_with_adapter(
            CommandExecutionRequest {
                payload_ref: Some(CommandExecutionPayloadRef {
                    kind: "clipboard-text",
                    handle: Some("payload-multibyte".into()),
                    hash: Some(stable_hash(payload)),
                    byte_length: Some(2),
                }),
                ..request_for(
                    "preview-clipboard-length-mismatch",
                    "copy_to_clipboard",
                    "clipboard-write",
                    "clipboard-length-key",
                )
            },
            Some(CommandExecutionPayload {
                kind: "clipboard-text",
                handle: "payload-multibyte".into(),
                text: payload.into(),
            }),
            |_command, _payload| {
                calls += 1;
                OsAdapterExecutionResult {
                    actual_status: "executed",
                    detail_code: "clipboard-written",
                }
            },
        )
        .expect("clipboard execution result");
        let serialized = serde_json::to_string(&result).expect("serialized result");

        assert_eq!(calls, 0);
        assert_eq!(result.actual_status, "failed");
        assert_eq!(result.audit.detail_code, "payload-length-mismatch");
        assert_eq!(result.audit.payload_ref_byte_length, Some(2));
        assert!(!serialized.contains(payload));
    }

    #[test]
    fn clipboard_write_retry_does_not_repeat_real_adapter_effect() {
        let _guard = runtime_test_lock();
        reset_runtime_for_tests();
        let request = CommandExecutionRequest {
            payload_ref: Some(CommandExecutionPayloadRef {
                kind: "clipboard-text",
                handle: Some("payload-retry".into()),
                hash: Some(stable_hash("retry summary")),
                byte_length: Some("retry summary".len()),
            }),
            ..request_for(
                "preview-clipboard-retry",
                "copy_to_clipboard",
                "clipboard-write",
                "clipboard-retry-key",
            )
        };
        let payload = CommandExecutionPayload {
            kind: "clipboard-text",
            handle: "payload-retry".into(),
            text: "retry summary".into(),
        };
        let mut calls = 0;

        let first = run_production_execution_with_adapter(
            request.clone(),
            Some(payload.clone()),
            |_command, _payload| {
                calls += 1;
                OsAdapterExecutionResult {
                    actual_status: "executed",
                    detail_code: "clipboard-written",
                }
            },
        )
        .expect("first clipboard execution");
        let second = run_production_execution_with_adapter(request, None, |_command, _payload| {
            calls += 1;
            OsAdapterExecutionResult {
                actual_status: "executed",
                detail_code: "clipboard-written",
            }
        })
        .expect("idempotent retry");

        assert_eq!(first, second);
        assert_eq!(calls, 1);
    }

    #[test]
    fn adapter_failure_audit_metadata_is_sanitized() {
        let _guard = runtime_test_lock();
        reset_runtime_for_tests();
        fail_next_fake_adapter_for_tests();

        let result = run_production_execution(request_for(
            "preview-sensitive",
            "rename_file",
            "file-write",
            "failure-key",
        ))
        .expect("failed adapter result");
        let serialized = serde_json::to_string(&result).expect("serialized result");

        assert_eq!(result.actual_status, "failed");
        assert_eq!(result.audit.detail_code, "adapter-failed");
        assert!(serialized.contains("targetRefHash"));
        assert!(!serialized.contains("~/Downloads/private-notes.pdf"));
        assert!(!serialized.contains("Rename private-notes.pdf"));
    }

    fn request_for(
        preview_id: &str,
        command: &'static str,
        risk: &'static str,
        idempotency_key: &str,
    ) -> CommandExecutionRequest {
        CommandExecutionRequest {
            mode: "production",
            preview_id: preview_id.into(),
            instruction_hash: stable_hash("Rename private-notes.pdf"),
            command,
            risk,
            idempotency_key: idempotency_key.into(),
            approval_token: None,
            target_ref: Some(CommandExecutionTargetRef {
                kind: "file",
                hash: Some(stable_hash("~/Downloads/private-notes.pdf")),
            }),
            payload_ref: None,
        }
    }
}
