use crate::{
    context::{
        capture_context_snapshot, ContextSnapshot, ExternalWriteScope, ScreenshotCaptureMetadata,
    },
    os,
    runtime::{
        self, CommandExecutionPayload, CommandExecutionPayloadRef, CommandExecutionRequest,
        CommandExecutionResult, CommandExecutionTargetRef,
    },
    storage::AuditEvent,
};
use serde::Serialize;
use std::{
    collections::HashMap,
    sync::{
        atomic::{AtomicU64, Ordering},
        Mutex, OnceLock,
    },
};
use time::{format_description::well_known::Rfc3339, Duration, OffsetDateTime};

const PREVIEW_TTL_SECONDS: i64 = 5 * 60;

static PREVIEW_REGISTRY: OnceLock<Mutex<HashMap<String, StructuredCommandPreviewRecord>>> =
    OnceLock::new();
static PAYLOAD_STORE: OnceLock<Mutex<HashMap<String, CommandExecutionPayload>>> = OnceLock::new();
static PREVIEW_COUNTER: AtomicU64 = AtomicU64::new(1);

#[cfg(test)]
const NATIVE_COMMAND_POLICY_COMMANDS: &[&str] = &[
    "transform_text",
    "copy_to_clipboard",
    "read_clipboard",
    "summarize_selected_text",
    "analyze_user_selected_screenshot",
    "read_dragged_file",
    "rename_file",
    "create_file",
    "send_notification",
    "send_external_message",
    "blocked_system_action",
    "unsupported_intent",
];

#[derive(Debug, Clone, Copy)]
struct NativeCommandPolicyContract {
    risk: &'static str,
    required_capabilities: &'static [&'static str],
    requires_approval: bool,
}

