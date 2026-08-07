use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ContextSnapshot {
    pub selected_text: Option<String>,
    pub clipboard_preview: Option<String>,
    pub clipboard_payload_preview: Option<String>,
    pub selected_files: Vec<String>,
    pub active_application: Option<String>,
    pub screenshot_selected: bool,
    pub screenshot_capture: Option<ScreenshotCaptureMetadata>,
    pub capabilities: Vec<String>,
    pub allowed_file_scopes: Vec<String>,
    pub external_scopes: Vec<ExternalWriteScope>,
    pub capture_notes: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct ExternalWriteScope {
    pub provider: String,
    pub action: String,
    pub destination_hash: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ScreenshotCaptureMetadata {
    pub captured: bool,
    pub hash: Option<String>,
    pub byte_length: Option<u64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ApplicationContext {
    pub app_name: String,
    pub process_id: u32,
    pub window_title: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ClipboardContent {
    pub content_type: String,
    pub preview: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FileReference {
    pub path: String,
    pub display_name: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ScreenshotReference {
    pub path: String,
    pub user_selected: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BrowserContext {
    pub url: String,
    pub title: Option<String>,
}

impl ContextSnapshot {
    pub fn manual() -> Self {
        Self {
            selected_text: None,
            clipboard_preview: None,
            clipboard_payload_preview: None,
            selected_files: Vec::new(),
            active_application: Some("Orune Desktop".into()),
            screenshot_selected: false,
            screenshot_capture: None,
            capabilities: vec!["notification.send".into()],
            allowed_file_scopes: Vec::new(),
            external_scopes: Vec::new(),
            capture_notes: vec![
                "Native OS adapters are not enabled; no clipboard, screen, or file content was captured.".into(),
            ],
        }
    }
}

pub fn capture_context_snapshot() -> ContextSnapshot {
    ContextSnapshot::manual()
}
