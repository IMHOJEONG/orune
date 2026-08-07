import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import type { DesktopCommandPreview } from "../../lib/command-preview";
import { PreviewActions } from "./CommandPalette";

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

  test("renders disabled execute-ready affordance for previews that do not require approval", () => {
    const markup = renderPreviewActions(
      preview({
        command: "summarize_selected_text",
        risk: "read-free",
        requiresApproval: false,
        executionStatus: "previewed",
      }),
    );

    expect(markup).toContain("Execute Ready");
    expect(markup).toContain("disabled=\"\"");
    expect(markup).not.toContain("Approve");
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
