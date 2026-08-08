import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import type { DesktopCommandPreview } from "../../lib/command-preview";
import {
  createClipboardPreviewContext,
  createCommandContext,
  createContextAuditEvent,
  createDroppedFileContext,
  createScreenshotReferenceContext,
  createSelectedTextPreviewContext,
  createResultActionInspectorContext,
  createResultClipboardPayloadContext,
  createResultNotificationContext,
  createTextResultAuditEvent,
  createTextTransformResult,
  PreviewActions,
  readClipboardPreview,
  readExplicitScreenshotReference,
  readExplicitSelectedTextPreview,
  readSelectedTextPreview,
} from "./CommandPalette";

describe("CommandPalette preview actions", () => {
  test("does not render approve or execute actions for blocked previews", () => {
    const markup = renderPreviewActions(
      preview({
        allowed: false,
        command: "blocked_system_action",
        risk: "blocked",
        requiresApproval: true,
        executionStatus: "blocked",
      }),
    );

    expect(markup).toBe("");
    expect(markup).not.toContain("Approve");
    expect(markup).not.toContain("Execute");
  });

  test("does not render approve or execute actions for expired previews", () => {
    const markup = renderPreviewActions(
      preview({
        command: "rename_file",
        risk: "file-write",
        requiresApproval: true,
        approvedAt: "2026-08-07T00:00:01Z",
        executionStatus: "expired",
      }),
      true,
    );

    expect(markup).toBe("");
    expect(markup).not.toContain("Approve");
    expect(markup).not.toContain("Execute");
  });

  test("renders approve before an approval-required preview is approved", () => {
    const markup = renderPreviewActions(
      preview({
        command: "rename_file",
        risk: "file-write",
        requiresApproval: true,
        executionStatus: "approval-required",
      }),
    );

    expect(markup).toContain("Approve");
    expect(markup).not.toContain("Execute Approved");
  });

  test("renders execute after an approval-required preview is approved", () => {
    const markup = renderPreviewActions(
      preview({
        command: "rename_file",
        risk: "file-write",
        requiresApproval: true,
        approvedAt: "2026-08-07T00:00:01Z",
        executionStatus: "approved",
      }),
      true,
    );

    expect(markup).toContain("Execute Approved");
    expect(markup).not.toContain(">Approve<");
  });

  test("renders staged state after execution is staged", () => {
    const markup = renderPreviewActions(
      preview({
        command: "rename_file",
        risk: "file-write",
        requiresApproval: true,
        approvedAt: "2026-08-07T00:00:01Z",
        executionStatus: "execute-ready",
      }),
      false,
    );

    expect(markup).toContain("Execution Staged");
    expect(markup).not.toContain("Execute Approved");
  });

  test("renders run action for previews that do not require approval", () => {
    const markup = renderPreviewActions(
      preview({
        command: "send_notification",
        risk: "read-free",
        requiresApproval: false,
        executionStatus: "previewed",
      }),
    );

    expect(markup).toContain("Run Preview");
    expect(markup).not.toContain('disabled=""');
    expect(markup).not.toContain("Approve");
  });
});

describe("CommandPalette dropped file context", () => {
  test("creates read-only context for a dropped file reference", () => {
    const context = createDroppedFileContext(["~/Downloads/report.pdf"]);

    expect(context?.selectedFiles).toEqual(["~/Downloads/report.pdf"]);
    expect(context?.capabilities).toEqual(["file.read"]);
    expect(context?.allowedFileScopes).toEqual(["~/Downloads/**"]);
    expect(context?.captureNotes?.[0]).toContain("file contents were not read");
  });

  test("does not create context when no file is attached", () => {
    expect(createDroppedFileContext([])).toBeUndefined();
  });
});

