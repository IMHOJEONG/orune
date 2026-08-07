import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import type { DesktopCommandPreview } from "../../lib/command-preview";
import {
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
