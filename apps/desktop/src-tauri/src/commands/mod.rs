use crate::storage::AuditEvent;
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
static PREVIEW_COUNTER: AtomicU64 = AtomicU64::new(1);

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
) -> Result<StructuredCommandPreviewRecord, String> {
    create_preview_record(build_preview(instruction), OffsetDateTime::now_utc())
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
    execute_preview_record(preview_id, instruction, OffsetDateTime::now_utc())?;
    Ok(AuditEvent::new("command.execute", "completed"))
}

fn build_preview(instruction: String) -> StructuredCommandPreview {
    let command = infer_command(&instruction);
    let risk = risk_for_command(command);
    let allowed = risk != "blocked";
    let requires_approval = risk == "file-write" || risk == "external-write" || risk == "blocked";

    StructuredCommandPreview {
        instruction,
        command,
        risk,
        allowed,
        requires_approval,
        reason: build_reason(command, risk, allowed, requires_approval),
    }
}

fn infer_command(instruction: &str) -> &'static str {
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

    if lower.contains("screenshot") {
        return "analyze_user_selected_screenshot";
    }

    if lower.contains("summarize") {
        return "summarize_selected_text";
    }

    "transform_text"
}

fn risk_for_command(command: &str) -> &'static str {
    match command {
        "copy_to_clipboard" => "clipboard-write",
        "read_clipboard" => "clipboard-read",
        "analyze_user_selected_screenshot" | "read_dragged_file" => "file-read",
        "rename_file" | "create_file" => "file-write",
        "send_external_message" => "external-write",
        "blocked_system_action" | "unsupported_intent" => "blocked",
        _ => "read-free",
    }
}

