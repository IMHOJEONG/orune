use serde::{Deserialize, Serialize};
use std::time::{SystemTime, UNIX_EPOCH};

pub const LOCAL_HISTORY_SCHEMA_VERSION: u32 = 1;
pub const LOCAL_HISTORY_DEFAULT_RETENTION_DAYS: u32 = 30;

pub const LOCAL_HISTORY_MIGRATIONS: &[LocalHistoryMigration] = &[LocalHistoryMigration {
    version: LOCAL_HISTORY_SCHEMA_VERSION,
    name: "create_sanitized_local_history",
    sql: LOCAL_HISTORY_V1_SQL,
}];

pub const LOCAL_HISTORY_EXPORT_COLUMNS: &[&str] = &[
    "id",
    "occurred_at_ms",
    "event_name",
    "status",
    "command",
    "risk",
    "preview_id",
    "detail_code",
    "target_ref_kind",
    "target_ref_hash",
    "retention_until_ms",
];

pub const LOCAL_HISTORY_FORBIDDEN_COLUMNS: &[&str] = &[
    "instruction",
    "prompt",
    "response",
    "raw_result",
    "result_body",
    "result_text",
    "reason",
    "detail",
    "clipboard_text",
    "clipboard_preview",
    "clipboard_payload_preview",
    "selected_text",
    "screenshot_pixels",
    "file_path",
    "file_content",
    "context_json",
    "api_key",
    "apikey",
    "credential_secret",
    "credential_value",
    "credential_raw",
    "provider_key",
    "provider_secret",
    "provider_api_key",
    "access_token",
    "refresh_token",
    "authorization_header",
];

const LOCAL_HISTORY_V1_SQL: &str = r#"
CREATE TABLE IF NOT EXISTS schema_migrations (
    version INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    applied_at_ms INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS local_history_events (
    id TEXT PRIMARY KEY,
    occurred_at_ms INTEGER NOT NULL,
    event_name TEXT NOT NULL,
    status TEXT NOT NULL,
    command TEXT,
    risk TEXT,
    preview_id TEXT,
    detail_code TEXT,
    target_ref_kind TEXT,
    target_ref_hash TEXT,
    retention_until_ms INTEGER NOT NULL,
    created_at_ms INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_local_history_events_occurred_at
    ON local_history_events (occurred_at_ms DESC);

CREATE INDEX IF NOT EXISTS idx_local_history_events_retention
    ON local_history_events (retention_until_ms);
"#;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct LocalHistoryMigration {
    pub version: u32,
    pub name: &'static str,
    pub sql: &'static str,
}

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

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn local_history_has_versioned_migration() {
        assert_eq!(LOCAL_HISTORY_SCHEMA_VERSION, 1);
        assert_eq!(LOCAL_HISTORY_MIGRATIONS.len(), 1);
        assert_eq!(LOCAL_HISTORY_MIGRATIONS[0].version, 1);
        assert!(LOCAL_HISTORY_MIGRATIONS[0]
            .sql
            .contains("CREATE TABLE IF NOT EXISTS local_history_events"));
        assert!(LOCAL_HISTORY_MIGRATIONS[0]
            .sql
            .contains("CREATE TABLE IF NOT EXISTS schema_migrations"));
    }

    #[test]
    fn local_history_schema_stores_only_sanitized_metadata() {
        let schema = LOCAL_HISTORY_MIGRATIONS
            .iter()
            .map(|migration| migration.sql)
            .collect::<String>()
            .to_lowercase();

        for forbidden in LOCAL_HISTORY_FORBIDDEN_COLUMNS {
            assert!(
                !schema_declares_column(&schema, forbidden),
                "local history schema must not store sensitive raw column `{forbidden}`"
            );
        }
    }

    #[test]
    fn local_history_export_columns_are_schema_backed_and_sanitized() {
        let schema = LOCAL_HISTORY_MIGRATIONS
            .iter()
            .map(|migration| migration.sql)
            .collect::<String>()
            .to_lowercase();

        for column in LOCAL_HISTORY_EXPORT_COLUMNS {
            assert!(
                schema.contains(column),
                "export column `{column}` must exist in local history schema"
            );
        }

        for forbidden in LOCAL_HISTORY_FORBIDDEN_COLUMNS {
            assert!(
                !LOCAL_HISTORY_EXPORT_COLUMNS.contains(forbidden),
                "export column `{forbidden}` must not expose sensitive raw data"
            );
        }
    }

    fn schema_declares_column(schema: &str, column: &str) -> bool {
        schema
            .lines()
            .map(str::trim)
            .any(|line| line.starts_with(&format!("{column} ")))
    }
}