describe("CommandPalette clipboard context", () => {
  test("creates read-only context for user-triggered clipboard preview", () => {
    const context = createClipboardPreviewContext("Quarterly revenue notes");

    expect(context?.clipboardPreview).toBe("Quarterly revenue notes");
    expect(context?.capabilities).toEqual(["clipboard.read"]);
    expect(context?.captureNotes?.[0]).toContain(
      "full clipboard content was not stored",
    );
  });

  test("truncates clipboard preview context", () => {
    const context = createClipboardPreviewContext("x".repeat(200));

    expect(context?.clipboardPreview).toHaveLength(163);
    expect(context?.clipboardPreview?.endsWith("...")).toBe(true);
  });

  test("does not create clipboard context from empty content", () => {
    expect(createClipboardPreviewContext("   ")).toBeUndefined();
  });

  test("merges dropped file and clipboard contexts without write capabilities", () => {
    const context = createCommandContext(
      ["~/Downloads/report.pdf"],
      "Quarterly revenue notes",
    );

    expect(context?.selectedFiles).toEqual(["~/Downloads/report.pdf"]);
    expect(context?.clipboardPreview).toBe("Quarterly revenue notes");
    expect(context?.capabilities).toEqual(["file.read", "clipboard.read"]);
  });

  test("reads clipboard preview only when explicitly invoked", async () => {
    let calls = 0;
    const restoreNavigator = mockNavigator({
      clipboard: {
        readText: async () => {
          calls += 1;
          return " Quarterly\nrevenue\t notes ";
        },
      },
    });

    try {
      expect(calls).toBe(0);
      await expect(readClipboardPreview()).resolves.toBe(
        "Quarterly revenue notes",
      );
      expect(calls).toBe(1);
    } finally {
      restoreNavigator();
    }
  });

  test("uses native clipboard capture in the Tauri runtime", async () => {
    await expect(
      readClipboardPreview(
        async () => ({
          clipboardPreview: "Native clipboard text",
          capabilities: ["clipboard.read"],
        }),
        () => true,
      ),
    ).resolves.toBe("Native clipboard text");
  });

  test("returns empty clipboard preview when read access fails", async () => {
    const restoreNavigator = mockNavigator({
      clipboard: {
        readText: async () => {
          throw new Error("permission denied");
        },
      },
    });

    try {
      await expect(readClipboardPreview()).resolves.toBe("");
    } finally {
      restoreNavigator();
    }
  });
});

describe("CommandPalette selected text context", () => {
  test("creates explicit selected text context without write capabilities", () => {
    const context = createSelectedTextPreviewContext(" rough text ");

    expect(context?.selectedText).toBe("rough text");
    expect(context?.capabilities).toBeUndefined();
    expect(context?.captureNotes?.[0]).toContain(
      "was not automatically captured",
    );
  });

  test("does not create selected text context from empty content", () => {
    expect(createSelectedTextPreviewContext("   ")).toBeUndefined();
  });

  test("merges selected text with other contexts without adding write capabilities", () => {
    const context = createCommandContext(
      ["~/Downloads/report.pdf"],
      "Quarterly revenue notes",
      "rough text",
    );

    expect(context?.selectedText).toBe("rough text");
    expect(context?.selectedFiles).toEqual(["~/Downloads/report.pdf"]);
    expect(context?.clipboardPreview).toBe("Quarterly revenue notes");
    expect(context?.capabilities).toEqual(["file.read", "clipboard.read"]);
  });

  test("reads textarea selection only when explicitly invoked", () => {
    const source = {
      value: "Rewrite this rough paragraph",
      selectionStart: 13,
      selectionEnd: 18,
    };

    expect(readSelectedTextPreview(source)).toBe("rough");
  });

  test("falls back to textarea selection outside the native runtime", async () => {
    const source = {
      value: "Rewrite this rough paragraph",
      selectionStart: 13,
      selectionEnd: 18,
    };

    await expect(readExplicitSelectedTextPreview(source)).resolves.toBe(
      "rough",
    );
  });

  test("uses native selected text capture in the Tauri runtime", async () => {
    const source = {
      value: "Do not use this fallback text",
      selectionStart: 0,
      selectionEnd: 6,
    };

    await expect(
      readExplicitSelectedTextPreview(
        source,
        async () => ({
          selectedText: "Native selected text",
          capabilities: ["notification.send"],
        }),
        () => true,
      ),
    ).resolves.toBe("Native selected text");
  });

  test("returns empty selected text preview when nothing is selected", () => {
    const source = {
      value: "Rewrite this rough paragraph",
      selectionStart: 13,
      selectionEnd: 13,
    };

    expect(readSelectedTextPreview(source)).toBe("");
  });
});

