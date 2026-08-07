import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import {
  capabilityNames,
  commandExecutionStatuses,
  commandPolicyContracts,
  commandPreviewExecutionStatuses,
  commandRequiredCapabilities,
  commandRiskLevels,
  commandTypes,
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
    commandExecutionResult: { $ref: "#/$defs/CommandExecutionResult" },
    commandPolicyContract: { $ref: "#/$defs/CommandPolicyContract" },
    commandRiskContract: { $ref: "#/$defs/CommandRiskContract" },
    commandCapabilityContract: { $ref: "#/$defs/CommandCapabilityContract" },
  },
  required: [
    "commandPreviewFixture",
    "commandPreview",
    "commandPreviewRecord",
    "commandContextSnapshot",
    "commandExecutionResult",
    "commandPolicyContract",
    "commandRiskContract",
    "commandCapabilityContract",
  ],
  $defs: {
    RiskLevel: enumSchema(riskLevels),
    CommandType: enumSchema(commandTypes),
    CapabilityName: enumSchema(capabilityNames),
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
      selectedFiles: stringArraySchema(),
      activeApplication: stringSchema(),
      screenshotSelected: booleanSchema(),
      capabilities: arraySchema({ $ref: "#/$defs/CapabilityName" }),
      allowedFileScopes: stringArraySchema(),
      captureNotes: stringArraySchema(),
    }),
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
    CommandExecutionResult: objectSchema(
      {
        mode: { const: "dry-run" },
        command: { $ref: "#/$defs/CommandType" },
        status: { $ref: "#/$defs/CommandExecutionStatus" },
        wouldExecute: booleanSchema(),
        reason: stringSchema(),
      },
      ["mode", "command", "status", "wouldExecute", "reason"],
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
