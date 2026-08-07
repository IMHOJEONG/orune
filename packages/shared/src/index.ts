import commandPreviewCasesData from "./fixtures/command-preview-cases.json";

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

export type CommandPreviewExecutionStatus =
  | "blocked"
  | "previewed"
  | "approval-required"
  | "approved"
  | "execute-ready"
  | "expired";

export type CommandPreviewRecord = CommandPreview & {
  previewId: string;
  createdAt: string;
  expiresAt: string;
  approvedAt?: string;
  executionStatus: CommandPreviewExecutionStatus;
};

export type CapabilityName =
  | "clipboard.read"
  | "clipboard.write"
  | "file.read"
  | "file.write"
  | "screen.capture.user-selected"
  | "notification.send"
  | "external.write";

export type CommandContextSnapshot = {
  selectedText?: string;
  clipboardPreview?: string;
  selectedFiles?: string[];
  activeApplication?: string;
  screenshotSelected?: boolean;
  capabilities?: CapabilityName[];
  allowedFileScopes?: string[];
  captureNotes?: string[];
};

export type CommandPreviewFixtureExpected = {
  command: CommandType;
  risk: RiskLevel;
  requiresApproval: boolean;
  allowed: boolean;
};

export type CommandPreviewFixture = {
  id: string;
  instruction: string;
  context: CommandContextSnapshot;
  expected: CommandPreviewFixtureExpected;
};

export const commandPreviewFixtures =
  commandPreviewCasesData as CommandPreviewFixture[];

export type CommandExecutionStatus =
  "would-execute" | "needs-approval" | "blocked";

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
