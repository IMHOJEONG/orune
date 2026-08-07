import { describe, expect, test } from "bun:test";
import {
  createTextTransformResult,
  generateTextResult,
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
    expect(output.result.body).toBe("Rough draft.");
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
});
