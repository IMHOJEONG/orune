use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PlatformInfo {
    pub family: &'static str,
    pub os: &'static str,
}

pub fn platform_info() -> PlatformInfo {
    PlatformInfo {
        family: std::env::consts::FAMILY,
        os: std::env::consts::OS,
    }
}
