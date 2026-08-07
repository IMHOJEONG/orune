import { describe, expect, test } from "bun:test";
import {
  capabilityNames,
  commandAdapterContracts,
  commandAdapterEffectKinds,
  commandAdapterKinds,
  commandAdapterSupportStates,
  commandExecutionModes,
  commandExecutionPayloadRefKinds,
  commandExecutionPhases,
  commandExecutionTargetRefKinds,
  commandPolicyContracts,
  commandProductionExecutionStatuses,
  commandRequiredCapabilities,
  commandPreviewFixtures,
  commandPreviewSchema,
  commandRiskLevels,
  commandTypes,
  externalProviderNames,
  externalWriteActions,
  riskLevels,
} from ".";

describe("command preview generated schema", () => {
  test("contains the public command preview enum contracts", () => {
    expect(commandPreviewSchema.$defs.RiskLevel.enum).toEqual(riskLevels);
    expect(commandPreviewSchema.$defs.CommandType.enum).toEqual(commandTypes);
    expect(commandPreviewSchema.$defs.CapabilityName.enum).toEqual(
      capabilityNames,
    );
    expect(commandPreviewSchema.$defs.ExternalProviderName.enum).toEqual(
      externalProviderNames,
    );
    expect(commandPreviewSchema.$defs.ExternalWriteAction.enum).toEqual(
      externalWriteActions,
    );
    expect(commandPreviewSchema.$defs.CommandAdapterKind.enum).toEqual(
      commandAdapterKinds,
    );
    expect(commandPreviewSchema.$defs.CommandAdapterEffectKind.enum).toEqual(
      commandAdapterEffectKinds,
    );
    expect(commandPreviewSchema.$defs.CommandAdapterSupportState.enum).toEqual(
      commandAdapterSupportStates,
    );
    expect(commandPreviewSchema.$defs.CommandExecutionMode.enum).toEqual(
      commandExecutionModes,
    );
    expect(commandPreviewSchema.$defs.CommandExecutionPhase.enum).toEqual(
      commandExecutionPhases,
    );
    expect(
      commandPreviewSchema.$defs.CommandProductionExecutionStatus.enum,
    ).toEqual(commandProductionExecutionStatuses);
    expect(
      commandPreviewSchema.$defs.CommandExecutionTargetRefKind.enum,
    ).toEqual(commandExecutionTargetRefKinds);
    expect(
      commandPreviewSchema.$defs.CommandExecutionPayloadRefKind.enum,
    ).toEqual(commandExecutionPayloadRefKinds);
    expect(commandPreviewSchema.properties.commandExecutionRequest.$ref).toBe(
      "#/$defs/CommandExecutionRequest",
    );
    expect(
      commandPreviewSchema.$defs.CommandContextSnapshot.properties
        ?.externalScopes?.items?.$ref,
    ).toBe("#/$defs/ExternalWriteScope");
    expect(
      commandPreviewSchema.$defs.CommandContextSnapshot.properties
        ?.clipboardPayloadPreview?.type,
    ).toBe("string");
    expect(
      Object.keys(
        commandPreviewSchema.$defs.CommandPolicyContract.properties ?? {},
      ),
    ).toEqual(commandTypes);
    expect(
      Object.keys(
        commandPreviewSchema.$defs.CommandAdapterContract.properties ?? {},
      ),
    ).toEqual(commandTypes);
    expect(
      Object.keys(
        commandPreviewSchema.$defs.CommandRiskContract.properties ?? {},
      ),
    ).toEqual(commandTypes);
    expect(
      Object.keys(
        commandPreviewSchema.$defs.CommandCapabilityContract.properties ?? {},
      ),
    ).toEqual(commandTypes);
  });

  test("keeps command policy maps aligned with public enums", () => {
    expect(Object.keys(commandPolicyContracts)).toEqual(commandTypes);
    expect(Object.keys(commandAdapterContracts)).toEqual(commandTypes);
    expect(Object.keys(commandRiskLevels)).toEqual(commandTypes);
    expect(Object.keys(commandRequiredCapabilities)).toEqual(commandTypes);

    for (const command of commandTypes) {
      const schemaContract =
        commandPreviewSchema.$defs.CommandPolicyContract.properties?.[command];
      const schemaAdapter =
        commandPreviewSchema.$defs.CommandAdapterContract.properties?.[command];
      const schemaRisk =
        commandPreviewSchema.$defs.CommandRiskContract.properties?.[command];
      const schemaCapabilities =
        commandPreviewSchema.$defs.CommandCapabilityContract.properties?.[
          command
        ];

      expect(commandPolicyContracts[command].risk).toBe(
        commandRiskLevels[command],
      );
      expect(commandPolicyContracts[command].requiredCapabilities).toEqual(
        commandRequiredCapabilities[command],
      );
      expect(schemaContract?.properties?.risk?.const).toBe(
        commandPolicyContracts[command].risk,
      );
      expect(schemaContract?.properties?.requiredCapabilities?.const).toEqual(
        commandPolicyContracts[command].requiredCapabilities,
      );
      expect(schemaContract?.properties?.requiresApproval?.const).toBe(
        commandPolicyContracts[command].requiresApproval,
      );
      expect(schemaRisk?.const).toBe(commandRiskLevels[command]);
      expect(schemaCapabilities?.const).toEqual(
        commandRequiredCapabilities[command],
      );
      expect(schemaAdapter?.properties?.adapterKind?.const).toBe(
        commandAdapterContracts[command].adapterKind,
      );
      expect(schemaAdapter?.properties?.effectKind?.const).toBe(
        commandAdapterContracts[command].effectKind,
      );
      expect(schemaAdapter?.properties?.runtimePhase?.const).toBe(
        commandAdapterContracts[command].runtimePhase,
      );
      expect(schemaAdapter?.properties?.supportState?.const).toBe(
        commandAdapterContracts[command].supportState,
      );
      expect(schemaAdapter?.properties?.productionSupported?.const).toBe(
        commandAdapterContracts[command].productionSupported,
      );
      expect(schemaAdapter?.properties?.fakeRuntimeSupported?.const).toBe(
        commandAdapterContracts[command].fakeRuntimeSupported,
      );
      expect(schemaAdapter?.properties?.requiresPayloadPreview?.const).toBe(
        commandAdapterContracts[command].requiresPayloadPreview,
      );
      expect(riskLevels).toContain(commandRiskLevels[command]);

      for (const capability of commandRequiredCapabilities[command]) {
        expect(capabilityNames).toContain(capability);
      }
    }
  });

  test("keeps real OS adapter support narrower than fake runtime support", () => {
    const productionSupportedCommands = commandTypes.filter(
      (command) => commandAdapterContracts[command].productionSupported,
    );
    const fakeCommands = commandTypes.filter(
      (command) => commandAdapterContracts[command].supportState === "fake",
    );
    const productionCommands = commandTypes.filter(
      (command) =>
        commandAdapterContracts[command].supportState === "production",
    );
    const productionRuntimeCommands = productionCommands.filter(
      (command) =>
        commandAdapterContracts[command].runtimePhase === "runtime-adapter",
    );
    const productionContextCaptureCommands = productionCommands.filter(
      (command) =>
        commandAdapterContracts[command].runtimePhase === "context-capture",
    );

    expect(productionSupportedCommands).toEqual([
      "copy_to_clipboard",
      "read_clipboard",
      "summarize_selected_text",
      "analyze_user_selected_screenshot",
      "send_notification",
    ]);
    expect(fakeCommands).toEqual(["rename_file", "create_file"]);
    expect(productionCommands).toEqual([
      "copy_to_clipboard",
      "read_clipboard",
      "summarize_selected_text",
      "analyze_user_selected_screenshot",
      "send_notification",
    ]);
    expect(productionRuntimeCommands).toEqual([
      "copy_to_clipboard",
      "send_notification",
    ]);
    expect(productionContextCaptureCommands).toEqual([
      "read_clipboard",
      "summarize_selected_text",
      "analyze_user_selected_screenshot",
    ]);
    expect(
      commandAdapterContracts.send_external_message.fakeRuntimeSupported,
    ).toBe(false);
    expect(commandAdapterContracts.send_external_message.supportState).toBe(
      "unavailable",
    );

    for (const command of fakeCommands) {
      expect(commandAdapterContracts[command].fakeRuntimeSupported).toBe(true);
      expect(commandAdapterContracts[command].productionSupported).toBe(false);
    }
    for (const command of productionCommands) {
      expect(commandAdapterContracts[command].fakeRuntimeSupported).toBe(false);
      expect(commandAdapterContracts[command].productionSupported).toBe(true);
    }
  });

  test("keeps clipboard write gated by payload preview in production", () => {
    expect(commandAdapterContracts.copy_to_clipboard.supportState).toBe(
      "production",
    );
    expect(commandAdapterContracts.copy_to_clipboard.productionSupported).toBe(
      true,
    );
    expect(
      commandAdapterContracts.copy_to_clipboard.requiresPayloadPreview,
    ).toBe(true);
    expect(commandAdapterContracts.read_clipboard.supportState).toBe(
      "production",
    );
    expect(commandAdapterContracts.read_clipboard.productionSupported).toBe(
      true,
    );
  });

  test("validates shared command preview fixtures", () => {
    const errors = commandPreviewFixtures.flatMap(validateFixture);

    expect(errors).toEqual([]);
  });
});