#[derive(Debug, Serialize)]
pub struct AppStatus {
    pub product: &'static str,
    pub scope: &'static str,
    pub ready: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StructuredCommandPreview {
    pub instruction: String,
    pub command: &'static str,
    pub risk: &'static str,
    pub allowed: bool,
    pub requires_approval: bool,
    pub reason: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StructuredCommandPreviewRecord {
    pub instruction: String,
    pub command: &'static str,
    pub risk: &'static str,
    pub allowed: bool,
    pub requires_approval: bool,
    pub reason: String,
    pub preview_id: String,
    pub created_at: String,
    pub expires_at: String,
    pub approved_at: Option<String>,
    pub execution_status: &'static str,
    #[serde(skip_serializing)]
    pub context: ContextSnapshot,
}

#[tauri::command]
pub async fn get_app_status() -> AppStatus {
    AppStatus {
        product: "Orune",
        scope: "Context Command Palette",
        ready: true,
    }
}

#[tauri::command]
pub async fn preview_command(
    instruction: String,
    context: Option<ContextSnapshot>,
) -> Result<StructuredCommandPreviewRecord, String> {
    let context = context.unwrap_or_else(capture_context_snapshot);
    create_preview_record(
        build_preview(instruction, &context),
        context,
        OffsetDateTime::now_utc(),
    )
}

#[tauri::command]
pub async fn capture_context() -> ContextSnapshot {
    capture_context_snapshot()
}

#[tauri::command]
pub async fn capture_selected_text() -> ContextSnapshot {
    let result = os::capture_selected_text_preview();

    if let Some(preview) = result.preview {
        return ContextSnapshot {
            selected_text: Some(preview),
            capture_notes: vec![
                "User-triggered selected text preview from native adapter; source text was not stored in audit/history.".into(),
            ],
            ..ContextSnapshot::manual()
        };
    }

    ContextSnapshot {
        capture_notes: vec![format!(
            "Selected text context unavailable: {}.",
            result.detail_code
        )],
        ..ContextSnapshot::manual()
    }
}

#[tauri::command]
pub async fn capture_clipboard_preview() -> ContextSnapshot {
    let result = os::capture_clipboard_preview();

    if let Some(preview) = result.preview {
        return ContextSnapshot {
            clipboard_preview: Some(preview),
            capabilities: vec!["notification.send".into(), "clipboard.read".into()],
            capture_notes: vec![
                "User-triggered clipboard preview from native adapter; full clipboard content was not stored.".into(),
            ],
            ..ContextSnapshot::manual()
        };
    }

    ContextSnapshot {
        capture_notes: vec![format!(
            "Clipboard context unavailable: {}.",
            result.detail_code
        )],
        ..ContextSnapshot::manual()
    }
}

#[tauri::command]
pub async fn capture_screenshot_reference() -> ContextSnapshot {
    let result = os::capture_user_selected_screenshot_reference();

    if result.actual_status == "captured" {
        return ContextSnapshot {
            screenshot_selected: true,
            screenshot_capture: Some(ScreenshotCaptureMetadata {
                captured: true,
                hash: result.hash,
                byte_length: result.byte_length,
            }),
            capabilities: vec![
                "notification.send".into(),
                "screen.capture.user-selected".into(),
            ],
            capture_notes: vec![
                "User-selected screenshot was captured through the native adapter; pixels were discarded after sanitized metadata was recorded.".into(),
            ],
            ..ContextSnapshot::manual()
        };
    }

    ContextSnapshot {
        capture_notes: vec![format!(
            "Screenshot context unavailable: {}.",
            result.detail_code
        )],
        ..ContextSnapshot::manual()
    }
}

#[tauri::command]
pub async fn approve_command_preview(
    preview_id: String,
) -> Result<StructuredCommandPreviewRecord, String> {
    approve_preview_record(preview_id, OffsetDateTime::now_utc())
}

#[tauri::command]
pub async fn execute_command(
    preview_id: String,
    instruction: String,
) -> Result<AuditEvent, String> {
    stage_execution(preview_id, instruction, OffsetDateTime::now_utc())?;
    Ok(AuditEvent::new("command.execute", "completed"))
}

#[tauri::command]
pub async fn run_command_execution(
    preview_id: String,
    instruction: String,
    idempotency_key: String,
) -> Result<CommandExecutionResult, String> {
    let record = stage_execution(preview_id, instruction, OffsetDateTime::now_utc())?;
    let payload_handle = if record.command == "copy_to_clipboard" {
        Some(payload_handle_for_record(&record))
    } else {
        None
    };
    let payload = execution_payload_for_record(&record);
    let result = runtime::run_production_execution_with_payload(
        build_execution_request(record, idempotency_key),
        payload,
    );

    if let Some(payload_handle) = payload_handle {
        remove_payload_handle(&payload_handle);
    }

    result
}

fn build_preview(instruction: String, context: &ContextSnapshot) -> StructuredCommandPreview {
    let command = infer_command(&instruction, context);
    let contract = command_contract(command);
    let risk = contract.risk;
    let policy_failure = get_policy_failure(command, risk, &instruction, context);
    let allowed = risk != "blocked" && policy_failure.is_none();
    let requires_approval = contract.requires_approval || policy_failure.is_some();

    StructuredCommandPreview {
        instruction,
        command,
        risk,
        allowed,
        requires_approval,
        reason: build_reason(command, risk, allowed, requires_approval, policy_failure),
    }
}

fn infer_command(instruction: &str, context: &ContextSnapshot) -> &'static str {
    let lower = instruction.to_lowercase();

    if contains_any(
        &lower,
        &[
            "firewall",
            "security settings",
            "admin",
            "administrator",
            "sudo",
            "root",
            "keychain",
            "credential",
        ],
    ) {
        return "blocked_system_action";
    }

    if contains_any(
        &lower,
        &[
            "send to slack",
            "post to slack",
            "slack this",
            "send email",
            "email this",
            "send this",
            "send it",
            "upload",
            "upload this",
            "publish",
            "share this",
            "create github issue",
            "open github issue",
            "post to discord",
            "send to discord",
        ],
    ) {
        return "send_external_message";
    }

    if contains_any(
        &lower,
        &[
            "delete",
            "remove",
            "move",
            "overwrite",
            "replace",
            "trash",
            "wipe",
            "erase",
        ],
    ) {
        return "unsupported_intent";
    }

    if lower.contains("copy") && (lower.contains("clipboard") || lower.contains("result")) {
        return "copy_to_clipboard";
    }

    if lower.contains("rename") {
        return "rename_file";
    }

    if lower.contains("create file") || lower.contains("save as") {
        return "create_file";
    }

    if lower.contains("notify") {
        return "send_notification";
    }

    if lower.contains("clipboard") {
        return "read_clipboard";
    }

    if context.screenshot_selected || lower.contains("screenshot") {
        return "analyze_user_selected_screenshot";
    }

    if !context.selected_files.is_empty() {
        return "read_dragged_file";
    }

    if lower.contains("summarize") {
        return "summarize_selected_text";
    }

    "transform_text"
}

fn command_contract(command: &str) -> NativeCommandPolicyContract {
    match command {
        "copy_to_clipboard" => NativeCommandPolicyContract {
            risk: "clipboard-write",
            required_capabilities: &["clipboard.write"],
            requires_approval: false,
        },
        "read_clipboard" => NativeCommandPolicyContract {
            risk: "clipboard-read",
            required_capabilities: &["clipboard.read"],
            requires_approval: false,
        },
        "analyze_user_selected_screenshot" => NativeCommandPolicyContract {
            risk: "file-read",
            required_capabilities: &["screen.capture.user-selected"],
            requires_approval: false,
        },
        "read_dragged_file" => NativeCommandPolicyContract {
            risk: "file-read",
            required_capabilities: &["file.read"],
            requires_approval: false,
        },
        "rename_file" | "create_file" => NativeCommandPolicyContract {
            risk: "file-write",
            required_capabilities: &["file.write"],
            requires_approval: true,
        },
        "send_notification" => NativeCommandPolicyContract {
            risk: "read-free",
            required_capabilities: &["notification.send"],
            requires_approval: false,
        },
        "send_external_message" => NativeCommandPolicyContract {
            risk: "external-write",
            required_capabilities: &["external.write"],
            requires_approval: true,
        },
        "blocked_system_action" | "unsupported_intent" => NativeCommandPolicyContract {
            risk: "blocked",
            required_capabilities: &[],
            requires_approval: true,
        },
        _ => NativeCommandPolicyContract {
            risk: "read-free",
            required_capabilities: &[],
            requires_approval: false,
        },
    }
}

fn get_policy_failure(
    command: &str,
    risk: &str,
    instruction: &str,
    context: &ContextSnapshot,
) -> Option<String> {
    if risk == "blocked" {
        return None;
    }

    match command {
        "analyze_user_selected_screenshot" => {
            if !context.screenshot_selected {
                return Some("screenshot was not user-selected".into());
            }

            get_missing_required_capability(command, context)
        }
        "copy_to_clipboard" => validate_clipboard_write_payload(context),
        "read_dragged_file" | "rename_file" | "create_file" => {
            validate_file_scope(command, context)
        }
        "send_external_message" => validate_external_write(instruction, context),
        _ => get_missing_required_capability(command, context),
    }
}

fn validate_clipboard_write_payload(context: &ContextSnapshot) -> Option<String> {
    if let Some(capability_failure) = get_missing_required_capability("copy_to_clipboard", context)
    {
        return Some(capability_failure);
    }

    if context
        .clipboard_payload_preview
        .as_ref()
        .map(|value| value.trim().is_empty())
        .unwrap_or(true)
    {
        return Some("missing clipboard payload preview".into());
    }

    None
}

fn validate_external_write(instruction: &str, context: &ContextSnapshot) -> Option<String> {
    if let Some(capability_failure) =
        get_missing_required_capability("send_external_message", context)
    {
        return Some(capability_failure);
    }

    if context
        .selected_text
        .as_ref()
        .map(|value| value.trim().is_empty())
        .unwrap_or(true)
        && context
            .clipboard_preview
            .as_ref()
            .map(|value| value.trim().is_empty())
            .unwrap_or(true)
    {
        return Some("missing external payload preview".into());
    }

    let target = infer_external_write_target(instruction);

    if !context.external_scopes.iter().any(|scope| {
        scope.provider == target.provider
            && scope.action == target.action
            && scope.destination_hash == target.destination_hash
    }) {
        return Some(format!(
            "missing external scope for {}:{}",
            target.provider, target.action
        ));
    }

    None
}

fn infer_external_write_target(instruction: &str) -> ExternalWriteScope {
    let lower = instruction.to_lowercase();

    if lower.contains("slack") {
        return ExternalWriteScope {
            provider: "slack".into(),
            action: "send-message".into(),
            destination_hash: None,
        };
    }

    if lower.contains("discord") {
        return ExternalWriteScope {
            provider: "discord".into(),
            action: "send-message".into(),
            destination_hash: None,
        };
    }

    if lower.contains("email") {
        return ExternalWriteScope {
            provider: "email".into(),
            action: "send-message".into(),
            destination_hash: None,
        };
    }

    if lower.contains("github issue") {
        return ExternalWriteScope {
            provider: "github".into(),
            action: "create-issue".into(),
            destination_hash: None,
        };
    }

    if lower.contains("upload") {
        return ExternalWriteScope {
            provider: "generic".into(),
            action: "upload-file".into(),
            destination_hash: None,
        };
    }

    if lower.contains("publish") {
        return ExternalWriteScope {
            provider: "generic".into(),
            action: "publish".into(),
            destination_hash: None,
        };
    }

    ExternalWriteScope {
        provider: "generic".into(),
        action: "send-message".into(),
        destination_hash: None,
    }
}

fn get_missing_required_capability(command: &str, context: &ContextSnapshot) -> Option<String> {
    command_contract(command)
        .required_capabilities
        .iter()
        .find(|capability| !has_capability(context, capability))
        .map(|capability| format!("missing {capability} capability"))
}

fn validate_file_scope(command: &str, context: &ContextSnapshot) -> Option<String> {
    let Some(capability) = first_required_capability(command) else {
        return Some("missing file capability contract".into());
    };

    if !has_capability(context, capability) {
        return Some(format!("missing {capability} capability"));
    }

    let Some(target) = context.selected_files.first() else {
        return Some("missing file target".into());
    };

    if !is_path_allowed(target, &context.allowed_file_scopes) {
        return Some(format!("target {target} is outside allowed file scopes"));
    }

    None
}

fn first_required_capability(command: &str) -> Option<&'static str> {
    command_contract(command)
        .required_capabilities
        .first()
        .copied()
}

