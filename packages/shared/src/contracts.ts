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

export const externalProviderNames = [
  "slack",
  "email",
  "github",
  "discord",
  "generic",
] as const;

export const externalWriteActions = [
  "send-message",
  "create-issue",
  "upload-file",
  "publish",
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

export const commandExecutionPayloadRefKinds = [
  "none",
  "clipboard-text",
  "external-message",
] as const;

export const commandAdapterKinds = [
  "none",
  "macos-selected-text",
  "macos-screenshot",
  "macos-clipboard",
  "macos-file",
  "macos-notification",
  "provider-external",
] as const;

export const commandAdapterEffectKinds = [
  "none",
  "context-read",
  "clipboard-read",
  "clipboard-write",
  "file-read",
  "file-write",
  "notification",
  "external-write",
] as const;

export const commandAdapterSupportStates = [
  "unavailable",
  "planned",
  "fake",
  "production",
] as const;

export const commandAdapterRuntimePhases = [
  "local-preview",
  "context-capture",
  "runtime-adapter",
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

type CommandTypeValue = (typeof commandTypes)[number];
type RiskLevelValue = (typeof riskLevels)[number];
type CapabilityNameValue = (typeof capabilityNames)[number];
type ExternalProviderNameValue = (typeof externalProviderNames)[number];
type ExternalWriteActionValue = (typeof externalWriteActions)[number];
type CommandAdapterKindValue = (typeof commandAdapterKinds)[number];
type CommandAdapterEffectKindValue = (typeof commandAdapterEffectKinds)[number];
type CommandAdapterSupportStateValue =
  (typeof commandAdapterSupportStates)[number];
type CommandAdapterRuntimePhaseValue =
  (typeof commandAdapterRuntimePhases)[number];

export type CommandPolicyContract = {
  command: CommandTypeValue;
  risk: RiskLevelValue;
  requiredCapabilities: readonly CapabilityNameValue[];
  requiresApproval: boolean;
};

export type CommandAdapterContract = {
  command: CommandTypeValue;
  adapterKind: CommandAdapterKindValue;
  effectKind: CommandAdapterEffectKindValue;
  runtimePhase: CommandAdapterRuntimePhaseValue;
  supportState: CommandAdapterSupportStateValue;
  productionSupported: boolean;
  fakeRuntimeSupported: boolean;
  requiresOneShotApproval: boolean;
  requiresUserSelectedTarget: boolean;
  requiresPayloadPreview: boolean;
};

export type ExternalWriteScope = {
  provider: ExternalProviderNameValue;
  action: ExternalWriteActionValue;
  destinationHash?: string;
};

export type ExternalWriteTargetRef = ExternalWriteScope;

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

export const commandAdapterContracts = {
  transform_text: {
    adapterKind: "none",
    effectKind: "none",
    runtimePhase: "local-preview",
    supportState: "unavailable",
    productionSupported: false,
    fakeRuntimeSupported: false,
    requiresOneShotApproval: false,
    requiresUserSelectedTarget: false,
    requiresPayloadPreview: false,
  },
  copy_to_clipboard: {
    adapterKind: "macos-clipboard",
    effectKind: "clipboard-write",
    runtimePhase: "runtime-adapter",
    supportState: "production",
    productionSupported: true,
    fakeRuntimeSupported: false,
    requiresOneShotApproval: false,
    requiresUserSelectedTarget: false,
    requiresPayloadPreview: true,
  },
  read_clipboard: {
    adapterKind: "macos-clipboard",
    effectKind: "clipboard-read",
    runtimePhase: "context-capture",
    supportState: "production",
    productionSupported: true,
    fakeRuntimeSupported: false,
    requiresOneShotApproval: false,
    requiresUserSelectedTarget: false,
    requiresPayloadPreview: false,
  },
  summarize_selected_text: {
    adapterKind: "macos-selected-text",
    effectKind: "context-read",
    runtimePhase: "context-capture",
    supportState: "production",
    productionSupported: true,
    fakeRuntimeSupported: false,
    requiresOneShotApproval: false,
    requiresUserSelectedTarget: true,
    requiresPayloadPreview: false,
  },
  analyze_user_selected_screenshot: {
    adapterKind: "macos-screenshot",
    effectKind: "context-read",
    runtimePhase: "context-capture",
    supportState: "production",
    productionSupported: true,
    fakeRuntimeSupported: false,
    requiresOneShotApproval: false,
    requiresUserSelectedTarget: true,
    requiresPayloadPreview: false,
  },
  read_dragged_file: {
    adapterKind: "macos-file",
    effectKind: "file-read",
    runtimePhase: "context-capture",
    supportState: "planned",
    productionSupported: false,
    fakeRuntimeSupported: false,
    requiresOneShotApproval: false,
    requiresUserSelectedTarget: true,
    requiresPayloadPreview: false,
  },
  rename_file: {
    adapterKind: "macos-file",
    effectKind: "file-write",
    runtimePhase: "runtime-adapter",
    supportState: "fake",
    productionSupported: false,
    fakeRuntimeSupported: true,
    requiresOneShotApproval: true,
    requiresUserSelectedTarget: true,
    requiresPayloadPreview: false,
  },
  create_file: {
    adapterKind: "macos-file",
    effectKind: "file-write",
    runtimePhase: "runtime-adapter",
    supportState: "fake",
    productionSupported: false,
    fakeRuntimeSupported: true,
    requiresOneShotApproval: true,
    requiresUserSelectedTarget: true,
    requiresPayloadPreview: false,
  },
  send_notification: {
    adapterKind: "macos-notification",
    effectKind: "notification",
    runtimePhase: "runtime-adapter",
    supportState: "production",
    productionSupported: true,
    fakeRuntimeSupported: false,
    requiresOneShotApproval: false,
    requiresUserSelectedTarget: false,
    requiresPayloadPreview: false,
  },
  send_external_message: {
    adapterKind: "provider-external",
    effectKind: "external-write",
    runtimePhase: "runtime-adapter",
    supportState: "unavailable",
    productionSupported: false,
    fakeRuntimeSupported: false,
    requiresOneShotApproval: true,
    requiresUserSelectedTarget: false,
    requiresPayloadPreview: true,
  },
  blocked_system_action: {
    adapterKind: "none",
    effectKind: "none",
    runtimePhase: "blocked",
    supportState: "unavailable",
    productionSupported: false,
    fakeRuntimeSupported: false,
    requiresOneShotApproval: true,
    requiresUserSelectedTarget: false,
    requiresPayloadPreview: false,
  },
  unsupported_intent: {
    adapterKind: "none",
    effectKind: "none",
    runtimePhase: "blocked",
    supportState: "unavailable",
    productionSupported: false,
    fakeRuntimeSupported: false,
    requiresOneShotApproval: true,
    requiresUserSelectedTarget: false,
    requiresPayloadPreview: false,
  },
} as const satisfies Record<
  CommandTypeValue,
  Omit<CommandAdapterContract, "command">
>;

export const commandPolicyContractEntries = commandTypes.map((command) => ({
  command,
  ...commandPolicyContracts[command],
})) as CommandPolicyContract[];

export const commandAdapterContractEntries = commandTypes.map((command) => ({
  command,
  ...commandAdapterContracts[command],
})) as CommandAdapterContract[];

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