function validateFixture(fixture: unknown) {
  return validateObject(
    fixture,
    commandPreviewSchema.$defs.CommandPreviewFixture,
    "fixture",
  );
}

function validateObject(value: unknown, schema: SchemaObject, path: string) {
  const errors: string[] = [];

  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return [`${path} must be an object`];
  }

  const record = value as Record<string, unknown>;
  const properties = schema.properties ?? {};
  const allowedKeys = new Set(Object.keys(properties));

  for (const requiredKey of schema.required ?? []) {
    if (!(requiredKey in record)) {
      errors.push(`${path}.${requiredKey} is required`);
    }
  }

  if (schema.additionalProperties === false) {
    for (const key of Object.keys(record)) {
      if (!allowedKeys.has(key)) {
        errors.push(`${path}.${key} is not allowed`);
      }
    }
  }

  for (const [key, propertySchema] of Object.entries(properties)) {
    if (record[key] === undefined) {
      continue;
    }

    errors.push(
      ...validateValue(record[key], propertySchema, `${path}.${key}`),
    );
  }

  return errors;
}

function validateValue(value: unknown, schema: SchemaValue, path: string) {
  const resolved = resolveSchema(schema);

  if (resolved.$ref) {
    return [`${path} has unresolved schema ref ${resolved.$ref}`];
  }

  if (resolved.enum) {
    return resolved.enum.includes(value as string)
      ? []
      : [`${path} must be one of ${resolved.enum.join(", ")}`];
  }

  if (resolved.const !== undefined) {
    return value === resolved.const
      ? []
      : [`${path} must be ${resolved.const}`];
  }

  if (resolved.type === "string") {
    return typeof value === "string" ? [] : [`${path} must be a string`];
  }

  if (resolved.type === "boolean") {
    return typeof value === "boolean" ? [] : [`${path} must be a boolean`];
  }

  if (resolved.type === "array") {
    if (!Array.isArray(value)) {
      return [`${path} must be an array`];
    }

    return value.flatMap((item, index) =>
      validateValue(item, resolved.items, `${path}[${index}]`),
    );
  }

  if (resolved.type === "object") {
    return validateObject(value, resolved, path);
  }

  return [];
}

function resolveSchema(schema: SchemaValue): SchemaValue {
  if (!schema.$ref) {
    return schema;
  }

  const refName = schema.$ref.replace("#/$defs/", "");
  return commandPreviewSchema.$defs[refName] as SchemaValue;
}

type SchemaValue = {
  $ref?: string;
  const?: unknown;
  enum?: string[];
  type?: string;
  items?: SchemaValue;
  properties?: Record<string, SchemaValue>;
  required?: string[];
  additionalProperties?: boolean;
};

type SchemaObject = SchemaValue & {
  properties?: Record<string, SchemaValue>;
};