fn has_capability(context: &ContextSnapshot, capability: &str) -> bool {
    context
        .capabilities
        .iter()
        .any(|candidate| candidate == capability)
}

fn is_path_allowed(path: &str, scopes: &[String]) -> bool {
    if !is_safe_path(path) {
        return false;
    }

    scopes.iter().any(|scope| {
        let base = scope.strip_suffix("/**").unwrap_or(scope);

        if !is_safe_path(base) {
            return false;
        }

        if scope.ends_with("/**") {
            let directory = base.strip_suffix('/').unwrap_or(base);
            let child_prefix = format!("{directory}/");

            return path == directory || path.starts_with(&child_prefix);
        }

        path == scope
    })
}

fn is_safe_path(path: &str) -> bool {
    !path.trim().is_empty() && !path.contains('\0') && !path.split('/').any(|part| part == "..")
}

fn build_reason(
    command: &str,
    risk: &str,
    allowed: bool,
    requires_approval: bool,
    policy_failure: Option<String>,
) -> String {
    if let Some(policy_failure) = policy_failure {
        return format!("{command} is blocked by policy: {policy_failure}.");
    }

    if !allowed {
        return format!("{command} is blocked by the native preview safety policy.");
    }

    if requires_approval {
        return format!("{command} is {risk} and must be approved before execution.");
    }

    format!("{command} is {risk} and can be previewed before execution.")
}

fn contains_any(value: &str, keywords: &[&str]) -> bool {
    keywords.iter().any(|keyword| value.contains(keyword))
}

fn create_preview_record(
    preview: StructuredCommandPreview,
    context: ContextSnapshot,
    now: OffsetDateTime,
) -> Result<StructuredCommandPreviewRecord, String> {
    let record = StructuredCommandPreviewRecord {
        execution_status: initial_execution_status(&preview),
        preview_id: create_preview_id(now),
        created_at: format_timestamp(now),
        expires_at: format_timestamp(now + Duration::seconds(PREVIEW_TTL_SECONDS)),
        approved_at: None,
        context,
        instruction: preview.instruction,
        command: preview.command,
        risk: preview.risk,
        allowed: preview.allowed,
        requires_approval: preview.requires_approval,
        reason: preview.reason,
    };

    store_execution_payload_for_record(&record)?;

    preview_registry()?
        .lock()
        .map_err(|_| "Native preview registry lock was poisoned.".to_string())?
        .insert(record.preview_id.clone(), record.clone());

    Ok(record)
}

fn approve_preview_record(
    preview_id: String,
    now: OffsetDateTime,
) -> Result<StructuredCommandPreviewRecord, String> {
    let mut registry = preview_registry()?
        .lock()
        .map_err(|_| "Native preview registry lock was poisoned.".to_string())?;
    let record = registry
        .get_mut(&preview_id)
        .ok_or_else(|| format!("Preview {} was not found.", format_preview_id(&preview_id)))?;

    if is_expired(record, now) {
        record.execution_status = "expired";
        return Err("Preview expired before approval.".into());
    }

    if !record.allowed {
        return Err("Blocked previews cannot be approved.".into());
    }

    if !record.requires_approval {
        record.execution_status = "execute-ready";
        return Ok(record.clone());
    }

    record.approved_at = Some(format_timestamp(now));
    record.execution_status = "approved";

    Ok(record.clone())
}

fn stage_execution(
    preview_id: String,
    instruction: String,
    now: OffsetDateTime,
) -> Result<StructuredCommandPreviewRecord, String> {
    let mut registry = preview_registry()?
        .lock()
        .map_err(|_| "Native preview registry lock was poisoned.".to_string())?;
    let record = registry
        .get_mut(&preview_id)
        .ok_or_else(|| format!("Preview {} was not found.", format_preview_id(&preview_id)))?;

    if is_expired(record, now) {
        record.execution_status = "expired";
        return Err("Preview expired before execution.".into());
    }

    if record.instruction.trim() != instruction.trim() {
        return Err("Preview instruction does not match the execution request.".into());
    }

    if !record.allowed {
        return Err("Blocked previews cannot be executed.".into());
    }

    if record.requires_approval && record.approved_at.is_none() {
        return Err("This preview requires approval before execution.".into());
    }

    if requires_explicit_approval(record.command) && record.approved_at.is_none() {
        return Err(format!(
            "{} previews require approval before execution.",
            record.risk
        ));
    }

    record.execution_status = "execute-ready";
    Ok(record.clone())
}

