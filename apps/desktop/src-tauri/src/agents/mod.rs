use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum AgentRole {
    Planner,
    PolicyReviewer,
    Executor,
    Observer,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AgentTurn {
    pub role: AgentRole,
    pub objective: String,
    pub output: String,
}
