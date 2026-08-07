import commandPreviewCasesData from "./fixtures/command-preview-cases.json";
import commandPreviewSchemaData from "./generated/command-preview.schema.json";
import {
  capabilityNames,
  commandPolicyContractEntries,
  commandPolicyContracts,
  commandExecutionStatuses,
  commandPreviewExecutionStatuses,
  commandRequiredCapabilities,
  commandRiskLevels,
  commandTypes,
  getCommandPolicyContract,
  riskLevels,
} from "./contracts";
export {
  capabilityNames,
  commandPolicyContractEntries,
  commandPolicyContracts,
  commandExecutionStatuses,
  commandPreviewExecutionStatuses,
  commandRequiredCapabilities,
  commandRiskLevels,
  commandTypes,
  getCommandPolicyContract,
  riskLevels,
  type CommandPolicyContract,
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

export type CommandExecutionStatus = (typeof commandExecutionStatuses)[number];

export type CommandExecutionResult = {
  mode: "dry-run";
  command: CommandType;
  status: CommandExecutionStatus;
  wouldExecute: boolean;
  reason: string;
};

export type CommandType = (typeof commandTypes)[number];
