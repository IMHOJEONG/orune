export const riskLevels = [
  "read-free",
  "clipboard-read",
  "clipboard-write",
  "file-read",
  "file-write",
  "external-write",
  "blocked",
] as const;

export const commandPreviewExecutionStatuses = [
  "blocked",
  "previewed",
  "approval-required",
  "approved",
  "execute-ready",
  "expired",
] as const;

export const capabilityNames = [
  "clipboard.read",
  "clipboard.write",
  "file.read",
  "file.write",
  "screen.capture.user-selected",
  "notification.send",
  "external.write",
] as const;

export const commandExecutionStatuses = [
  "would-execute",
  "needs-approval",
  "blocked",
] as const;

export const commandTypes = [
  "transform_text",
  "copy_to_clipboard",
  "read_clipboard",
  "summarize_selected_text",
  "analyze_user_selected_screenshot",
  "read_dragged_file",
  "rename_file",
  "create_file",
  "send_notification",
  "send_external_message",
  "blocked_system_action",
  "unsupported_intent",
] as const;