fn build_execution_request(
    record: StructuredCommandPreviewRecord,
    idempotency_key: String,
) -> CommandExecutionRequest {
    let instruction_hash = runtime::stable_hash(&record.instruction);
    let approval_token = record
        .approved_at
        .as_ref()
        .map(|approved_at| runtime::stable_hash(approved_at));
    let target_ref = target_ref_for_record(&record);
    let payload_ref = payload_ref_for_record(&record);

    CommandExecutionRequest {
        mode: "production",
        preview_id: record.preview_id.clone(),
        instruction_hash,
        command: record.command,
        risk: record.risk,
        idempotency_key,
        approval_token,
        target_ref,
        payload_ref,
    }
}

fn target_ref_for_record(
    record: &StructuredCommandPreviewRecord,
) -> Option<CommandExecutionTargetRef> {
    match record.command {
        "copy_to_clipboard" | "read_clipboard" => Some(CommandExecutionTargetRef {
            kind: "clipboard",
            hash: record
                .context
                .clipboard_payload_preview
                .as_ref()
                .or(record.context.clipboard_preview.as_ref())
                .map(|value| runtime::stable_hash(value)),
        }),
        "analyze_user_selected_screenshot" => Some(CommandExecutionTargetRef {
            kind: "screenshot",
            hash: record
                .context
                .screenshot_capture
                .as_ref()
                .and_then(|capture| capture.hash.clone())
                .or_else(|| {
                    Some(runtime::stable_hash(
                        if record.context.screenshot_selected {
                            "user-selected"
                        } else {
                            "not-selected"
                        },
                    ))
                }),
        }),
        "read_dragged_file" | "rename_file" | "create_file" => Some(CommandExecutionTargetRef {
            kind: "file",
            hash: record
                .context
                .selected_files
                .first()
                .map(|value| runtime::stable_hash(value)),
        }),
        "send_external_message" => Some(CommandExecutionTargetRef {
            kind: "external",
            hash: None,
        }),
        _ => Some(CommandExecutionTargetRef {
            kind: "none",
            hash: None,
        }),
    }
}

fn payload_ref_for_record(
    record: &StructuredCommandPreviewRecord,
) -> Option<CommandExecutionPayloadRef> {
    match record.command {
        "copy_to_clipboard" => record
            .context
            .clipboard_payload_preview
            .as_ref()
            .map(|payload| CommandExecutionPayloadRef {
                kind: "clipboard-text",
                handle: Some(payload_handle_for_record(record)),
                hash: Some(runtime::stable_hash(payload)),
                byte_length: Some(payload.len()),
            }),
        _ => None,
    }
}

fn execution_payload_for_record(
    record: &StructuredCommandPreviewRecord,
) -> Option<CommandExecutionPayload> {
    match record.command {
        "copy_to_clipboard" => payload_store()
            .ok()
            .and_then(|store| store.lock().ok())
            .and_then(|store| store.get(&payload_handle_for_record(record)).cloned()),
        _ => None,
    }
}

fn store_execution_payload_for_record(
    record: &StructuredCommandPreviewRecord,
) -> Result<(), String> {
    if !record.allowed || record.command != "copy_to_clipboard" {
        return Ok(());
    }

    let Some(payload) = record.context.clipboard_payload_preview.as_ref() else {
        return Ok(());
    };

    payload_store()?
        .lock()
        .map_err(|_| "Native payload store lock was poisoned.".to_string())?
        .insert(
            payload_handle_for_record(record),
            CommandExecutionPayload {
                kind: "clipboard-text",
                handle: payload_handle_for_record(record),
                text: payload.clone(),
            },
        );

    Ok(())
}

fn preview_registry(
) -> Result<&'static Mutex<HashMap<String, StructuredCommandPreviewRecord>>, String> {
    Ok(PREVIEW_REGISTRY.get_or_init(|| Mutex::new(HashMap::new())))
}

fn payload_store() -> Result<&'static Mutex<HashMap<String, CommandExecutionPayload>>, String> {
    Ok(PAYLOAD_STORE.get_or_init(|| Mutex::new(HashMap::new())))
}

fn remove_payload_handle(handle: &str) {
    if let Ok(store) = payload_store() {
        if let Ok(mut store) = store.lock() {
            store.remove(handle);
        }
    }
}

#[cfg(test)]
fn remove_payload_for_tests(record: &StructuredCommandPreviewRecord) {
    remove_payload_handle(&payload_handle_for_record(record));
}

fn initial_execution_status(preview: &StructuredCommandPreview) -> &'static str {
    if !preview.allowed {
        return "blocked";
    }

    if preview.requires_approval {
        return "approval-required";
    }

    "previewed"
}

fn requires_explicit_approval(command: &str) -> bool {
    command_contract(command).requires_approval
}

fn is_expired(record: &StructuredCommandPreviewRecord, now: OffsetDateTime) -> bool {
    OffsetDateTime::parse(&record.expires_at, &Rfc3339)
        .map(|expires_at| expires_at <= now)
        .unwrap_or(true)
}

fn create_preview_id(now: OffsetDateTime) -> String {
    let counter = PREVIEW_COUNTER.fetch_add(1, Ordering::Relaxed);
    format!("preview-{}-{counter}", now.unix_timestamp_nanos())
}

fn payload_handle_for_record(record: &StructuredCommandPreviewRecord) -> String {
    format!("payload:{}", record.preview_id)
}

fn format_timestamp(value: OffsetDateTime) -> String {
    value
        .format(&Rfc3339)
        .unwrap_or_else(|_| value.unix_timestamp_nanos().to_string())
}

fn format_preview_id(preview_id: &str) -> &str {
    preview_id.get(..8).unwrap_or(preview_id)
}

#[cfg(test)]
mod tests {
    use super::{
        approve_preview_record, build_execution_request, build_preview, capture_clipboard_preview,
        capture_context, capture_screenshot_reference, capture_selected_text, command_contract,
        create_preview_record, remove_payload_for_tests, run_command_execution, stage_execution,
        NATIVE_COMMAND_POLICY_COMMANDS,
    };
    use crate::{
        context::{ContextSnapshot, ExternalWriteScope, ScreenshotCaptureMetadata},
        runtime::{
            fake_adapter_call_count_for_tests, reset_runtime_for_tests, runtime_test_lock,
            stable_hash,
        },
    };
    use serde::Deserialize;
    use serde_json::Value;
    use time::OffsetDateTime;

