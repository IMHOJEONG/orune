import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import type { DesktopCommandPreview } from "../../lib/command-preview";
import {
  getBlockedReasonDetail,
  getCapabilityRows,
  getRequiredCapabilities,
  PermissionPanel,
} from "./PermissionPanel";

describe("PermissionPanel", () => {
  test("renders an idle read-only capability state before preview", () => {
    const markup = renderToStaticMarkup(<PermissionPanel />);

    expect(markup).toContain("Capabilities");
    expect(markup).toContain("View only");
    expect(markup).toContain("No active preview.");
    expect(markup).toContain("Read clipboard");
  });

  test("marks the required capability as approval-gated for write previews", () => {
    const rows = getCapabilityRows(
      preview({
        command: "rename_file",
        risk: "file-write",
        requiresApproval: true,
        executionStatus: "approval-required",
      }),
      {
        capabilities: ["file.write"],
        allowedFileScopes: ["~/Downloads/**"],
      },
    );

    expect(getRequiredCapabilities(rowsPreview("rename_file"))).toEqual([
      "file.write",
    ]);
    expect(rows.find((row) => row.name === "file.write")).toMatchObject({
      state: "approval",
      detail: "Approval",
    });
    expect(rows.find((row) => row.name === "clipboard.read")).toMatchObject({
      state: "idle",
      detail: "Not needed",
    });
  });

  test("marks missing capabilities without granting them", () => {
    const rows = getCapabilityRows(
      preview({
        command: "read_clipboard",
        risk: "clipboard-read",
        allowed: false,
        requiresApproval: true,
        reason:
          "read_clipboard is blocked by policy: missing clipboard.read capability.",
        executionStatus: "blocked",
      }),
    );

    expect(rows.find((row) => row.name === "clipboard.read")).toMatchObject({
      state: "missing",
      detail: "Missing",
    });
    expect(JSON.stringify(rows)).not.toContain("clipboardPreview");
  });

  test("summarizes missing capability blocks without granting capability", () => {
    const detail = getBlockedReasonDetail(
      preview({
        command: "read_clipboard",
        risk: "clipboard-read",
        allowed: false,
        requiresApproval: true,
        reason:
          "read_clipboard is blocked by policy: missing clipboard.read capability.",
        executionStatus: "blocked",
      }),
    );
    const markup = renderToStaticMarkup(
      <PermissionPanel
        preview={preview({
          command: "read_clipboard",
          risk: "clipboard-read",
          allowed: false,
          requiresApproval: true,
          reason:
            "read_clipboard is blocked by policy: missing clipboard.read capability.",
          executionStatus: "blocked",
        })}
      />,
    );

    expect(detail).toEqual({
      kind: "missing-capability",
      label: "Missing capability",
      detail:
        "Read clipboard must be explicitly attached before this preview can continue.",
    });
    expect(markup).toContain("Missing capability");
    expect(markup).toContain("Read clipboard must be explicitly attached");
    expect(markup).not.toContain("Clipboard:");
  });

  test("summarizes file scope blocks without repeating raw target paths", () => {
    const markup = renderToStaticMarkup(
      <PermissionPanel
        preview={preview({
          command: "read_dragged_file",
          risk: "file-read",
          allowed: false,
          requiresApproval: true,
          reason:
            "read_dragged_file is blocked by policy: target ~/Desktop/private-notes.pdf is outside allowed file scopes.",
          executionStatus: "blocked",
        })}
        context={{
          capabilities: ["file.read"],
          allowedFileScopes: ["~/Downloads/**"],
        }}
      />,
    );

    expect(markup).toContain("File scope blocked");
    expect(markup).toContain("explicitly attached file reference");
    expect(markup).toContain("inside the allowed scope");
    expect(markup).not.toContain("~/Desktop/private-notes.pdf");
    expect(markup).not.toContain("private-notes.pdf");
  });

  test("summarizes screenshot user-selection blocks", () => {
    const detail = getBlockedReasonDetail(
      preview({
        command: "analyze_user_selected_screenshot",
        risk: "file-read",
        allowed: false,
        requiresApproval: true,
        reason:
          "analyze_user_selected_screenshot is blocked by policy: screenshot was not user-selected.",
        executionStatus: "blocked",
      }),
    );

    expect(detail).toEqual({
      kind: "user-selection",
      label: "User selection required",
      detail:
        "Screenshot analysis requires an explicit user-selected screenshot reference.",
    });
  });

  test("shows attached context capability before preview without marking it required", () => {
    const rows = getCapabilityRows(null, {
      capabilities: ["clipboard.read"],
      clipboardPreview: "private clipboard text",
    });

    expect(rows.find((row) => row.name === "clipboard.read")).toMatchObject({
      state: "attached",
      detail: "Attached",
    });
    expect(rows.find((row) => row.name === "clipboard.write")).toMatchObject({
      state: "idle",
      detail: "Not needed",
    });
    expect(JSON.stringify(rows)).not.toContain("private clipboard text");
  });

  test("renders the active preview command and state", () => {
    const markup = renderToStaticMarkup(
      <PermissionPanel
        preview={preview({
          command: "send_external_message",
          risk: "external-write",
          requiresApproval: true,
          executionStatus: "approval-required",
        })}
        context={{
          capabilities: ["external.write"],
        }}
      />,
    );

    expect(markup).toContain("Approval required");
    expect(markup).toContain("send_external_message");
    expect(markup).toContain("External write");
    expect(markup).not.toContain("Blocked reason");
  });
});

function rowsPreview(command: DesktopCommandPreview["command"]) {
  return preview({ command });
}

function preview(patch: Partial<DesktopCommandPreview>): DesktopCommandPreview {
  return {
    instruction: "Test instruction",
    command: "transform_text",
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
