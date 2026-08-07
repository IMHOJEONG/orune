import { afterEach, describe, expect, test } from "bun:test";
import { executeCommandPreview, requestCommandPreview } from "./command-preview";

const originalNavigator = globalThis.navigator;

afterEach(() => {
  Object.defineProperty(globalThis, "navigator", {
    value: originalNavigator,
    configurable: true,
  });
});

describe("desktop command preview adapter", () => {
  test("blocks clipboard read without explicit clipboard preview context in browser fallback", async () => {
    const preview = await requestCommandPreview("Summarize clipboard");

    expect(preview.command).toBe("read_clipboard");
    expect(preview.risk).toBe("clipboard-read");
    expect(preview.allowed).toBe(false);
    expect(preview.reason).toContain("missing clipboard.read capability");
  });

  test("allows clipboard read with explicit clipboard preview context in browser fallback", async () => {
    const preview = await requestCommandPreview("Summarize clipboard", {
      clipboardPreview: "Quarterly revenue notes",
      capabilities: ["clipboard.read"],
      captureNotes: ["User-triggered clipboard preview."],
    });

    expect(preview.command).toBe("read_clipboard");
    expect(preview.risk).toBe("clipboard-read");
    expect(preview.allowed).toBe(true);
  });

  test("does not grant file-write from dropped file read context in browser fallback", async () => {
    const preview = await requestCommandPreview("Rename this dropped file", {
      selectedFiles: ["~/Downloads/report.pdf"],
      capabilities: ["file.read"],
      allowedFileScopes: ["~/Downloads/**"],
      captureNotes: ["User-dropped file references only."],
    });

    expect(preview.command).toBe("rename_file");
    expect(preview.risk).toBe("file-write");
    expect(preview.allowed).toBe(false);
    expect(preview.reason).toContain("missing file.write capability");
  });

  test("does not grant clipboard-write from clipboard preview context in browser fallback", async () => {
    const preview = await requestCommandPreview("Copy result to clipboard", {
      clipboardPreview: "Quarterly revenue notes",
      capabilities: ["clipboard.read"],
      captureNotes: ["User-triggered clipboard preview."],
    });

    expect(preview.command).toBe("copy_to_clipboard");
    expect(preview.risk).toBe("clipboard-write");
    expect(preview.allowed).toBe(false);
    expect(preview.reason).toContain("missing clipboard.write capability");
  });

  test("allows clipboard write from explicit result payload context in browser fallback", async () => {
    const preview = await requestCommandPreview("Copy result to clipboard", {
      clipboardPayloadPreview: "Final generated summary",
      capabilities: ["clipboard.write"],
      captureNotes: ["User-confirmed result payload preview."],
    });

    expect(preview.command).toBe("copy_to_clipboard");
    expect(preview.risk).toBe("clipboard-write");
    expect(preview.allowed).toBe(true);
  });

  test("writes explicit result payload to clipboard in browser fallback", async () => {
    let copiedText = "";
    Object.defineProperty(globalThis, "navigator", {
      value: {
        clipboard: {
          writeText: async (value: string) => {
            copiedText = value;
          },
        },
      },
      configurable: true,
    });

    const preview = await requestCommandPreview("Copy result to clipboard", {
      clipboardPayloadPreview: "Final generated summary",
      capabilities: ["clipboard.write"],
      captureNotes: ["User-confirmed result payload preview."],
    });
    const result = await executeCommandPreview(
      preview.previewId,
      "Copy result to clipboard",
    );

    expect(result.ok).toBe(true);
    expect(result.reason).toContain("browser clipboard adapter");
    expect(copiedText).toBe("Final generated summary");
  });

  test("does not report clipboard completion when browser clipboard is unavailable", async () => {
    Object.defineProperty(globalThis, "navigator", {
      value: {},
      configurable: true,
    });

    const preview = await requestCommandPreview("Copy result to clipboard", {
      clipboardPayloadPreview: "Final generated summary",
      capabilities: ["clipboard.write"],
      captureNotes: ["User-confirmed result payload preview."],
    });
    const result = await executeCommandPreview(
      preview.previewId,
      "Copy result to clipboard",
    );

    expect(result.ok).toBe(false);
    expect(result.reason).toContain("Browser clipboard adapter is unavailable");
  });

  test("does not report clipboard completion when browser clipboard write fails", async () => {
    Object.defineProperty(globalThis, "navigator", {
      value: {
        clipboard: {
          writeText: async () => {
            throw new Error("permission denied");
          },
        },
      },
      configurable: true,
    });

    const preview = await requestCommandPreview("Copy result to clipboard", {
      clipboardPayloadPreview: "Final generated summary",
      capabilities: ["clipboard.write"],
      captureNotes: ["User-confirmed result payload preview."],
    });
    const result = await executeCommandPreview(
      preview.previewId,
      "Copy result to clipboard",
    );

    expect(result.ok).toBe(false);
    expect(result.reason).toContain("Browser clipboard write failed");
  });

  test("clears browser clipboard payload when preview execution is rejected", async () => {
    let copiedText = "";
    Object.defineProperty(globalThis, "navigator", {
      value: {
        clipboard: {
          writeText: async (value: string) => {
            copiedText = value;
          },
        },
      },
      configurable: true,
    });

    const preview = await requestCommandPreview("Copy result to clipboard", {
      clipboardPayloadPreview: "Final generated summary",
      capabilities: ["clipboard.write"],
      captureNotes: ["User-confirmed result payload preview."],
    });
    const rejected = await executeCommandPreview(
      preview.previewId,
      "Copy a different result to clipboard",
    );
    const retried = await executeCommandPreview(
      preview.previewId,
      "Copy result to clipboard",
    );

    expect(rejected.ok).toBe(false);
    expect(rejected.reason).toContain("does not match");
    expect(retried.ok).toBe(false);
    expect(retried.reason).toContain("payload was not available");
    expect(copiedText).toBe("");
  });

  test("does not grant write capabilities from selected text context in browser fallback", async () => {
    const clipboardWritePreview = await requestCommandPreview(
      "Copy result to clipboard",
      {
        selectedText: "rough text",
        captureNotes: ["User-triggered selected text preview."],
      },
    );

    expect(clipboardWritePreview.command).toBe("copy_to_clipboard");
    expect(clipboardWritePreview.allowed).toBe(false);
    expect(clipboardWritePreview.reason).toContain(
      "missing clipboard.write capability",
    );

    const fileWritePreview = await requestCommandPreview(
      "Create file from this summary",
      {
        selectedText: "rough text",
        captureNotes: ["User-triggered selected text preview."],
      },
    );

    expect(fileWritePreview.command).toBe("create_file");
    expect(fileWritePreview.allowed).toBe(false);
    expect(fileWritePreview.reason).toContain("missing file.write capability");
  });

  test("blocks screenshot analysis without explicit user-selected screenshot context", async () => {
    const preview = await requestCommandPreview("Analyze screenshot");

    expect(preview.command).toBe("analyze_user_selected_screenshot");
    expect(preview.risk).toBe("file-read");
    expect(preview.allowed).toBe(false);
    expect(preview.reason).toContain("screenshot was not user-selected");
  });

  test("allows screenshot analysis with explicit user-selected screenshot context", async () => {
    const preview = await requestCommandPreview("Analyze screenshot", {
      screenshotSelected: true,
      capabilities: ["screen.capture.user-selected"],
      captureNotes: ["User-selected screenshot reference only."],
    });

    expect(preview.command).toBe("analyze_user_selected_screenshot");
    expect(preview.risk).toBe("file-read");
    expect(preview.allowed).toBe(true);
  });

  test("generates local text results without requiring a native OS adapter", async () => {
    const preview = await requestCommandPreview("Rewrite: rough draft text");
    const result = await executeCommandPreview(
      preview.previewId,
      "Rewrite: rough draft text",
    );

    expect(preview.command).toBe("transform_text");
    expect(result.ok).toBe(true);
    expect(result.reason).toContain("Text result generated");
    expect(result.preview?.executionStatus).toBe("execute-ready");
  });

  test("does not grant write capabilities from screenshot context in browser fallback", async () => {
    const screenshotContext = {
      screenshotSelected: true,
      capabilities: ["screen.capture.user-selected" as const],
      captureNotes: ["User-selected screenshot reference only."],
    };
    const clipboardWritePreview = await requestCommandPreview(
      "Copy result to clipboard",
      screenshotContext,
    );

    expect(clipboardWritePreview.command).toBe("copy_to_clipboard");
    expect(clipboardWritePreview.allowed).toBe(false);
    expect(clipboardWritePreview.reason).toContain(
      "missing clipboard.write capability",
    );

    const fileWritePreview = await requestCommandPreview(
      "Create file from this summary",
      screenshotContext,
    );

    expect(fileWritePreview.command).toBe("create_file");
    expect(fileWritePreview.allowed).toBe(false);
    expect(fileWritePreview.reason).toContain("missing file.write capability");
  });
});
