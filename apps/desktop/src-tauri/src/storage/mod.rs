use serde::{Deserialize, Serialize};
use std::time::{SystemTime, UNIX_EPOCH};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AuditEvent {
    pub name: String,
    pub status: String,
    pub occurred_at_ms: u128,
}

impl AuditEvent {
    pub fn new(name: impl Into<String>, status: impl Into<String>) -> Self {
        let occurred_at_ms = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|duration| duration.as_millis())
            .unwrap_or_default();

        Self {
            name: name.into(),
            status: status.into(),
            occurred_at_ms,
        }
    }
}