    #[test]
    fn native_policy_contract_matches_generated_schema() {
        let schema = shared_command_preview_schema();
        let contract_properties = schema["$defs"]["CommandPolicyContract"]["properties"]
            .as_object()
            .expect("CommandPolicyContract properties");

        assert!(!contract_properties.is_empty());

        let mut schema_commands = contract_properties
            .keys()
            .map(String::as_str)
            .collect::<Vec<_>>();
        let mut native_commands = NATIVE_COMMAND_POLICY_COMMANDS.to_vec();

        schema_commands.sort_unstable();
        native_commands.sort_unstable();

        assert_eq!(schema_commands, native_commands);

        for (command, schema_contract) in contract_properties {
            let native_contract = command_contract(command);
            let schema_properties = schema_contract["properties"]
                .as_object()
                .expect("command policy properties");
            let schema_risk = schema_properties["risk"]["const"]
                .as_str()
                .expect("risk const");
            let schema_capabilities = schema_properties["requiredCapabilities"]["const"]
                .as_array()
                .expect("requiredCapabilities const")
                .iter()
                .map(|capability| capability.as_str().expect("capability const"))
                .collect::<Vec<_>>();
            let schema_requires_approval = schema_properties["requiresApproval"]["const"]
                .as_bool()
                .expect("requiresApproval const");

            assert_eq!(native_contract.risk, schema_risk, "{command}");
            assert_eq!(
                native_contract.required_capabilities,
                schema_capabilities.as_slice(),
                "{command}"
            );
            assert_eq!(
                native_contract.requires_approval, schema_requires_approval,
                "{command}"
            );
        }
    }

    #[tokio::test]
    async fn native_capture_context_does_not_auto_capture_selected_text() {
        let context = capture_context().await;

        assert!(context.selected_text.is_none());
        assert!(context
            .capture_notes
            .iter()
            .any(|note| note.contains("no clipboard, screen, or file content")));
    }

    #[tokio::test]
    async fn native_capture_selected_text_returns_explicit_preview_only() {
        let context = capture_selected_text().await;
        let serialized = serde_json::to_string(&context).expect("context serializes");

        assert_eq!(
            context.selected_text.as_deref(),
            Some("Selected text from focused app")
        );
        assert_eq!(context.capabilities, vec!["notification.send"]);
        assert!(context
            .capture_notes
            .iter()
            .any(|note| note.contains("User-triggered selected text preview")));
        assert!(serialized.contains("Selected text from focused app"));
    }

    #[tokio::test]
    async fn native_capture_clipboard_returns_explicit_preview_only() {
        let context = capture_clipboard_preview().await;
        let serialized = serde_json::to_string(&context).expect("context serializes");

        assert_eq!(
            context.clipboard_preview.as_deref(),
            Some("Clipboard text from pasteboard")
        );
        assert!(context.capabilities.contains(&"clipboard.read".into()));
        assert!(!context.capabilities.contains(&"clipboard.write".into()));
        assert!(context
            .capture_notes
            .iter()
            .any(|note| note.contains("User-triggered clipboard preview")));
        assert!(serialized.contains("Clipboard text from pasteboard"));
    }

    #[tokio::test]
    async fn native_capture_screenshot_returns_sanitized_metadata_only() {
        let context = capture_screenshot_reference().await;
        let serialized = serde_json::to_string(&context).expect("context serializes");
        let capture = context
            .screenshot_capture
            .as_ref()
            .expect("screenshot metadata");

        assert!(context.screenshot_selected);
        assert!(context
            .capabilities
            .contains(&"screen.capture.user-selected".into()));
        assert!(capture.captured);
        assert_eq!(capture.hash.as_deref(), Some("ref:screenshot-test"));
        assert_eq!(capture.byte_length, Some(2048));
        assert!(context
            .capture_notes
            .iter()
            .any(|note| note.contains("pixels were discarded")));
        assert!(!serialized.contains(".png"));
        assert!(!serialized.contains("screencapture"));
    }

    #[test]
    fn native_preview_matches_core_command_and_risk_cases() {
        let cases = shared_command_preview_fixtures();

        assert!(!cases.is_empty());

        for case in cases {
            let context = case.context.into();
            let preview = build_preview(case.instruction.clone(), &context);

            assert_eq!(preview.command, case.expected.command, "{}", case.id);
            assert_eq!(preview.risk, case.expected.risk, "{}", case.id);
            assert_eq!(preview.allowed, case.expected.allowed, "{}", case.id);
            assert_eq!(
                preview.requires_approval, case.expected.requires_approval,
                "{}",
                case.id
            );
        }
    }

    #[test]
    fn native_preview_serializes_ui_contract_as_camel_case() {
        let context = context_for_command("rename_file");
        let preview = build_preview("Rename this downloaded PDF".into(), &context);
        let value = serde_json::to_value(preview).expect("preview serializes");

        assert_eq!(value["command"], "rename_file");
        assert_eq!(value["risk"], "file-write");
        assert_eq!(value["requiresApproval"], true);
        assert!(value.get("requires_approval").is_none());
    }

    #[test]
    fn native_preview_record_serializes_runtime_contract_as_camel_case() {
        let context = context_for_command("rename_file");
        let record = create_preview_record(
            build_preview("Rename this downloaded PDF".into(), &context),
            context,
            fixed_time(0),
        )
        .expect("preview record");
        let value = serde_json::to_value(record).expect("record serializes");

        assert!(value["previewId"].as_str().is_some());
        assert_eq!(value["executionStatus"], "approval-required");
        assert!(value["createdAt"].as_str().is_some());
        assert!(value["expiresAt"].as_str().is_some());
        assert!(value.get("preview_id").is_none());
        assert!(value.get("execution_status").is_none());
    }

    #[test]
    fn native_execute_rejects_unknown_preview_ids() {
        let error = stage_execution(
            "preview-missing".into(),
            "Rewrite selected text clearly".into(),
            fixed_time(0),
        )
        .expect_err("unknown preview id should fail");

        assert!(error.contains("was not found"));
    }

    #[test]
    fn native_execute_rejects_file_write_before_approval() {
        let context = context_for_command("rename_file");
        let record = create_preview_record(
            build_preview("Rename this downloaded PDF".into(), &context),
            context,
            fixed_time(0),
        )
        .expect("preview record");

        let error = stage_execution(
            record.preview_id,
            "Rename this downloaded PDF".into(),
            fixed_time(1),
        )
        .expect_err("file-write should require approval");

        assert!(error.contains("requires approval"));
    }

