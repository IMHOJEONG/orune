use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct OruneCommand {
    pub name: String,
    pub risk: String,
}
