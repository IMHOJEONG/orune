import { describe, expect, test } from "bun:test";
import {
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
      providerLabel: "Local model",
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
      instruction: "Rewrite: sensitive private sentence",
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
          instruction: "Rewrite: sensitive private sentence",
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
        instruction: "Rewrite: sensitive private sentence",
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
        instruction: "Rewrite: sensitive private sentence",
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
    expect(result?.body).toContain("Could you please help with this?");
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
    expect(result?.body).toContain("The delivery is delayed.");
    expect(result?.body).toContain("share the next update");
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
      "1. Confirm owner.\n2. Send notes.\n3. Schedule review.",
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
      "1. Confirm owner.\n2. Send notes.\n3. Schedule review.",
    );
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
      instruction: "Rewrite: private source text",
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
        new Error("raw private source text from provider"),
      ),
    ).toBe("Text result provider failed.");

    expect(
      sanitizeTextResultProviderError(new Error("Simulated provider failure.")),
    ).toBe("Simulated provider failure.");
  });
});