    #[test]
    fn native_approval_then_execute_accepts_matching_preview() {
        let context = context_for_command("rename_file");
        let record = create_preview_record(
            build_preview("Rename this downloaded PDF".into(), &context),
            context,
            fixed_time(0),
        )
        .expect("preview record");

        let approved =
            approve_preview_record(record.preview_id.clone(), fixed_time(1)).expect("approval");
        let executed = stage_execution(
            record.preview_id,
            "Rename this downloaded PDF".into(),
            fixed_time(2),
        )
        .expect("execution gate");

        assert_eq!(approved.execution_status, "approved");
        assert_eq!(executed.execution_status, "execute-ready");
    }

    #[test]
    fn native_execute_rejects_instruction_mismatch() {
        let context = context_for_command("rename_file");
        let record = create_preview_record(
            build_preview("Rename this downloaded PDF".into(), &context),
            context,
            fixed_time(0),
        )
        .expect("preview record");

        approve_preview_record(record.preview_id.clone(), fixed_time(1)).expect("approval");
        let error = stage_execution(
            record.preview_id,
            "Send this to Slack".into(),
            fixed_time(2),
        )
        .expect_err("mismatch should fail");

        assert!(error.contains("does not match"));
    }

    #[test]
    fn native_preview_cannot_approve_or_execute_after_expiry() {
        let context = context_for_command("rename_file");
        let record = create_preview_record(
            build_preview("Rename this downloaded PDF".into(), &context),
            context,
            fixed_time(0),
        )
        .expect("preview record");
        let expired_time = fixed_time(301);

        let approval =
            approve_preview_record(record.preview_id.clone(), expired_time).expect_err("expired");
        let execution = stage_execution(
            record.preview_id,
            "Rename this downloaded PDF".into(),
            expired_time,
        )
        .expect_err("expired");

        assert!(approval.contains("expired"));
        assert!(execution.contains("expired"));
    }

    #[test]
    fn native_blocked_preview_cannot_be_approved_or_executed() {
        let context = ContextSnapshot::manual();
        let record = create_preview_record(
            build_preview(
                "Disable firewall and change security settings".into(),
                &context,
            ),
            context,
            fixed_time(0),
        )
        .expect("preview record");

        let approval =
            approve_preview_record(record.preview_id.clone(), fixed_time(1)).expect_err("blocked");
        let execution = stage_execution(
            record.preview_id,
            "Disable firewall and change security settings".into(),
            fixed_time(1),
        )
        .expect_err("blocked");

        assert!(approval.contains("Blocked previews"));
        assert!(execution.contains("Blocked previews"));
    }

    #[tokio::test]
    async fn production_fake_adapter_runs_only_after_approval_gate() {
        let _guard = runtime_test_lock();
        reset_runtime_for_tests();
        let context = context_for_command("rename_file");
        let record = create_preview_record(
            build_preview("Rename this downloaded PDF".into(), &context),
            context,
            OffsetDateTime::now_utc(),
        )
        .expect("preview record");

        let error = run_command_execution(
            record.preview_id.clone(),
            "Rename this downloaded PDF".into(),
            "unapproved-key".into(),
        )
        .await
        .expect_err("approval gate should fail before adapter");

        assert!(error.contains("requires approval"));
        assert_eq!(fake_adapter_call_count_for_tests(), 0);

        approve_preview_record(record.preview_id.clone(), OffsetDateTime::now_utc())
            .expect("approval");
        let result = run_command_execution(
            record.preview_id,
            "Rename this downloaded PDF".into(),
            "approved-key".into(),
        )
        .await
        .expect("production execution");

        assert_eq!(result.mode, "production");
        assert_eq!(result.phase, "runtime-adapter");
        assert_eq!(result.actual_status, "executed");
        assert_eq!(result.audit.detail_code, "fake-adapter-executed");
        assert_eq!(fake_adapter_call_count_for_tests(), 1);
    }

    #[tokio::test]
    async fn production_fake_adapter_does_not_run_for_blocked_preview() {
        let _guard = runtime_test_lock();
        reset_runtime_for_tests();
        let context = ContextSnapshot::manual();
        let record = create_preview_record(
            build_preview(
                "Disable firewall and change security settings".into(),
                &context,
            ),
            context,
            OffsetDateTime::now_utc(),
        )
        .expect("preview record");

        let error = run_command_execution(
            record.preview_id,
            "Disable firewall and change security settings".into(),
            "blocked-key".into(),
        )
        .await
        .expect_err("blocked preview should fail before adapter");

        assert!(error.contains("Blocked previews"));
        assert_eq!(fake_adapter_call_count_for_tests(), 0);
    }

    #[tokio::test]
    async fn production_unsupported_command_returns_adapter_unavailable() {
        let _guard = runtime_test_lock();
        reset_runtime_for_tests();
        let context = ContextSnapshot::manual();
        let record = create_preview_record(
            build_preview("Rewrite selected text clearly".into(), &context),
            context,
            OffsetDateTime::now_utc(),
        )
        .expect("preview record");

        let result = run_command_execution(
            record.preview_id,
            "Rewrite selected text clearly".into(),
            "unsupported-key".into(),
        )
        .await
        .expect("adapter unavailable result");

        assert_eq!(result.actual_status, "adapter-unavailable");
        assert_eq!(result.audit.detail_code, "adapter-unavailable");
        assert_eq!(fake_adapter_call_count_for_tests(), 0);
    }

    #[tokio::test]
    async fn production_external_write_stays_adapter_unavailable_after_approval() {
        let _guard = runtime_test_lock();
        reset_runtime_for_tests();
        let context = context_for_command("send_external_message");
        let record = create_preview_record(
            build_preview("Send this to Slack".into(), &context),
            context,
            OffsetDateTime::now_utc(),
        )
        .expect("preview record");

        approve_preview_record(record.preview_id.clone(), OffsetDateTime::now_utc())
            .expect("approval");
        let result = run_command_execution(
            record.preview_id,
            "Send this to Slack".into(),
            "external-key".into(),
        )
        .await
        .expect("adapter unavailable result");

        assert_eq!(result.actual_status, "adapter-unavailable");
        assert_eq!(result.audit.command, "send_external_message");
        assert_eq!(fake_adapter_call_count_for_tests(), 0);
    }

