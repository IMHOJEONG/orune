import { describe, expect, test } from "bun:test";
import {
  createTextTransformResult,
  generateTextResult,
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