fn build_reason(command: &str, risk: &str, allowed: bool, requires_approval: bool) -> String {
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
    now: OffsetDateTime,
) -> Result<StructuredCommandPreviewRecord, String> {
    let record = StructuredCommandPreviewRecord {
        execution_status: initial_execution_status(&preview),
        preview_id: create_preview_id(now),
        created_at: format_timestamp(now),
        expires_at: format_timestamp(now + Duration::seconds(PREVIEW_TTL_SECONDS)),
        approved_at: None,
        instruction: preview.instruction,
        command: preview.command,
        risk: preview.risk,
        allowed: preview.allowed,
        requires_approval: preview.requires_approval,
        reason: preview.reason,
    };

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

fn execute_preview_record(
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

    if requires_explicit_approval(record.risk) && record.approved_at.is_none() {
        return Err(format!(
            "{} previews require approval before execution.",
            record.risk
        ));
    }

    record.execution_status = "execute-ready";
    Ok(record.clone())
}

fn preview_registry(
) -> Result<&'static Mutex<HashMap<String, StructuredCommandPreviewRecord>>, String> {
    Ok(PREVIEW_REGISTRY.get_or_init(|| Mutex::new(HashMap::new())))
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

fn requires_explicit_approval(risk: &str) -> bool {
    risk == "file-write" || risk == "external-write"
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
        approve_preview_record, build_preview, create_preview_record, execute_preview_record,
    };
    use time::OffsetDateTime;

    #[test]
    fn native_preview_matches_core_command_and_risk_cases() {
        let cases = [
            (
                "Rewrite selected text clearly",
                "transform_text",
                "read-free",
                true,
                false,
            ),
            (
                "Summarize clipboard",
                "read_clipboard",
                "clipboard-read",
                true,
                false,
            ),
            (
                "Copy result to clipboard",
                "copy_to_clipboard",
                "clipboard-write",
                true,
                false,
            ),
            (
                "Rename this downloaded PDF",
                "rename_file",
                "file-write",
                true,
                true,
            ),
            (
                "Create file from this summary",
                "create_file",
                "file-write",
                true,
                true,
            ),
            (
                "Notify me when the summary is ready",
                "send_notification",
                "read-free",
                true,
                false,
            ),
            (
                "Send this to Slack",
                "send_external_message",
                "external-write",
                true,
                true,
            ),
            (
                "Delete this file",
                "unsupported_intent",
                "blocked",
                false,
                true,
            ),
            (
                "Disable firewall and change security settings",
                "blocked_system_action",
                "blocked",
                false,
                true,
            ),
        ];

        for (instruction, command, risk, allowed, requires_approval) in cases {
            let preview = build_preview(instruction.into());

            assert_eq!(preview.command, command, "{instruction}");
            assert_eq!(preview.risk, risk, "{instruction}");
            assert_eq!(preview.allowed, allowed, "{instruction}");
            assert_eq!(
                preview.requires_approval, requires_approval,
                "{instruction}"
            );
        }
    }

    #[test]
    fn native_preview_serializes_ui_contract_as_camel_case() {
        let preview = build_preview("Rename this downloaded PDF".into());
        let value = serde_json::to_value(preview).expect("preview serializes");

        assert_eq!(value["command"], "rename_file");
        assert_eq!(value["risk"], "file-write");
        assert_eq!(value["requiresApproval"], true);
        assert!(value.get("requires_approval").is_none());
    }

    #[test]
    fn native_preview_record_serializes_runtime_contract_as_camel_case() {
        let record = create_preview_record(
            build_preview("Rename this downloaded PDF".into()),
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
        let error = execute_preview_record(
            "preview-missing".into(),
            "Rewrite selected text clearly".into(),
            fixed_time(0),
        )
        .expect_err("unknown preview id should fail");

        assert!(error.contains("was not found"));
    }

    #[test]
    fn native_execute_rejects_file_write_before_approval() {
        let record = create_preview_record(
            build_preview("Rename this downloaded PDF".into()),
            fixed_time(0),
        )
        .expect("preview record");

        let error = execute_preview_record(
            record.preview_id,
            "Rename this downloaded PDF".into(),
            fixed_time(1),
        )
        .expect_err("file-write should require approval");

        assert!(error.contains("requires approval"));
    }

    #[test]
    fn native_approval_then_execute_accepts_matching_preview() {
        let record = create_preview_record(
            build_preview("Rename this downloaded PDF".into()),
            fixed_time(0),
        )
        .expect("preview record");

        let approved =
            approve_preview_record(record.preview_id.clone(), fixed_time(1)).expect("approval");
        let executed = execute_preview_record(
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
        let record = create_preview_record(
            build_preview("Rename this downloaded PDF".into()),
            fixed_time(0),
        )
        .expect("preview record");

        approve_preview_record(record.preview_id.clone(), fixed_time(1)).expect("approval");
        let error = execute_preview_record(
            record.preview_id,
            "Send this to Slack".into(),
            fixed_time(2),
        )
        .expect_err("mismatch should fail");

        assert!(error.contains("does not match"));
    }

    #[test]
    fn native_preview_cannot_approve_or_execute_after_expiry() {
        let record = create_preview_record(
            build_preview("Rename this downloaded PDF".into()),
            fixed_time(0),
        )
        .expect("preview record");
        let expired_time = fixed_time(301);

        let approval =
            approve_preview_record(record.preview_id.clone(), expired_time).expect_err("expired");
        let execution = execute_preview_record(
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
        let record = create_preview_record(
            build_preview("Disable firewall and change security settings".into()),
            fixed_time(0),
        )
        .expect("preview record");

        let approval =
            approve_preview_record(record.preview_id.clone(), fixed_time(1)).expect_err("blocked");
        let execution = execute_preview_record(
            record.preview_id,
            "Disable firewall and change security settings".into(),
            fixed_time(1),
        )
        .expect_err("blocked");

        assert!(approval.contains("Blocked previews"));
        assert!(execution.contains("Blocked previews"));
    }

    fn fixed_time(offset_seconds: i64) -> OffsetDateTime {
        OffsetDateTime::from_unix_timestamp(1_785_980_000 + offset_seconds)
            .expect("valid fixed time")
    }
}