    #[tokio::test]
    async fn production_clipboard_write_uses_real_adapter_and_payload_ref() {
        let _guard = runtime_test_lock();
        reset_runtime_for_tests();
        let context = ContextSnapshot {
            clipboard_payload_preview: Some("final private summary".into()),
            capabilities: vec!["clipboard.write".into()],
            ..ContextSnapshot::manual()
        };
        let record = create_preview_record(
            build_preview("Copy result to clipboard".into(), &context),
            context,
            OffsetDateTime::now_utc(),
        )
        .expect("preview record");

        let result = run_command_execution(
            record.preview_id,
            "Copy result to clipboard".into(),
            "clipboard-real-key".into(),
        )
        .await
        .expect("clipboard execution");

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
        assert_eq!(fake_adapter_call_count_for_tests(), 0);
    }

    #[tokio::test]
    async fn production_clipboard_write_blocks_when_payload_store_is_missing() {
        let _guard = runtime_test_lock();
        reset_runtime_for_tests();
        let context = ContextSnapshot {
            clipboard_payload_preview: Some("ephemeral private summary".into()),
            capabilities: vec!["clipboard.write".into()],
            ..ContextSnapshot::manual()
        };
        let record = create_preview_record(
            build_preview("Copy result to clipboard".into(), &context),
            context,
            OffsetDateTime::now_utc(),
        )
        .expect("preview record");
        remove_payload_for_tests(&record);

        let result = run_command_execution(
            record.preview_id,
            "Copy result to clipboard".into(),
            "clipboard-missing-payload-key".into(),
        )
        .await
        .expect("clipboard execution result");
        let serialized = serde_json::to_string(&result).expect("result serializes");

        assert_eq!(result.actual_status, "failed");
        assert_eq!(result.audit.detail_code, "payload-missing");
        assert!(!serialized.contains("ephemeral private summary"));
        assert_eq!(fake_adapter_call_count_for_tests(), 0);
    }

    #[test]
    fn production_execution_request_uses_sanitized_target_reference() {
        let context = ContextSnapshot {
            selected_files: vec!["~/Downloads/private-notes.pdf".into()],
            capabilities: vec!["file.write".into()],
            allowed_file_scopes: vec!["~/Downloads/**".into()],
            ..ContextSnapshot::manual()
        };
        let record = create_preview_record(
            build_preview("Rename private-notes.pdf to public.pdf".into(), &context),
            context,
            fixed_time(0),
        )
        .expect("preview record");
        let request = build_execution_request(record, "sanitized-key".into());
        let serialized = serde_json::to_string(&request).expect("request serializes");

        assert_eq!(
            request.target_ref.as_ref().expect("target ref").kind,
            "file"
        );
        assert!(request
            .target_ref
            .as_ref()
            .expect("target ref")
            .hash
            .is_some());
        assert!(!serialized.contains("Rename private-notes.pdf"));
        assert!(!serialized.contains("~/Downloads/private-notes.pdf"));
        assert!(!serialized.contains("reason"));
    }

    #[test]
    fn production_execution_request_uses_sanitized_payload_reference() {
        let context = ContextSnapshot {
            clipboard_payload_preview: Some("final private summary".into()),
            capabilities: vec!["clipboard.write".into()],
            ..ContextSnapshot::manual()
        };
        let record = create_preview_record(
            build_preview("Copy result to clipboard".into(), &context),
            context,
            fixed_time(0),
        )
        .expect("preview record");
        let request = build_execution_request(record, "payload-key".into());
        let serialized = serde_json::to_string(&request).expect("request serializes");
        let payload_ref = request.payload_ref.as_ref().expect("payload ref");

        assert_eq!(payload_ref.kind, "clipboard-text");
        assert_eq!(
            payload_ref.handle.as_deref(),
            Some(format!("payload:{}", request.preview_id).as_str())
        );
        assert_eq!(payload_ref.byte_length, Some("final private summary".len()));
        assert!(payload_ref.hash.is_some());
        assert!(!serialized.contains("final private summary"));
    }

    #[test]
    fn native_context_without_payload_preview_blocks_clipboard_write() {
        let context = ContextSnapshot {
            capabilities: vec!["clipboard.write".into()],
            ..ContextSnapshot::manual()
        };
        let preview = build_preview("Copy result to clipboard".into(), &context);

        assert_eq!(preview.command, "copy_to_clipboard");
        assert_eq!(preview.risk, "clipboard-write");
        assert!(!preview.allowed);
        assert!(preview.reason.contains("missing clipboard payload preview"));
    }

    #[test]
    fn native_selected_text_does_not_satisfy_clipboard_write_payload() {
        let context = ContextSnapshot {
            selected_text: Some("source text should not be payload".into()),
            capabilities: vec!["clipboard.write".into()],
            ..ContextSnapshot::manual()
        };
        let preview = build_preview("Copy result to clipboard".into(), &context);

        assert_eq!(preview.command, "copy_to_clipboard");
        assert!(!preview.allowed);
        assert!(preview.reason.contains("missing clipboard payload preview"));
    }

    #[test]
    fn native_context_without_clipboard_capability_blocks_clipboard_read() {
        let preview = build_preview("Summarize clipboard".into(), &ContextSnapshot::manual());

        assert_eq!(preview.command, "read_clipboard");
        assert_eq!(preview.risk, "clipboard-read");
        assert!(!preview.allowed);
        assert!(preview.reason.contains("missing clipboard.read capability"));
    }

    #[test]
    fn native_context_without_external_scope_blocks_external_write() {
        let context = ContextSnapshot {
            selected_text: Some("standup".into()),
            capabilities: vec!["external.write".into()],
            ..ContextSnapshot::manual()
        };
        let preview = build_preview("Send this to Slack".into(), &context);

        assert_eq!(preview.command, "send_external_message");
        assert_eq!(preview.risk, "external-write");
        assert!(!preview.allowed);
        assert!(preview
            .reason
            .contains("missing external scope for slack:send-message"));
    }

    #[test]
    fn native_context_blocks_mismatched_external_scope() {
        let context = ContextSnapshot {
            selected_text: Some("standup".into()),
            capabilities: vec!["external.write".into()],
            external_scopes: vec![ExternalWriteScope {
                provider: "discord".into(),
                action: "send-message".into(),
                destination_hash: None,
            }],
            ..ContextSnapshot::manual()
        };
        let preview = build_preview("Send this to Slack".into(), &context);

        assert_eq!(preview.command, "send_external_message");
        assert_eq!(preview.risk, "external-write");
        assert!(!preview.allowed);
        assert!(preview
            .reason
            .contains("missing external scope for slack:send-message"));
    }

