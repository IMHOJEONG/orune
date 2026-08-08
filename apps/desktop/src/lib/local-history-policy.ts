export type LocalHistoryResultStorageMode = "metadata-only" | "raw-result";
export type LocalHistoryFieldDisposition = "exported" | "excluded";

export type LocalHistoryFieldPolicy = {
  id: string;
  label: string;
  disposition: LocalHistoryFieldDisposition;
  reason: string;
};

export type LocalHistoryPolicyOption = {
  id: LocalHistoryResultStorageMode;
  label: string;
  description: string;
  enabled: boolean;
};

export type LocalHistoryPersistencePolicy = {
  persistenceState: "planned";
  activeResultStorageMode: LocalHistoryResultStorageMode;
  retentionDays: number;
  exportMode: "sanitized-allowlist";
  deleteMode: "hard-delete";
  deleteReturnMode: "counts-only";
  resultStorageOptions: LocalHistoryPolicyOption[];
  exportFields: LocalHistoryFieldPolicy[];
  excludedFields: LocalHistoryFieldPolicy[];
};

export const localHistoryExportFieldIds = [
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
] as const;

export const localHistoryExcludedFieldIds = [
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
] as const;

export const defaultLocalHistoryPolicy: LocalHistoryPersistencePolicy = {
  persistenceState: "planned",
  activeResultStorageMode: "metadata-only",
  retentionDays: 30,
  exportMode: "sanitized-allowlist",
  deleteMode: "hard-delete",
  deleteReturnMode: "counts-only",
  resultStorageOptions: [
    {
      id: "metadata-only",
      label: "Metadata only",
      description: "Command, risk, status, preview id, and length metadata.",
      enabled: true,
    },
    {
      id: "raw-result",
      label: "Raw result text",
      description: "Unavailable until encrypted opt-in storage is designed.",
      enabled: false,
    },
  ],
  exportFields: localHistoryExportFieldIds.map((id) => ({
    id,
    label: formatLocalHistoryFieldLabel(id),
    disposition: "exported",
    reason: "Sanitized metadata column backed by native schema.",
  })),
  excludedFields: localHistoryExcludedFieldIds.map((id) => ({
    id,
    label: formatLocalHistoryFieldLabel(id),
    disposition: "excluded",
    reason: "Raw context or generated content is not exportable.",
  })),
};

export function canStoreRawResultText(
  _policy: LocalHistoryPersistencePolicy = defaultLocalHistoryPolicy,
) {
  return false;
}

export function getActiveResultStorageOption(
  policy: LocalHistoryPersistencePolicy = defaultLocalHistoryPolicy,
) {
  return policy.resultStorageOptions.find(
    (option) => option.id === policy.activeResultStorageMode,
  );
}

export function canExportLocalHistoryField(
  fieldId: string,
  _policy: LocalHistoryPersistencePolicy = defaultLocalHistoryPolicy,
) {
  return (
    localHistoryExportFieldIds.includes(
      fieldId as (typeof localHistoryExportFieldIds)[number],
    ) &&
    !localHistoryExcludedFieldIds.includes(
      fieldId as (typeof localHistoryExcludedFieldIds)[number],
    )
  );
}

export function canDeleteReturnRowBodies(
  _policy: LocalHistoryPersistencePolicy = defaultLocalHistoryPolicy,
) {
  return false;
}

function formatLocalHistoryFieldLabel(fieldId: string) {
  return fieldId
    .split("_")
    .map((part) => `${part.charAt(0).toUpperCase()}${part.slice(1)}`)
    .join(" ");
}
