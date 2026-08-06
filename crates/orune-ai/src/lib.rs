use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AiSuggestion {
    pub command: String,
    pub arguments: serde_json::Value,
}