    #[test]
    fn native_context_blocks_non_user_selected_screenshot() {
        let context = ContextSnapshot {
            screenshot_selected: false,
            capabilities: vec!["screen.capture.user-selected".into()],
            ..ContextSnapshot::manual()
        };
        let preview = build_preview("Analyze screenshot".into(), &context);

        assert_eq!(preview.command, "analyze_user_selected_screenshot");
        assert!(!preview.allowed);
        assert!(preview.reason.contains("screenshot was not user-selected"));
    }

    #[test]
    fn native_context_allows_user_selected_screenshot_with_capability() {
        let context = ContextSnapshot {
            screenshot_selected: true,
            capabilities: vec!["screen.capture.user-selected".into()],
            ..ContextSnapshot::manual()
        };
        let preview = build_preview("Analyze this screenshot".into(), &context);

        assert_eq!(preview.command, "analyze_user_selected_screenshot");
        assert_eq!(preview.risk, "file-read");
        assert!(preview.allowed);
    }

    #[test]
    fn native_context_blocks_dragged_file_outside_allowed_scope() {
        let context = ContextSnapshot {
            selected_files: vec!["~/Desktop/private-notes.pdf".into()],
            capabilities: vec!["file.read".into()],
            allowed_file_scopes: vec!["~/Downloads/**".into()],
            ..ContextSnapshot::manual()
        };
        let preview = build_preview("Summarize this file".into(), &context);

        assert_eq!(preview.command, "read_dragged_file");
        assert!(!preview.allowed);
        assert!(preview.reason.contains("outside allowed file scopes"));
    }

    #[test]
    fn native_context_allows_dragged_file_inside_allowed_scope() {
        let context = ContextSnapshot {
            selected_files: vec!["~/Downloads/report.pdf".into()],
            capabilities: vec!["file.read".into()],
            allowed_file_scopes: vec!["~/Downloads/**".into()],
            ..ContextSnapshot::manual()
        };
        let preview = build_preview("Summarize this file".into(), &context);

        assert_eq!(preview.command, "read_dragged_file");
        assert_eq!(preview.risk, "file-read");
        assert!(preview.allowed);
    }

    #[derive(Debug, Deserialize)]
    #[serde(rename_all = "camelCase")]
    struct CommandPreviewFixture {
        id: String,
        instruction: String,
        context: FixtureContext,
        expected: FixtureExpected,
    }

    #[derive(Debug, Deserialize)]
    #[serde(rename_all = "camelCase")]
    struct FixtureContext {
        selected_text: Option<String>,
        clipboard_preview: Option<String>,
        clipboard_payload_preview: Option<String>,
        selected_files: Option<Vec<String>>,
        active_application: Option<String>,
        screenshot_selected: Option<bool>,
        screenshot_capture: Option<ScreenshotCaptureMetadata>,
        capabilities: Option<Vec<String>>,
        allowed_file_scopes: Option<Vec<String>>,
        external_scopes: Option<Vec<ExternalWriteScope>>,
        capture_notes: Option<Vec<String>>,
    }

    #[derive(Debug, Deserialize)]
    #[serde(rename_all = "camelCase")]
    struct FixtureExpected {
        command: String,
        risk: String,
        requires_approval: bool,
        allowed: bool,
    }

    impl From<FixtureContext> for ContextSnapshot {
        fn from(context: FixtureContext) -> Self {
            Self {
                selected_text: context.selected_text,
                clipboard_preview: context.clipboard_preview,
                clipboard_payload_preview: context.clipboard_payload_preview,
                selected_files: context.selected_files.unwrap_or_default(),
                active_application: context.active_application,
                screenshot_selected: context.screenshot_selected.unwrap_or(false),
                screenshot_capture: context.screenshot_capture,
                capabilities: context.capabilities.unwrap_or_default(),
                allowed_file_scopes: context.allowed_file_scopes.unwrap_or_default(),
                external_scopes: context.external_scopes.unwrap_or_default(),
                capture_notes: context.capture_notes.unwrap_or_default(),
            }
        }
    }

    fn shared_command_preview_fixtures() -> Vec<CommandPreviewFixture> {
        serde_json::from_str(include_str!(concat!(
            env!("CARGO_MANIFEST_DIR"),
            "/../../../packages/shared/src/fixtures/command-preview-cases.json"
        )))
        .expect("shared command preview fixtures deserialize")
    }

    fn shared_command_preview_schema() -> Value {
        serde_json::from_str(include_str!(concat!(
            env!("CARGO_MANIFEST_DIR"),
            "/../../../packages/shared/src/generated/command-preview.schema.json"
        )))
        .expect("shared command preview schema deserializes")
    }

    fn context_for_command(command: &str) -> ContextSnapshot {
        match command {
            "read_clipboard" => ContextSnapshot {
                clipboard_preview: Some("Quarterly revenue notes".into()),
                capabilities: vec!["clipboard.read".into()],
                ..ContextSnapshot::manual()
            },
            "copy_to_clipboard" => ContextSnapshot {
                clipboard_payload_preview: Some("final summary".into()),
                capabilities: vec!["clipboard.write".into()],
                ..ContextSnapshot::manual()
            },
            "analyze_user_selected_screenshot" => ContextSnapshot {
                screenshot_selected: true,
                capabilities: vec!["screen.capture.user-selected".into()],
                ..ContextSnapshot::manual()
            },
            "read_dragged_file" => ContextSnapshot {
                selected_files: vec!["~/Downloads/report.pdf".into()],
                capabilities: vec!["file.read".into()],
                allowed_file_scopes: vec!["~/Downloads/**".into()],
                ..ContextSnapshot::manual()
            },
            "rename_file" | "create_file" => ContextSnapshot {
                selected_files: vec!["~/Downloads/report.pdf".into()],
                capabilities: vec!["file.write".into()],
                allowed_file_scopes: vec!["~/Downloads/**".into()],
                ..ContextSnapshot::manual()
            },
            "send_external_message" => ContextSnapshot {
                selected_text: Some("standup notes".into()),
                capabilities: vec!["external.write".into()],
                external_scopes: vec![ExternalWriteScope {
                    provider: "slack".into(),
                    action: "send-message".into(),
                    destination_hash: None,
                }],
                ..ContextSnapshot::manual()
            },
            _ => ContextSnapshot::manual(),
        }
    }

    fn fixed_time(offset_seconds: i64) -> OffsetDateTime {
        OffsetDateTime::from_unix_timestamp(1_785_980_000 + offset_seconds)
            .expect("valid fixed time")
    }
}
