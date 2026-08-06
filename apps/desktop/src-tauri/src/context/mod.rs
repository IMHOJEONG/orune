use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ContextSnapshot {
    pub active_application: Option<ApplicationContext>,
    pub selected_text: Option<String>,
    pub clipboard: Option<ClipboardContent>,
    pub selected_files: Vec<FileReference>,
    pub screenshot: Option<ScreenshotReference>,
    pub browser: Option<BrowserContext>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ApplicationContext {
    pub app_name: String,
    pub process_id: u32,
    pub window_title: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ClipboardContent {
    pub content_type: String,
    pub preview: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FileReference {
    pub path: String,
    pub display_name: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ScreenshotReference {
    pub path: String,
    pub user_selected: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BrowserContext {
    pub url: String,
    pub title: Option<String>,
}

impl ContextSnapshot {
    pub fn manual() -> Self {
        Self {
            active_application: None,
            selected_text: None,
            clipboard: None,
            selected_files: Vec::new(),
            screenshot: None,
            browser: None,
        }
    }
}
