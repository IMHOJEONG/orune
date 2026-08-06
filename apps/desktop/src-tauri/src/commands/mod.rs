use crate::storage::AuditEvent;
use serde::Serialize;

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

#[tauri::command]
pub async fn get_app_status() -> AppStatus {
    AppStatus {
        product: "Orune",
        scope: "Context Command Palette",
        ready: true,
    }
}

#[tauri::command]
pub async fn preview_command(instruction: String) -> Result<StructuredCommandPreview, String> {
    Ok(build_preview(instruction))
}

#[tauri::command]
pub async fn execute_command(instruction: String) -> Result<AuditEvent, String> {
    let preview = build_preview(instruction);

    if preview.requires_approval {
        return Err("This command requires approval before execution.".into());
    }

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

#[cfg(test)]
mod tests {
    use super::build_preview;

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
}
