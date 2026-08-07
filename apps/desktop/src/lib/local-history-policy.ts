export type LocalHistoryResultStorageMode = "metadata-only" | "raw-result";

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
  resultStorageOptions: LocalHistoryPolicyOption[];
};

export const defaultLocalHistoryPolicy: LocalHistoryPersistencePolicy = {
  persistenceState: "planned",
  activeResultStorageMode: "metadata-only",
  retentionDays: 30,
  exportMode: "sanitized-allowlist",
  deleteMode: "hard-delete",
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
