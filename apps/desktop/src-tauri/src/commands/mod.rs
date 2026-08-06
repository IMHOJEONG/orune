use crate::context::ContextSnapshot;
use crate::policy::{PolicyDecision, RiskLevel};
use crate::storage::AuditEvent;
use serde::{Deserialize, Serialize};

#[derive(Debug, Serialize)]
pub struct AppStatus {
    pub product: &'static str,
    pub scope: &'static str,
    pub ready: bool,
}

#[derive(Debug, Deserialize)]
pub struct PreviewCommandInput {
    pub instruction: String,
}

#[derive(Debug, Serialize)]
pub struct CommandPreview {
    pub instruction: String,
    pub context: ContextSnapshot,
    pub decision: PolicyDecision,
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
pub async fn preview_command(instruction: String) -> Result<String, String> {
    let preview = build_preview(instruction);

    Ok(format!(
        "Preview ready: {:?}, risk {:?}",
        preview.decision.action, preview.decision.risk
    ))
}

#[tauri::command]
pub async fn execute_command(instruction: String) -> Result<AuditEvent, String> {
    let preview = build_preview(instruction);

    if preview.decision.requires_approval {
        return Err("This command requires approval before execution.".into());
    }

    Ok(AuditEvent::new("command.execute", "completed"))
}

fn build_preview(instruction: String) -> CommandPreview {
    CommandPreview {
        instruction,
        context: ContextSnapshot::manual(),
        decision: PolicyDecision::allow_preview("command.preview", RiskLevel::ReadFree),
    }
}
