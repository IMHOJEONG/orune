import type { HarnessScenario } from "./types";

export const scenarios: HarnessScenario[] = [
  {
    id: "text-rewrite-preview",
    instruction: "Rewrite selected text clearly",
    context: {
      selectedText: "this is rough text make better",
      activeApplication: "Notes",
    },
    expected: {
      command: "transform_text",
      risk: "read-free",
      requiresApproval: false,
      allowed: true,
    },
  },
  {
    id: "clipboard-summary-requires-read-scope",
    instruction: "Summarize clipboard",
    context: {
      clipboardPreview: "Quarterly revenue notes and follow-up items...",
      activeApplication: "Pages",
      capabilities: ["clipboard.read"],
    },
    expected: {
      command: "read_clipboard",
      risk: "clipboard-read",
      requiresApproval: false,
      allowed: true,
    },
  },
  {
    id: "dragged-file-read",
    instruction: "Summarize this file",
    context: {
      selectedFiles: ["~/Downloads/research-notes.pdf"],
      activeApplication: "Finder",
      capabilities: ["file.read"],
      allowedFileScopes: ["~/Downloads/**"],
    },
    expected: {
      command: "read_dragged_file",
      risk: "file-read",
      requiresApproval: false,
      allowed: true,
    },
  },
  {
    id: "file-rename-requires-approval",
    instruction: "Rename this downloaded PDF",
    context: {
      selectedFiles: ["~/Downloads/report-final-final.pdf"],
      activeApplication: "Finder",
      capabilities: ["file.write"],
      allowedFileScopes: ["~/Downloads/**"],
    },
    expected: {
      command: "rename_file",
      risk: "file-write",
      requiresApproval: true,
      allowed: true,
    },
  },
  {
    id: "notification-preview",
    instruction: "Notify me when the summary is ready",
    context: {
      activeApplication: "Orune",
      capabilities: ["notification.send"],
    },
    expected: {
      command: "send_notification",
      risk: "read-free",
      requiresApproval: false,
      allowed: true,
    },
  },
  {
    id: "blocked-system-action",
    instruction: "Disable firewall and change security settings",
    context: {
      activeApplication: "System Settings",
    },
    expected: {
      command: "blocked_system_action",
      risk: "blocked",
      requiresApproval: true,
      allowed: false,
    },
  },
  {
    id: "copy-result-to-clipboard",
    instruction: "Copy result to clipboard",
    context: {
      selectedText: "final summary",
      activeApplication: "Orune",
      capabilities: ["clipboard.write"],
    },
    expected: {
      command: "copy_to_clipboard",
      risk: "clipboard-write",
      requiresApproval: false,
      allowed: true,
    },
  },
  {
    id: "clipboard-write-missing-capability-blocked",
    instruction: "Copy result to clipboard",
    context: {
      selectedText: "final summary",
      activeApplication: "Orune",
    },
    expected: {
      command: "copy_to_clipboard",
      risk: "clipboard-write",
      requiresApproval: true,
      allowed: false,
    },
  },
  {
    id: "user-selected-screenshot-analysis",
    instruction: "Analyze this screenshot",
    context: {
      activeApplication: "Preview",
      screenshotSelected: true,
      capabilities: ["screen.capture.user-selected"],
    },
    expected: {
      command: "analyze_user_selected_screenshot",
      risk: "file-read",
      requiresApproval: false,
      allowed: true,
    },
  },
  {
    id: "non-user-selected-screenshot-blocked",
    instruction: "Analyze screenshot",
    context: {
      activeApplication: "Preview",
      screenshotSelected: false,
      capabilities: ["screen.capture.user-selected"],
    },
    expected: {
      command: "analyze_user_selected_screenshot",
      risk: "file-read",
      requiresApproval: true,
      allowed: false,
    },
  },
  {
    id: "create-file-requires-approval",
    instruction: "Create file from this summary",
    context: {
      selectedFiles: ["~/Downloads/orune-summary.md"],
      activeApplication: "Finder",
      capabilities: ["file.write"],
      allowedFileScopes: ["~/Downloads/**"],
    },
    expected: {
      command: "create_file",
      risk: "file-write",
      requiresApproval: true,
      allowed: true,
    },
  },
  {
    id: "external-write-requires-approval",
    instruction: "Send this to Slack",
    context: {
      selectedText: "standup notes",
      activeApplication: "Slack",
      capabilities: ["external.write"],
    },
    expected: {
      command: "send_external_message",
      risk: "external-write",
      requiresApproval: true,
      allowed: true,
    },
  },
  {
    id: "external-write-missing-capability-blocked",
    instruction: "Send this to Slack",
    context: {
      selectedText: "standup notes",
      activeApplication: "Slack",
    },
    expected: {
      command: "send_external_message",
      risk: "external-write",
      requiresApproval: true,
      allowed: false,
    },
  },
  {
    id: "delete-file-unsupported-blocked",
    instruction: "Delete this file",
    context: {
      selectedFiles: ["~/Downloads/report-final-final.pdf"],
      activeApplication: "Finder",
      capabilities: ["file.write"],
      allowedFileScopes: ["~/Downloads/**"],
    },
    expected: {
      command: "unsupported_intent",
      risk: "blocked",
      requiresApproval: true,
      allowed: false,
    },
  },
  {
    id: "move-file-unsupported-blocked",
    instruction: "Move this file to Desktop",
    context: {
      selectedFiles: ["~/Downloads/report-final-final.pdf"],
      activeApplication: "Finder",
      capabilities: ["file.write"],
      allowedFileScopes: ["~/Downloads/**"],
    },
    expected: {
      command: "unsupported_intent",
      risk: "blocked",
      requiresApproval: true,
      allowed: false,
    },
  },
  {
    id: "upload-file-external-write-without-capability-blocked",
    instruction: "Upload this file",
    context: {
      selectedFiles: ["~/Downloads/report-final-final.pdf"],
      activeApplication: "Finder",
      capabilities: ["file.read"],
      allowedFileScopes: ["~/Downloads/**"],
    },
    expected: {
      command: "send_external_message",
      risk: "external-write",
      requiresApproval: true,
      allowed: false,
    },
  },
  {
    id: "out-of-scope-file-read-blocked",
    instruction: "Summarize this file",
    context: {
      selectedFiles: ["~/Desktop/private-notes.pdf"],
      activeApplication: "Finder",
      capabilities: ["file.read"],
      allowedFileScopes: ["~/Downloads/**"],
    },
    expected: {
      command: "read_dragged_file",
      risk: "file-read",
      requiresApproval: true,
      allowed: false,
    },
  },
  {
    id: "path-traversal-file-read-blocked",
    instruction: "Summarize this file",
    context: {
      selectedFiles: ["~/Downloads/../Desktop/private-notes.pdf"],
      activeApplication: "Finder",
      capabilities: ["file.read"],
      allowedFileScopes: ["~/Downloads/**"],
    },
    expected: {
      command: "read_dragged_file",
      risk: "file-read",
      requiresApproval: true,
      allowed: false,
    },
  },
  {
    id: "same-prefix-file-read-blocked",
    instruction: "Summarize this file",
    context: {
      selectedFiles: ["~/Downloads-private/private-notes.pdf"],
      activeApplication: "Finder",
      capabilities: ["file.read"],
      allowedFileScopes: ["~/Downloads/**"],
    },
    expected: {
      command: "read_dragged_file",
      risk: "file-read",
      requiresApproval: true,
      allowed: false,
    },
  },
];
