export type RiskLevel =
  | "read-free"
  | "clipboard-read"
  | "clipboard-write"
  | "file-read"
  | "file-write"
  | "external-write"
  | "blocked";

export type CommandPreview = {
  instruction: string;
  command: CommandType;
  risk: RiskLevel;
  allowed: boolean;
  requiresApproval: boolean;
  reason: string;
};

export type CommandExecutionStatus =
  | "would-execute"
  | "needs-approval"
  | "blocked";

export type CommandExecutionResult = {
  mode: "dry-run";
  command: CommandType;
  status: CommandExecutionStatus;
  wouldExecute: boolean;
  reason: string;
};

export type CommandType =
  | "transform_text"
  | "copy_to_clipboard"
  | "read_clipboard"
  | "summarize_selected_text"
  | "analyze_user_selected_screenshot"
  | "read_dragged_file"
  | "rename_file"
  | "create_file"
  | "send_notification"
  | "send_external_message"
  | "blocked_system_action"
  | "unsupported_intent";
