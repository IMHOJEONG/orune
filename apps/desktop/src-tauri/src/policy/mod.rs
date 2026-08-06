use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum RiskLevel {
    ReadFree,
    ClipboardRead,
    ClipboardWrite,
    FileRead,
    FileWrite,
    ExternalWrite,
    Blocked,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PolicyDecision {
    pub action: String,
    pub risk: RiskLevel,
    pub allowed: bool,
    pub requires_approval: bool,
    pub reason: String,
}

impl PolicyDecision {
    pub fn allow_preview(action: impl Into<String>, risk: RiskLevel) -> Self {
        Self {
            action: action.into(),
            risk,
            allowed: true,
            requires_approval: false,
            reason: "Preview does not modify user data.".into(),
        }
    }
}
