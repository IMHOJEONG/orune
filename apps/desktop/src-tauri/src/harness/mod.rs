use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HarnessScenario {
    pub id: String,
    pub instruction: String,
    pub expected_risk: String,
    pub expected_requires_approval: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HarnessRunResult {
    pub scenario_id: String,
    pub passed: bool,
    pub notes: Vec<String>,
}
