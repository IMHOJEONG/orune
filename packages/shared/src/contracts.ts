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

export const commandExecutionModes = ["dry-run", "production"] as const;

export const commandExecutionPhases = [
  "dry-run-review",
  "approval-gate",
  "runtime-adapter",
] as const;

export const commandProductionExecutionStatuses = [
  "executed",
  "failed",
  "cancelled",
  "skipped",
  "adapter-unavailable",
] as const;

export const commandExecutionTargetRefKinds = [
  "none",
  "clipboard",
  "file",
  "screenshot",
  "external",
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

type CommandTypeValue = (typeof commandTypes)[number];
type RiskLevelValue = (typeof riskLevels)[number];
type CapabilityNameValue = (typeof capabilityNames)[number];

export type CommandPolicyContract = {
  command: CommandTypeValue;
  risk: RiskLevelValue;
  requiredCapabilities: readonly CapabilityNameValue[];
  requiresApproval: boolean;
};

export const commandPolicyContracts = {
  transform_text: {
    risk: "read-free",
    requiredCapabilities: [],
    requiresApproval: false,
  },
  copy_to_clipboard: {
    risk: "clipboard-write",
    requiredCapabilities: ["clipboard.write"],
    requiresApproval: false,
  },
  read_clipboard: {
    risk: "clipboard-read",
    requiredCapabilities: ["clipboard.read"],
    requiresApproval: false,
  },
  summarize_selected_text: {
    risk: "read-free",
    requiredCapabilities: [],
    requiresApproval: false,
  },
  analyze_user_selected_screenshot: {
    risk: "file-read",
    requiredCapabilities: ["screen.capture.user-selected"],
    requiresApproval: false,
  },
  read_dragged_file: {
    risk: "file-read",
    requiredCapabilities: ["file.read"],
    requiresApproval: false,
  },
  rename_file: {
    risk: "file-write",
    requiredCapabilities: ["file.write"],
    requiresApproval: true,
  },
  create_file: {
    risk: "file-write",
    requiredCapabilities: ["file.write"],
    requiresApproval: true,
  },
  send_notification: {
    risk: "read-free",
    requiredCapabilities: ["notification.send"],
    requiresApproval: false,
  },
  send_external_message: {
    risk: "external-write",
    requiredCapabilities: ["external.write"],
    requiresApproval: true,
  },
  blocked_system_action: {
    risk: "blocked",
    requiredCapabilities: [],
    requiresApproval: true,
  },
  unsupported_intent: {
    risk: "blocked",
    requiredCapabilities: [],
    requiresApproval: true,
  },
} as const satisfies Record<
  CommandTypeValue,
  Omit<CommandPolicyContract, "command">
>;

export const commandPolicyContractEntries = commandTypes.map((command) => ({
  command,
  ...commandPolicyContracts[command],
})) as CommandPolicyContract[];

export function getCommandPolicyContract(
  command: CommandTypeValue,
): CommandPolicyContract {
  return {
    command,
    ...commandPolicyContracts[command],
  };
}

export const commandRiskLevels = Object.fromEntries(
  commandPolicyContractEntries.map(({ command, risk }) => [command, risk]),
) as Record<CommandTypeValue, RiskLevelValue>;

export const commandRequiredCapabilities = Object.fromEntries(
  commandPolicyContractEntries.map(({ command, requiredCapabilities }) => [
    command,
    requiredCapabilities,
  ]),
) as Record<CommandTypeValue, readonly CapabilityNameValue[]>;