describe("CommandPalette screenshot context", () => {
  test("creates user-selected screenshot context with only screen capture capability", () => {
    const context = createScreenshotReferenceContext(true);

    expect(context?.screenshotSelected).toBe(true);
    expect(context?.capabilities).toEqual(["screen.capture.user-selected"]);
    expect(context?.captureNotes?.[0]).toContain("pixels were not stored");
  });

  test("creates sanitized screenshot metadata without pixel storage", () => {
    const context = createScreenshotReferenceContext(true, {
      captured: true,
      hash: "ref:screenshot-test",
      byteLength: 2048,
    });

    expect(context?.screenshotSelected).toBe(true);
    expect(context?.screenshotCapture).toEqual({
      captured: true,
      hash: "ref:screenshot-test",
      byteLength: 2048,
    });
    expect(context?.capabilities).toEqual(["screen.capture.user-selected"]);
    expect(context?.captureNotes?.[0]).toContain("pixels were discarded");
    expect(JSON.stringify(context)).not.toContain(".png");
  });

  test("does not create screenshot context when the user did not select one", () => {
    expect(createScreenshotReferenceContext(false)).toBeUndefined();
  });

  test("falls back to a screenshot reference outside the native runtime", async () => {
    await expect(readExplicitScreenshotReference()).resolves.toMatchObject({
      screenshotSelected: true,
      capabilities: ["screen.capture.user-selected"],
    });
  });

  test("uses native screenshot capture metadata in the Tauri runtime", async () => {
    await expect(
      readExplicitScreenshotReference(
        async () => ({
          screenshotSelected: true,
          screenshotCapture: {
            captured: true,
            hash: "ref:native-screenshot",
            byteLength: 4096,
          },
          capabilities: ["screen.capture.user-selected"],
        }),
        () => true,
      ),
    ).resolves.toMatchObject({
      screenshotSelected: true,
      screenshotCapture: {
        captured: true,
        hash: "ref:native-screenshot",
        byteLength: 4096,
      },
      capabilities: ["screen.capture.user-selected"],
    });
  });

  test("returns no screenshot context when native capture is cancelled", async () => {
    await expect(
      readExplicitScreenshotReference(
        async () => ({
          screenshotSelected: false,
          captureNotes: ["Screenshot context unavailable: screenshot-empty."],
        }),
        () => true,
      ),
    ).resolves.toBeUndefined();
  });

  test("merges screenshot context without adding write capabilities", () => {
    const context = createCommandContext(
      ["~/Downloads/report.pdf"],
      "Quarterly revenue notes",
      "rough text",
      true,
      {
        captured: true,
        hash: "ref:screenshot-test",
        byteLength: 2048,
      },
    );

    expect(context?.screenshotSelected).toBe(true);
    expect(context?.screenshotCapture?.hash).toBe("ref:screenshot-test");
    expect(context?.capabilities).toEqual([
      "file.read",
      "clipboard.read",
      "screen.capture.user-selected",
    ]);
  });
});

describe("CommandPalette audit events", () => {
  test("does not create context from shortcut-only palette entry", () => {
    expect(createCommandContext([], null, null, false)).toBeUndefined();
  });

  test("creates context attach audit metadata without source content", () => {
    const event = createContextAuditEvent("clipboard preview");

    expect(event).toEqual({
      name: "context.attach",
      status: "attached",
      detail: "clipboard preview",
    });
  });

  test("creates context failure audit metadata", () => {
    const event = createContextAuditEvent("selection preview", "failed");

    expect(event).toEqual({
      name: "context.attach",
      status: "failed",
      detail: "selection preview",
    });
  });
});

