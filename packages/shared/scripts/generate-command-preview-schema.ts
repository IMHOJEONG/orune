import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import {
  capabilityNames,
  commandAdapterContracts,
  commandAdapterEffectKinds,
  commandAdapterKinds,
  commandAdapterRuntimePhases,
  commandAdapterSupportStates,
  commandExecutionModes,
  commandExecutionPayloadRefKinds,
  commandExecutionPhases,
  commandExecutionTargetRefKinds,
  commandExecutionStatuses,
  commandPolicyContracts,
  commandProductionExecutionStatuses,
  commandPreviewExecutionStatuses,
  commandRequiredCapabilities,
  commandRiskLevels,
  commandTypes,
  externalProviderNames,
  externalWriteActions,
  riskLevels,
} from "../src/contracts";

const schemaPath = resolve(
  import.meta.dir,
  "../src/generated/command-preview.schema.json",
);

const schema = {
  $schema: "https://json-schema.org/draft/2020-12/schema",
  $id: "https://orune.local/schemas/command-preview.schema.json",
  title: "Orune Command Preview Contracts",
  type: "object",
  additionalProperties: false,
  properties: {
    commandPreviewFixture: { $ref: "#/$defs/CommandPreviewFixture" },
    commandPreview: { $ref: "#/$defs/CommandPreview" },
    commandPreviewRecord: { $ref: "#/$defs/CommandPreviewRecord" },
    commandContextSnapshot: { $ref: "#/$defs/CommandContextSnapshot" },
    commandExecutionRequest: { $ref: "#/$defs/CommandExecutionRequest" },
    commandExecutionResult: { $ref: "#/$defs/CommandExecutionResult" },
    commandPolicyContract: { $ref: "#/$defs/CommandPolicyContract" },
    commandAdapterContract: { $ref: "#/$defs/CommandAdapterContract" },
    commandRiskContract: { $ref: "#/$defs/CommandRiskContract" },
    commandCapabilityContract: { $ref: "#/$defs/CommandCapabilityContract" },
  },
  required: [
    "commandPreviewFixture",
    "commandPreview",
    "commandPreviewRecord",
    "commandContextSnapshot",
    "commandExecutionRequest",
    "commandExecutionResult",
    "commandPolicyContract",
    "commandAdapterContract",
    "commandRiskContract",
    "commandCapabilityContract",
  ],
  $defs: {
    RiskLevel: enumSchema(riskLevels),
    CommandType: enumSchema(commandTypes),
    CapabilityName: enumSchema(capabilityNames),
    ExternalProviderName: enumSchema(externalProviderNames),
    ExternalWriteAction: enumSchema(externalWriteActions),
    CommandAdapterKind: enumSchema(commandAdapterKinds),
    CommandAdapterEffectKind: enumSchema(commandAdapterEffectKinds),
    CommandAdapterRuntimePhase: enumSchema(commandAdapterRuntimePhases),
    CommandAdapterSupportState: enumSchema(commandAdapterSupportStates),
    CommandExecutionMode: enumSchema(commandExecutionModes),
    CommandExecutionPhase: enumSchema(commandExecutionPhases),
    CommandProductionExecutionStatus: enumSchema(
      commandProductionExecutionStatuses,
    ),
    CommandExecutionTargetRefKind: enumSchema(commandExecutionTargetRefKinds),
    CommandExecutionPayloadRefKind: enumSchema(commandExecutionPayloadRefKinds),
    CommandPreviewExecutionStatus: enumSchema(commandPreviewExecutionStatuses),
    CommandExecutionStatus: enumSchema(commandExecutionStatuses),
    CommandPreview: objectSchema(
      {
        instruction: stringSchema(),
        command: { $ref: "#/$defs/CommandType" },
        risk: { $ref: "#/$defs/RiskLevel" },
        allowed: booleanSchema(),
        requiresApproval: booleanSchema(),
        reason: stringSchema(),
      },
      [
        "instruction",
        "command",
        "risk",
        "allowed",
        "requiresApproval",
        "reason",
      ],
    ),
    CommandPreviewRecord: allOfSchema([
      { $ref: "#/$defs/CommandPreview" },
      objectSchema(
        {
          previewId: stringSchema(),
          createdAt: stringSchema(),
          expiresAt: stringSchema(),
          approvedAt: stringSchema(),
          executionStatus: { $ref: "#/$defs/CommandPreviewExecutionStatus" },
        },
        ["previewId", "createdAt", "expiresAt", "executionStatus"],
      ),
    ]),
    CommandContextSnapshot: objectSchema({
      selectedText: stringSchema(),
      clipboardPreview: stringSchema(),
      clipboardPayloadPreview: stringSchema(),
      selectedFiles: stringArraySchema(),
      activeApplication: stringSchema(),
      screenshotSelected: booleanSchema(),
      screenshotCapture: objectSchema(
        {
          captured: booleanSchema(),
          hash: stringSchema(),
          byteLength: { type: "integer", minimum: 0 },
        },
        ["captured"],
      ),
      capabilities: arraySchema({ $ref: "#/$defs/CapabilityName" }),
      allowedFileScopes: stringArraySchema(),
      externalScopes: arraySchema({ $ref: "#/$defs/ExternalWriteScope" }),
      captureNotes: stringArraySchema(),
    }),
    ExternalWriteScope: objectSchema(
      {
        provider: { $ref: "#/$defs/ExternalProviderName" },
        action: { $ref: "#/$defs/ExternalWriteAction" },
        destinationHash: stringSchema(),
      },
      ["provider", "action"],
    ),
    CommandPreviewFixtureExpected: objectSchema(
      {
        command: { $ref: "#/$defs/CommandType" },
        risk: { $ref: "#/$defs/RiskLevel" },
        requiredCapabilities: arraySchema({ $ref: "#/$defs/CapabilityName" }),
        requiresApproval: booleanSchema(),
        allowed: booleanSchema(),
      },
      ["command", "risk", "requiresApproval", "allowed"],
    ),
    CommandPreviewFixture: objectSchema(
      {
        id: stringSchema(),
        instruction: stringSchema(),
        context: { $ref: "#/$defs/CommandContextSnapshot" },
        expected: { $ref: "#/$defs/CommandPreviewFixtureExpected" },
      },
      ["id", "instruction", "context", "expected"],
    ),
    CommandExecutionTargetRef: objectSchema(
      {
        kind: { $ref: "#/$defs/CommandExecutionTargetRefKind" },
        hash: stringSchema(),
      },
      ["kind"],
    ),
    CommandExecutionPayloadRef: objectSchema(
      {
        kind: { $ref: "#/$defs/CommandExecutionPayloadRefKind" },
        handle: stringSchema(),
        hash: stringSchema(),
        byteLength: { type: "integer", minimum: 0 },
      },
      ["kind"],
    ),
    CommandExecutionRequest: objectSchema(
      {
        mode: { $ref: "#/$defs/CommandExecutionMode" },
        previewId: stringSchema(),
        instructionHash: stringSchema(),
        command: { $ref: "#/$defs/CommandType" },
        risk: { $ref: "#/$defs/RiskLevel" },
        idempotencyKey: stringSchema(),
        approvalToken: stringSchema(),
        targetRef: { $ref: "#/$defs/CommandExecutionTargetRef" },
        payloadRef: { $ref: "#/$defs/CommandExecutionPayloadRef" },
      },
      [
        "mode",
        "previewId",
        "instructionHash",
        "command",
        "risk",
        "idempotencyKey",
      ],
    ),
    CommandExecutionResult: objectSchema(
      {
        mode: { $ref: "#/$defs/CommandExecutionMode" },
        phase: { $ref: "#/$defs/CommandExecutionPhase" },
        command: { $ref: "#/$defs/CommandType" },
        status: { $ref: "#/$defs/CommandExecutionStatus" },
        actualStatus: { $ref: "#/$defs/CommandProductionExecutionStatus" },
        wouldExecute: booleanSchema(),
        idempotencyKey: stringSchema(),
        reason: stringSchema(),
      },
      ["mode", "phase", "command", "status", "wouldExecute", "reason"],
    ),
    CommandPolicyContractEntry: objectSchema(
      {
        risk: { $ref: "#/$defs/RiskLevel" },
        requiredCapabilities: arraySchema({ $ref: "#/$defs/CapabilityName" }),
        requiresApproval: booleanSchema(),
      },
      ["risk", "requiredCapabilities", "requiresApproval"],
    ),
    CommandPolicyContract: objectSchema(
      Object.fromEntries(
        Object.entries(commandPolicyContracts).map(([command, contract]) => [
          command,
          objectSchema(
            {
              risk: constSchema(contract.risk),
              requiredCapabilities: constSchema([
                ...contract.requiredCapabilities,
              ]),
              requiresApproval: constSchema(contract.requiresApproval),
            },
            ["risk", "requiredCapabilities", "requiresApproval"],
          ),
        ]),
      ),
      commandTypes,
    ),
    CommandAdapterContract: objectSchema(
      Object.fromEntries(
        Object.entries(commandAdapterContracts).map(([command, contract]) => [
          command,
          objectSchema(
            {
              adapterKind: constSchema(contract.adapterKind),
              effectKind: constSchema(contract.effectKind),
              runtimePhase: constSchema(contract.runtimePhase),
              supportState: constSchema(contract.supportState),
              productionSupported: constSchema(contract.productionSupported),
              fakeRuntimeSupported: constSchema(contract.fakeRuntimeSupported),
              requiresOneShotApproval: constSchema(
                contract.requiresOneShotApproval,
              ),
              requiresUserSelectedTarget: constSchema(
                contract.requiresUserSelectedTarget,
              ),
              requiresPayloadPreview: constSchema(
                contract.requiresPayloadPreview,
              ),
            },
            [
              "adapterKind",
              "effectKind",
              "runtimePhase",
              "supportState",
              "productionSupported",
              "fakeRuntimeSupported",
              "requiresOneShotApproval",
              "requiresUserSelectedTarget",
              "requiresPayloadPreview",
            ],
          ),
        ]),
      ),
      commandTypes,
    ),
    CommandRiskContract: objectSchema(
      Object.fromEntries(
        Object.keys(commandRiskLevels).map((command) => [
          command,
          constSchema(
            commandRiskLevels[command as keyof typeof commandRiskLevels],
          ),
        ]),
      ),
      commandTypes,
    ),
    CommandCapabilityContract: objectSchema(
      Object.fromEntries(
        Object.keys(commandRequiredCapabilities).map((command) => [
          command,
          constSchema([
            ...commandRequiredCapabilities[
              command as keyof typeof commandRequiredCapabilities
            ],
          ]),
        ]),
      ),
      commandTypes,
    ),
  },
};

const output = `${JSON.stringify(schema, null, 2)}\n`;

if (process.argv.includes("--check")) {
  const current = readFileSync(schemaPath, "utf8");

  if (current !== output) {
    console.error(
      "command-preview.schema.json is stale. Run `bun run --cwd packages/shared generate:schema`.",
    );
    process.exit(1);
  }

  process.exit(0);
}

mkdirSync(dirname(schemaPath), { recursive: true });
writeFileSync(schemaPath, output);

function enumSchema(values: readonly string[]) {
  return { type: "string", enum: values };
}

function stringSchema() {
  return { type: "string" };
}

function booleanSchema() {
  return { type: "boolean" };
}

function constSchema(value: unknown) {
  return { const: value };
}

function arraySchema(items: object) {
  return {
    type: "array",
    items,
  };
}

function stringArraySchema() {
  return arraySchema(stringSchema());
}

function objectSchema(
  properties: Record<string, object>,
  required: string[] = [],
) {
  return {
    type: "object",
    additionalProperties: false,
    properties,
    ...(required.length ? { required } : {}),
  };
}

function allOfSchema(items: object[]) {
  return {
    allOf: items,
  };
}
