import { describe, expect, test } from "bun:test";
import {
  createModelAdapterTextResultProvider,
  createTextTransformResult,
  generateTextResult,
  getTextResultProviderBoundary,
  resolveTextResultProvider,
  sanitizeTextResultProviderError,
  simulatedFailureTextResultProvider,
  simulatedPartialTextResultProvider,
  isTextResultCommand,
  localDraftTextResultProvider,
} from "./text-result-provider";

describe("text result provider", () => {
  test("uses a free local draft provider by default", async () => {
    const output = await generateTextResult({
      previewId: "preview-provider",
      command: "transform_text",
      instruction: "Rewrite: rough draft",
      now: new Date("2026-08-07T00:00:00Z"),
    });

    expect(localDraftTextResultProvider.kind).toBe("local-draft");
    expect(localDraftTextResultProvider.freeToRunLocally).toBe(true);
    expect(output.status).toBe("ready");
    expect(output.result.providerKind).toBe("local-draft");
    expect(output.result.body).toBe("Polished final draft.");
  });

  test("maps provider kinds to visible provider and network boundaries", () => {
    expect(getTextResultProviderBoundary("local-draft")).toMatchObject({
      providerLabel: "Local rule draft",
      networkLabel: "Not sent",
      outputLabel: "Rule draft",
      modelOutput: false,
      requiresNetworkConsent: false,
    });
    expect(getTextResultProviderBoundary("ollama-planned")).toMatchObject({
      providerLabel: "Local Model Beta",
      networkLabel: "Local only",
      outputLabel: "Model draft",
      modelOutput: true,
      requiresNetworkConsent: false,
    });
    expect(
      getTextResultProviderBoundary("openai-compatible-planned"),
    ).toMatchObject({
      providerLabel: "External model",
      networkLabel: "Sent to provider",
      outputLabel: "Model draft",
      modelOutput: true,
      requiresNetworkConsent: true,
    });
  });

  test("creates result metadata without storing provider prompt fields", () => {
    const result = createTextTransformResult({
      previewId: "preview-provider",
      command: "transform_text",
      instruction: "Rewrite: __SOURCE_SENTINEL__",
      now: new Date("2026-08-07T00:00:00Z"),
    });

    expect(result).not.toBeNull();
    expect(result?.providerKind).toBe("local-draft");
    expect(Object.keys(result ?? {})).not.toContain("prompt");
    expect(Object.keys(result ?? {})).not.toContain("modelResponse");
  });

  test("blocks external providers without matching network consent", async () => {
    let providerCalls = 0;
    const externalProvider = {
      kind: "openai-compatible-planned" as const,
      label: "External model",
      freeToRunLocally: false,
      async generate(input) {
        providerCalls += 1;
        const result = createTextTransformResult(
          input,
          "openai-compatible-planned",
        );

        if (!result) {
          throw new Error("No result.");
        }

        return {
          status: "ready" as const,
          result,
        };
      },
    };

    expect.assertions(3);

    try {
      await generateTextResult(
        {
          previewId: "preview-provider",
          command: "transform_text",
          instruction: "Rewrite: __SOURCE_SENTINEL__",
        },
        externalProvider,
      );
    } catch (error) {
      expect(error).toBeInstanceOf(Error);
      expect(sanitizeTextResultProviderError(error)).toBe(
        "Network consent required before provider call.",
      );
    }

    expect(providerCalls).toBe(0);
  });

  test("allows external providers with matching network consent", async () => {
    let providerCalls = 0;
    const externalProvider = {
      kind: "openai-compatible-planned" as const,
      label: "External model",
      freeToRunLocally: false,
      async generate(input) {
        providerCalls += 1;
        const result = createTextTransformResult(
          input,
          "openai-compatible-planned",
        );

        if (!result) {
          throw new Error("No result.");
        }

        return {
          status: "ready" as const,
          result,
        };
      },
    };

    const output = await generateTextResult(
      {
        previewId: "preview-provider",
        command: "transform_text",
        instruction: "Rewrite: __SOURCE_SENTINEL__",
        networkConsent: {
          granted: true,
          providerKind: "openai-compatible-planned",
          previewId: "preview-provider",
        },
      },
      externalProvider,
    );

    expect(providerCalls).toBe(1);
    expect(output.result.providerKind).toBe("openai-compatible-planned");
  });

  test("keeps model adapter prompt and raw response out of text result metadata", async () => {
    let capturedPrompt = "";
    const provider = createModelAdapterTextResultProvider({
      kind: "openai-compatible-planned",
      label: "External model",
      freeToRunLocally: false,
      async runAdapter(input) {
        capturedPrompt = input.prompt;
        const adapterResponse = {
          status: "ready",
          title: "__RAW_TITLE_SENTINEL__",
          body: "Thanks for the context. I will send a concise update.",
          rawPrompt: input.prompt,
          rawResponse: "__RAW_RESPONSE_SENTINEL__",
        } as const;

        return adapterResponse;
      },
    });

    const output = await generateTextResult(
      {
        previewId: "preview-adapter",
        command: "transform_text",
        instruction: "Customer reply: __SOURCE_SENTINEL__ is blocked",
        now: new Date("2026-08-07T00:00:00Z"),
        networkConsent: {
          granted: true,
          providerKind: "openai-compatible-planned",
          previewId: "preview-adapter",
        },
      },
      provider,
    );

    expect(capturedPrompt).toContain("__SOURCE_SENTINEL__");
    expect(capturedPrompt).toContain(
      "Do not add facts, dates, owners, promises, or commitments",
    );
    expect(output.status).toBe("ready");
    expect(output.result).toEqual({
      id: "result-preview-adapter",
      previewId: "preview-adapter",
      command: "transform_text",
      title: "Model transform draft",
      body: "Thanks for the context. I will send a concise update.",
      sourceKind: "instruction",
      providerKind: "openai-compatible-planned",
      createdAt: "2026-08-07T00:00:00.000Z",
    });
    expect(Object.keys(output.result)).not.toContain("prompt");
    expect(Object.keys(output.result)).not.toContain("rawPrompt");
    expect(Object.keys(output.result)).not.toContain("rawResponse");
    expect(Object.keys(output.result)).not.toContain("sourceText");
    expect(JSON.stringify(output.result)).not.toContain("__RAW_TITLE_SENTINEL__");
    expect(JSON.stringify(output.result)).not.toContain("__SOURCE_SENTINEL__");
    expect(JSON.stringify(output.result)).not.toContain(
      "__RAW_RESPONSE_SENTINEL__",
    );
  });

  test("does not call an external model adapter without matching consent", async () => {
    let adapterCalls = 0;
    const provider = createModelAdapterTextResultProvider({
      kind: "openai-compatible-planned",
      label: "External model",
      freeToRunLocally: false,
      async runAdapter() {
        adapterCalls += 1;

        return {
          status: "ready",
          body: "This should not be generated without consent.",
        };
      },
    });

    let rejectedCalls = 0;
    const inputs = [
      {
        previewId: "preview-no-consent",
        command: "transform_text" as const,
        instruction: "Rewrite: __SOURCE_SENTINEL__",
      },
      {
        previewId: "preview-no-consent",
        command: "transform_text" as const,
        instruction: "Rewrite: __SOURCE_SENTINEL__",
        networkConsent: {
          granted: true,
          providerKind: "openai-compatible-planned" as const,
          previewId: "preview-different",
        },
      },
    ];

    for (const input of inputs) {
      try {
        await generateTextResult(input, provider);
      } catch (error) {
        rejectedCalls += 1;
        expect(error).toBeInstanceOf(Error);
        expect(sanitizeTextResultProviderError(error)).toBe(
          "Network consent required before provider call.",
        );
      }
    }

    expect(rejectedCalls).toBe(2);
    expect(adapterCalls).toBe(0);
  });

  test("keeps partial model adapter output usable through the provider contract", async () => {
    const provider = createModelAdapterTextResultProvider({
      kind: "ollama-planned",
      label: "Local model",
      freeToRunLocally: true,
      async runAdapter() {
        return {
          status: "partial",
          body: "Partial local model draft.",
        };
      },
    });

    const output = await generateTextResult(
      {
        previewId: "preview-partial-adapter",
        command: "summarize_selected_text",
        instruction: "Summarize: launch moved to Friday",
        now: new Date("2026-08-07T00:00:00Z"),
      },
      provider,
    );

    expect(output.status).toBe("partial");
    expect(output.result.title).toBe("Model summary draft");
    expect(output.result.body).toBe("Partial local model draft.");
    expect(output.result.providerKind).toBe("ollama-planned");
  });

  test("supports retrying a transient model adapter failure with the same consent", async () => {
    let adapterCalls = 0;
    const provider = createModelAdapterTextResultProvider({
      kind: "openai-compatible-planned",
      label: "External model",
      freeToRunLocally: false,
      async runAdapter() {
        adapterCalls += 1;

        if (adapterCalls === 1) {
          throw new Error("__TRANSIENT_PROVIDER_ERROR_SENTINEL__");
        }

        return {
          status: "ready",
          body: "Recovered model draft.",
          rawResponse: "__RAW_RECOVERED_RESPONSE_SENTINEL__",
        };
      },
    });
    const input = {
      previewId: "preview-retry-adapter",
      command: "transform_text" as const,
      instruction: "Rewrite: __RETRY_SOURCE_SENTINEL__",
      now: new Date("2026-08-07T00:00:00Z"),
      networkConsent: {
        granted: true as const,
        providerKind: "openai-compatible-planned" as const,
        previewId: "preview-retry-adapter",
      },
    };

    try {
      await generateTextResult(input, provider);
    } catch (error) {
      expect(sanitizeTextResultProviderError(error)).toBe(
        "Text result provider failed.",
      );
    }

    const output = await generateTextResult(input, provider);

    expect(adapterCalls).toBe(2);
    expect(output.status).toBe("ready");
    expect(output.result.body).toBe("Recovered model draft.");
    expect(JSON.stringify(output.result)).not.toContain(
      "__RAW_RECOVERED_RESPONSE_SENTINEL__",
    );
    expect(JSON.stringify(output.result)).not.toContain(
      "__RETRY_SOURCE_SENTINEL__",
    );
  });

  test("falls back to local draft when network is disabled for external providers", async () => {
    let providerCalls = 0;
    const externalProvider = {
      kind: "openai-compatible-planned" as const,
      label: "External model",
      freeToRunLocally: false,
      async generate(input) {
        providerCalls += 1;
        const result = createTextTransformResult(
          input,
          "openai-compatible-planned",
        );

        if (!result) {
          throw new Error("No result.");
        }

        return {
          status: "ready" as const,
          result,
        };
      },
    };

    const resolution = resolveTextResultProvider({
      preferredProvider: externalProvider,
      networkDisabled: true,
    });
    const output = await generateTextResult(
      {
        previewId: "preview-provider",
        command: "transform_text",
        instruction: "Rewrite: __SOURCE_SENTINEL__",
      },
      resolution.activeProvider,
    );

    expect(resolution.activeProvider.kind).toBe("local-draft");
    expect(resolution.requestedProviderKind).toBe("openai-compatible-planned");
    expect(resolution.fallbackReason).toBe("network-disabled");
    expect(providerCalls).toBe(0);
    expect(output.result.providerKind).toBe("local-draft");
  });

  test("creates a polite reply draft for ready-to-send copy", () => {
    const result = createTextTransformResult({
      previewId: "preview-polite",
      command: "transform_text",
      instruction: "Make polite: send the report now",
      now: new Date("2026-08-07T00:00:00Z"),
    });

    expect(result?.title).toBe("Polite reply draft");
    expect(result?.body).toContain("Hi,");
    expect(result?.body).toContain(
      "Could you please help with the following when you have a chance?",
    );
    expect(result?.body).toContain("Send the report when you have a chance.");
    expect(result?.body).toContain("when you have a chance");
    expect(result?.body).toContain("Thank you.");
  });

  test("creates a concise Slack-ready draft", () => {
    const result = createTextTransformResult({
      previewId: "preview-slack",
      command: "transform_text",
      instruction:
        "Shorten for Slack: the launch review moved to Friday. design notes are still open",
      now: new Date("2026-08-07T00:00:00Z"),
    });

    expect(result?.title).toBe("Slack-ready draft");
    expect(result?.body).toBe(
      "Update: The launch review moved to Friday.\nNext: Design notes are still open.",
    );
  });

  test("creates a customer reply draft", () => {
    const result = createTextTransformResult({
      previewId: "preview-customer",
      command: "transform_text",
      instruction: "Customer reply: the delivery is delayed",
      now: new Date("2026-08-07T00:00:00Z"),
    });

    expect(result?.title).toBe("Customer reply draft");
    expect(result?.body).toContain("Thanks for reaching out.");
    expect(result?.body).toContain("Current update: The delivery is delayed.");
    expect(result?.body).toContain("share the next confirmed update");
  });

  test("creates copy-ready local scenario drafts without model wording", () => {
    const samples = [
      createTextTransformResult({
        previewId: "preview-value-polite",
        command: "transform_text",
        instruction: "Make polite: send the draft asap",
        now: new Date("2026-08-07T00:00:00Z"),
      }),
      createTextTransformResult({
        previewId: "preview-value-slack",
        command: "transform_text",
        instruction: "Shorten for Slack: launch moved to Friday",
        now: new Date("2026-08-07T00:00:00Z"),
      }),
      createTextTransformResult({
        previewId: "preview-value-customer",
        command: "transform_text",
        instruction: "Customer reply: the account review is still in progress",
        now: new Date("2026-08-07T00:00:00Z"),
      }),
      createTextTransformResult({
        previewId: "preview-value-actions",
        command: "transform_text",
        instruction: "Action items: confirm owner, send notes, schedule review",
        now: new Date("2026-08-07T00:00:00Z"),
      }),
    ];

    for (const result of samples) {
      expect(result?.providerKind).toBe("local-draft");
      expect(result?.body).not.toContain("AI");
      expect(result?.body).not.toContain("model");
      expect(result?.body.length).toBeGreaterThan(20);
    }
  });

  test("keeps sanitized scenario fixtures useful as local baselines", () => {
    const scenarios = [
      {
        name: "polite reply",
        instruction: "Make polite: send the launch summary asap",
        expectedTitle: "Polite reply draft",
        expectedBodyParts: [
          "Hi,",
          "Could you please help with the following",
          "Send the launch summary when possible.",
        ],
      },
      {
        name: "slack update",
        instruction:
          "Shorten for Slack: release checklist is ready. design review is tomorrow",
        expectedTitle: "Slack-ready draft",
        expectedBodyParts: [
          "Update: Release checklist is ready.",
          "Next: Design review is tomorrow.",
        ],
      },
      {
        name: "customer reply",
        instruction:
          "Customer reply: the account review is still in progress",
        expectedTitle: "Customer reply draft",
        expectedBodyParts: [
          "Thanks for reaching out.",
          "Current update: The account review is still in progress.",
          "share the next confirmed update",
        ],
      },
      {
        name: "action items",
        instruction: "Action items: confirm owner, send notes",
        expectedTitle: "Action items draft",
        expectedBodyParts: [
          "1. Confirm owner.",
          "Owner: Unassigned",
          "Next: Confirm or complete this item.",
        ],
      },
      {
        name: "summary",
        instruction:
          "Summary: launch moved to Friday. design notes are open.",
        expectedTitle: "Summary draft",
        expectedBodyParts: [
          "Summary:",
          "- Main idea: Launch moved to Friday.",
          "- Key detail: Design notes are open.",
        ],
      },
    ];

    for (const scenario of scenarios) {
      const result = createTextTransformResult({
        previewId: `preview-${scenario.name.replace(/\s+/g, "-")}`,
        command: "transform_text",
        instruction: scenario.instruction,
        now: new Date("2026-08-07T00:00:00Z"),
      });

      expect(result?.title).toBe(scenario.expectedTitle);
      expect(result?.providerKind).toBe("local-draft");
      for (const bodyPart of scenario.expectedBodyParts) {
        expect(result?.body).toContain(bodyPart);
      }
    }
  });

  test("creates numbered action items from the action preset", () => {
    const result = createTextTransformResult({
      previewId: "preview-actions",
      command: "transform_text",
      instruction: "Action items: confirm owner. send notes. schedule review.",
      now: new Date("2026-08-07T00:00:00Z"),
    });

    expect(result?.title).toBe("Action items draft");
    expect(result?.body).toBe(
      [
        "1. Confirm owner.",
        "   Owner: Unassigned",
        "   Next: Confirm or complete this item.",
        "",
        "2. Send notes.",
        "   Owner: Unassigned",
        "   Next: Confirm or complete this item.",
        "",
        "3. Schedule review.",
        "   Owner: Unassigned",
        "   Next: Confirm or complete this item.",
      ].join("\n"),
    );
  });

  test("splits comma-separated action items from the visible example", () => {
    const result = createTextTransformResult({
      previewId: "preview-actions-commas",
      command: "transform_text",
      instruction: "Action items: confirm owner, send notes, schedule review",
      now: new Date("2026-08-07T00:00:00Z"),
    });

    expect(result?.title).toBe("Action items draft");
    expect(result?.body).toBe(
      [
        "1. Confirm owner.",
        "   Owner: Unassigned",
        "   Next: Confirm or complete this item.",
        "",
        "2. Send notes.",
        "   Owner: Unassigned",
        "   Next: Confirm or complete this item.",
        "",
        "3. Schedule review.",
        "   Owner: Unassigned",
        "   Next: Confirm or complete this item.",
      ].join("\n"),
    );
  });

  test("prioritizes explicit action and summary intent in mixed instructions", () => {
    const actionResult = createTextTransformResult({
      previewId: "preview-mixed-action",
      command: "transform_text",
      instruction: "Reply with action items: confirm owner, send notes",
      now: new Date("2026-08-07T00:00:00Z"),
    });
    const summaryResult = createTextTransformResult({
      previewId: "preview-mixed-summary",
      command: "transform_text",
      instruction:
        "Short summary: launch moved to Friday. design notes are open.",
      now: new Date("2026-08-07T00:00:00Z"),
    });

    expect(actionResult?.title).toBe("Action items draft");
    expect(actionResult?.body).toContain("Owner: Unassigned");
    expect(summaryResult?.title).toBe("Summary draft");
    expect(summaryResult?.body).toContain("Summary:");
  });

  test("does not treat non-text commands as result commands", () => {
    expect(isTextResultCommand("transform_text")).toBe(true);
    expect(isTextResultCommand("summarize_selected_text")).toBe(true);
    expect(isTextResultCommand("copy_to_clipboard")).toBe(false);
    expect(
      createTextTransformResult({
        previewId: "preview-provider",
        command: "copy_to_clipboard",
        instruction: "Copy result to clipboard",
      }),
    ).toBeNull();
  });

  test("can simulate a partial result without external provider calls", async () => {
    const output = await generateTextResult(
      {
        previewId: "preview-partial",
        command: "transform_text",
        instruction: "Rewrite: rough partial draft",
        now: new Date("2026-08-07T00:00:00Z"),
      },
      simulatedPartialTextResultProvider,
    );

    expect(simulatedPartialTextResultProvider.freeToRunLocally).toBe(true);
    expect(output.status).toBe("partial");
    expect(output.result.providerKind).toBe("simulated-diagnostic");
    expect(output.result.body).toBe("Polished partial final draft.");
  });

  test("can simulate a sanitized provider failure", async () => {
    const input = {
      previewId: "preview-failure",
      command: "transform_text" as const,
      instruction: "Rewrite: __SOURCE_SENTINEL__",
      now: new Date("2026-08-07T00:00:00Z"),
    };

    expect.assertions(2);

    try {
      await generateTextResult(input, simulatedFailureTextResultProvider);
    } catch (error) {
      expect(error).toBeInstanceOf(Error);
      expect((error as Error).message).toBe("Simulated provider failure.");
    }
  });

  test("sanitizes unexpected provider errors before UI display", () => {
    expect(
      sanitizeTextResultProviderError(
        new Error("__PROVIDER_ERROR_SENTINEL__"),
      ),
    ).toBe("Text result provider failed.");

    expect(
      sanitizeTextResultProviderError(new Error("Simulated provider failure.")),
    ).toBe("Simulated provider failure.");
  });
});
