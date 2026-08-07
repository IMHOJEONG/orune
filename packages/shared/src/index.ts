import commandPreviewCasesData from "./fixtures/command-preview-cases.json";
import commandPreviewSchemaData from "./generated/command-preview.schema.json";
import {
  capabilityNames,
  commandAdapterContractEntries,
  commandAdapterContracts,
  commandAdapterEffectKinds,
  commandAdapterKinds,
  commandAdapterRuntimePhases,
  commandAdapterSupportStates,
  commandExecutionModes,
  commandExecutionPayloadRefKinds,
  commandExecutionPhases,
  commandExecutionTargetRefKinds,
  commandPolicyContractEntries,
  commandPolicyContracts,
  commandProductionExecutionStatuses,
  commandExecutionStatuses,
  commandPreviewExecutionStatuses,
  commandRequiredCapabilities,
  commandRiskLevels,
  commandTypes,
  externalProviderNames,
  externalWriteActions,
  getCommandPolicyContract,
  riskLevels,
  type ExternalWriteScope,
} from "./contracts";
export {
  capabilityNames,
  commandAdapterContractEntries,
  commandAdapterContracts,
  commandAdapterEffectKinds,
  commandAdapterKinds,
  commandAdapterRuntimePhases,
  commandAdapterSupportStates,
  commandExecutionModes,
  commandExecutionPayloadRefKinds,
  commandExecutionPhases,
  commandExecutionTargetRefKinds,
  commandPolicyContractEntries,
  commandPolicyContracts,
  commandProductionExecutionStatuses,
  commandExecutionStatuses,
  commandPreviewExecutionStatuses,
  commandRequiredCapabilities,
  commandRiskLevels,
  commandTypes,
  externalProviderNames,
  externalWriteActions,
  getCommandPolicyContract,
  riskLevels,
  type CommandPolicyContract,
  type CommandAdapterContract,
  type ExternalWriteScope,
  type ExternalWriteTargetRef,
} from "./contracts";

export type RiskLevel = (typeof riskLevels)[number];

export type CommandPreview = {
  instruction: string;
  command: CommandType;
  risk: RiskLevel;
  allowed: boolean;
  requiresApproval: boolean;
  reason: string;
};

export type CommandPreviewExecutionStatus =
  (typeof commandPreviewExecutionStatuses)[number];

export type CommandPreviewRecord = CommandPreview & {
  previewId: string;
  createdAt: string;
  expiresAt: string;
  approvedAt?: string;
  executionStatus: CommandPreviewExecutionStatus;
};

export type CapabilityName = (typeof capabilityNames)[number];

export type CommandContextSnapshot = {
  selectedText?: string;
  clipboardPreview?: string;
  clipboardPayloadPreview?: string;
  selectedFiles?: string[];
  activeApplication?: string;
  screenshotSelected?: boolean;
  screenshotCapture?: {
    captured: boolean;
    hash?: string;
    byteLength?: number;
  };
  capabilities?: CapabilityName[];
  allowedFileScopes?: string[];
  externalScopes?: ExternalWriteScope[];
  captureNotes?: string[];
};

export type CommandPreviewFixtureExpected = {
  command: CommandType;
  risk: RiskLevel;
  requiredCapabilities?: CapabilityName[];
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

export const commandPreviewSchema = commandPreviewSchemaData;

export const commandPolicyContractList = commandPolicyContractEntries;
export const commandAdapterContractList = commandAdapterContractEntries;

export type CommandExecutionStatus = (typeof commandExecutionStatuses)[number];
export type CommandExecutionMode = (typeof commandExecutionModes)[number];
export type CommandExecutionPhase = (typeof commandExecutionPhases)[number];
export type CommandProductionExecutionStatus =
  (typeof commandProductionExecutionStatuses)[number];
export type CommandExecutionTargetRefKind =
  (typeof commandExecutionTargetRefKinds)[number];
export type CommandExecutionPayloadRefKind =
  (typeof commandExecutionPayloadRefKinds)[number];
export type CommandAdapterKind = (typeof commandAdapterKinds)[number];
export type CommandAdapterEffectKind =
  (typeof commandAdapterEffectKinds)[number];
export type CommandAdapterRuntimePhase =
  (typeof commandAdapterRuntimePhases)[number];
export type CommandAdapterSupportState =
  (typeof commandAdapterSupportStates)[number];
export type ExternalProviderName = (typeof externalProviderNames)[number];
export type ExternalWriteAction = (typeof externalWriteActions)[number];

export type CommandExecutionTargetRef = {
  kind: CommandExecutionTargetRefKind;
  hash?: string;
};

export type CommandExecutionPayloadRef = {
  kind: CommandExecutionPayloadRefKind;
  handle?: string;
  hash?: string;
  byteLength?: number;
};

export type CommandExecutionRequest = {
  mode: CommandExecutionMode;
  previewId: string;
  instructionHash: string;
  command: CommandType;
  risk: RiskLevel;
  idempotencyKey: string;
  approvalToken?: string;
  targetRef?: CommandExecutionTargetRef;
  payloadRef?: CommandExecutionPayloadRef;
};

export type CommandExecutionResult = {
  mode: CommandExecutionMode;
  phase: CommandExecutionPhase;
  command: CommandType;
  status: CommandExecutionStatus;
  actualStatus?: CommandProductionExecutionStatus;
  wouldExecute: boolean;
  idempotencyKey?: string;
  reason: string;
};

export type CommandType = (typeof commandTypes)[number];
