import { beforeEach, describe, expect, test } from "bun:test";
import type { CommandPreview } from "@orune/shared";
import {
  approvePreviewRecord,
  clearPreviewRegistry,
  createPreviewRecord,
  stagePreviewExecution,
} from "./preview-registry";

describe("preview registry", () => {
  beforeEach(() => {
    clearPreviewRegistry();
  });

  test("blocks approval-required previews before approval", () => {
    const preview = createPreviewRecord(
      commandPreview({
        command: "rename_file",
        risk: "file-write",
        requiresApproval: true,
      }),
    );

    const result = stagePreviewExecution(
      preview.previewId,
      preview.instruction,
    );

    expect(result.ok).toBe(false);
    expect(result.reason).toContain("requires approval");
    expect(result.preview?.executionStatus).toBe("approval-required");
  });

  test("stages file-write previews only after approval", () => {
    const preview = createPreviewRecord(
      commandPreview({
        command: "rename_file",
        risk: "file-write",
        requiresApproval: true,
      }),
    );

    const approval = approvePreviewRecord(preview.previewId);
    const result = stagePreviewExecution(
      preview.previewId,
      preview.instruction,
    );

    expect(approval.ok).toBe(true);
    expect(approval.preview?.executionStatus).toBe("approved");
    expect(result.ok).toBe(true);
    expect(result.preview?.executionStatus).toBe("execute-ready");
  });

  test("blocks external-write previews before approval", () => {
    const preview = createPreviewRecord(
      commandPreview({
        command: "send_external_message",
        risk: "external-write",
        requiresApproval: true,
      }),
    );

    const result = stagePreviewExecution(
      preview.previewId,
      preview.instruction,
    );

    expect(result.ok).toBe(false);
    expect(result.reason).toContain("requires approval");
    expect(result.preview?.executionStatus).toBe("approval-required");
  });

  test("blocks preview and execution instruction mismatch", () => {
    const preview = createPreviewRecord(
      commandPreview({
        command: "rename_file",
        risk: "file-write",
        requiresApproval: true,
      }),
    );

    approvePreviewRecord(preview.previewId);
    const result = stagePreviewExecution(
      preview.previewId,
      "Send this file to Slack",
    );

    expect(result.ok).toBe(false);
    expect(result.reason).toContain("does not match");
    expect(result.preview?.executionStatus).toBe("approved");
  });

  test("blocks unknown preview ids", () => {
    const result = stagePreviewExecution("preview-missing", "Rename file");

    expect(result.ok).toBe(false);
    expect(result.reason).toContain("was not found");
  });

  test("blocks approving or executing blocked previews", () => {
    const preview = createPreviewRecord(
      commandPreview({
        allowed: false,
        command: "blocked_system_action",
        risk: "blocked",
        requiresApproval: true,
      }),
    );

    const approval = approvePreviewRecord(preview.previewId);
    const execution = stagePreviewExecution(
      preview.previewId,
      preview.instruction,
    );

    expect(approval.ok).toBe(false);
    expect(execution.ok).toBe(false);
    expect(approval.reason).toContain("Blocked previews");
    expect(execution.reason).toContain("Blocked previews");
  });

  test("blocks expired previews", () => {
    const now = new Date("2026-08-07T00:00:00.000Z");
    const preview = createPreviewRecord(
      commandPreview({
        command: "rename_file",
        risk: "file-write",
        requiresApproval: true,
      }),
      {
        now,
        ttlMs: 1000,
      },
    );
    const expiredAt = new Date("2026-08-07T00:00:02.000Z");

    const approval = approvePreviewRecord(preview.previewId, {
      now: expiredAt,
    });
    const execution = stagePreviewExecution(
      preview.previewId,
      preview.instruction,
      { now: expiredAt },
    );

    expect(approval.ok).toBe(false);
    expect(execution.ok).toBe(false);
    expect(approval.preview?.executionStatus).toBe("expired");
    expect(execution.preview?.executionStatus).toBe("expired");
  });

  test("stages previews that do not require approval", () => {
    const preview = createPreviewRecord(
      commandPreview({
        command: "summarize_selected_text",
        risk: "read-free",
        requiresApproval: false,
      }),
    );

    const result = stagePreviewExecution(
      preview.previewId,
      preview.instruction,
    );

    expect(result.ok).toBe(true);
    expect(result.preview?.executionStatus).toBe("execute-ready");
  });
});

function commandPreview(patch: Partial<CommandPreview>): CommandPreview {
  return {
    instruction: "Rename ~/Downloads/report.pdf",
    command: "summarize_selected_text",
    risk: "read-free",
    allowed: true,
    requiresApproval: false,
    reason: "Test preview.",
    ...patch,
  };
}