describe("CommandPalette text transform results", () => {
  test("creates a result surface from explicit selected text", () => {
    const result = createTextTransformResult(
      resultInput({
        command: "transform_text",
        instruction: "Rewrite selected text clearly",
        context: createSelectedTextPreviewContext(" rough draft text "),
      }),
    );

    expect(result).toMatchObject({
      title: "Transform draft",
      body: "Polished final draft copy.",
      sourceKind: "selection",
      createdAt: "2026-08-07T00:00:00.000Z",
    });
  });

  test("summarizes from clipboard preview without requiring raw clipboard storage", () => {
    const result = createTextTransformResult(
      resultInput({
        command: "summarize_selected_text",
        instruction: "Summarize clipboard",
        context: createClipboardPreviewContext(
          "first point. second point. third point.",
        ),
      }),
    );

    expect(result?.body).toBe(
      "Summary:\n- Main idea: First point.\n- Key detail: Second point.\n- Source length: 3 sentences.",
    );
    expect(result?.sourceKind).toBe("clipboard");
  });

  test("does not create result surfaces for non-transform commands", () => {
    const result = createTextTransformResult(
      resultInput({
        command: "send_notification",
        instruction: "Notify me when ready",
      }),
    );

    expect(result).toBeNull();
  });

  test("records result audit metadata without the generated text", () => {
    const result = createTextTransformResult(
      resultInput({
        command: "transform_text",
        instruction: "Rewrite: sensitive private sentence",
      }),
    );

    expect(result).not.toBeNull();

    const event = createTextResultAuditEvent(result!);

    expect(event).toMatchObject({
      name: "command.result",
      status: "generated",
      command: "transform_text",
      previewId: "preview-test",
    });
    expect(event.detail).toContain("text result generated from instruction");
    expect(event.detail).not.toContain(result!.body);
    expect(event.detail).not.toContain("sensitive private sentence");
  });

  test("creates clipboard payload context without reusing source context fields", () => {
    const context = createResultClipboardPayloadContext("final result body");

    expect(context.clipboardPayloadPreview).toBe("final result body");
    expect(context.capabilities).toEqual(["clipboard.write"]);
    expect(context.selectedText).toBeUndefined();
    expect(context.clipboardPreview).toBeUndefined();
    expect(JSON.stringify(context.captureNotes)).toContain(
      "generated result is not source context",
    );
  });

  test("creates result notification context without generated text", () => {
    const context = createResultNotificationContext();

    expect(context.capabilities).toEqual(["notification.send"]);
    expect(JSON.stringify(context)).not.toContain("final result body");
    expect(JSON.stringify(context)).not.toContain("clipboardPayloadPreview");
  });

  test("creates result action inspector context without payload preview", () => {
    const context = createResultActionInspectorContext();

    expect(context.capabilities).toEqual(["clipboard.write"]);
    expect(context.clipboardPayloadPreview).toBeUndefined();
    expect(context.selectedText).toBeUndefined();
    expect(context.clipboardPreview).toBeUndefined();
  });
});

function renderPreviewActions(
  commandPreview: DesktopCommandPreview,
  isApproved = false,
) {
  return renderToStaticMarkup(
    <PreviewActions
      preview={commandPreview}
      isApproved={isApproved}
      onApprove={() => undefined}
      onStageApprovedExecution={() => undefined}
    />,
  );
}

function preview(patch: Partial<DesktopCommandPreview>): DesktopCommandPreview {
  return {
    instruction: "Rename ~/Downloads/report.pdf",
    command: "summarize_selected_text",
    risk: "read-free",
    allowed: true,
    requiresApproval: false,
    reason: "Test preview.",
    previewId: "preview-test",
    createdAt: "2026-08-07T00:00:00Z",
    expiresAt: "2026-08-07T00:05:00Z",
    executionStatus: "previewed",
    ...patch,
  };
}

function resultInput(
  patch: Partial<Parameters<typeof createTextTransformResult>[0]>,
): Parameters<typeof createTextTransformResult>[0] {
  return {
    previewId: "preview-test",
    command: "transform_text",
    instruction: "Rewrite: rough draft text",
    now: new Date("2026-08-07T00:00:00Z"),
    ...patch,
  };
}

function mockNavigator(value: Partial<Navigator>) {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, "navigator");

  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    value,
  });

  return () => {
    if (descriptor) {
      Object.defineProperty(globalThis, "navigator", descriptor);
      return;
    }

    delete (globalThis as Partial<typeof globalThis>).navigator;
  };
}
