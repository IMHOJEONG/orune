import { previewCommand, type PreviewContext } from "@orune/command-preview";
import type { CommandPreview } from "@orune/shared";
import {
  approvePreviewRecord,
  createPreviewRecord,
  getPreviewRecord,
  stagePreviewExecution,
  storePreviewRecord,
  type DesktopCommandPreview,
  type PreviewRegistryResult,
} from "./preview-registry";
import { invokeOrune, isTauriRuntime } from "./tauri";

export type { DesktopCommandPreview } from "./preview-registry";

export async function requestCommandPreview(
  instruction: string,
): Promise<DesktopCommandPreview> {
  if (!isTauriRuntime()) {
    const result = previewCommand({
      instruction,
      context: createBrowserPreviewContext(instruction),
    }).preview;

    return createPreviewRecord(result);
  }

  const response = await invokeOrune<unknown>("preview_command", {
    instruction,
  });

  if (isCommandPreviewRecord(response)) {
    return storePreviewRecord(response);
  }

  if (isCommandPreview(response)) {
    return createPreviewRecord(response);
  }

  return createPreviewRecord({
    instruction,
    command: "unsupported_intent",
    risk: "blocked",
    allowed: false,
    requiresApproval: true,
    reason:
      "Native preview_command returned an invalid CommandPreview response.",
  });
}

export function createBlockedCommandPreview(
  instruction: string,
  reason: string,
): DesktopCommandPreview {
  return createPreviewRecord({
    instruction,
    command: "unsupported_intent",
    risk: "blocked",
    allowed: false,
    requiresApproval: true,
    reason,
  });
}

export async function approveCommandPreview(
  previewId: string,
): Promise<PreviewRegistryResult> {
  if (!isTauriRuntime()) {
    return approvePreviewRecord(previewId);
  }

  try {
    const response = await invokeOrune<unknown>("approve_command_preview", {
      previewId,
    });

    if (isCommandPreviewRecord(response)) {
      const preview = storePreviewRecord(response);

      return {
        ok: true,
        reason: `Approved ${formatPreviewId(previewId)}.`,
        preview,
      };
    }

    return {
      ok: false,
      reason:
        "Native approve_command_preview returned an invalid preview record.",
      preview: getPreviewRecord(previewId),
    };
  } catch (error) {
    return {
      ok: false,
      reason: error instanceof Error ? error.message : String(error),
      preview: getPreviewRecord(previewId),
    };
  }
}

export async function executeCommandPreview(
  previewId: string,
  instruction: string,
): Promise<PreviewRegistryResult> {
  if (!isTauriRuntime()) {
    return stagePreviewExecution(previewId, instruction);
  }

  try {
    await invokeOrune("execute_command", {
      previewId,
      instruction,
    });

    return stagePreviewExecution(previewId, instruction);
  } catch (error) {
    return {
      ok: false,
      reason: error instanceof Error ? error.message : String(error),
      preview: getPreviewRecord(previewId),
    };
  }
}

function createBrowserPreviewContext(instruction: string): PreviewContext {
  const lower = instruction.toLowerCase();
  const mentionsFile =
    lower.includes("file") ||
    lower.includes("pdf") ||
    lower.includes("rename") ||
    lower.includes("upload");

  return {
    selectedText: "Selected text preview",
    clipboardPreview: "Clipboard preview",
    selectedFiles: mentionsFile ? ["~/Downloads/report.pdf"] : undefined,
    activeApplication: "Browser Preview",
    screenshotSelected: lower.includes("screenshot"),
    capabilities: [
      "clipboard.read",
      "clipboard.write",
      "file.read",
      "file.write",
      "screen.capture.user-selected",
      "notification.send",
      "external.write",
    ],
    allowedFileScopes: ["~/Downloads/**"],
  };
}

function isCommandPreviewRecord(
  value: unknown,
): value is DesktopCommandPreview {
  if (!isCommandPreview(value)) {
    return false;
  }

  const candidate = value as Partial<DesktopCommandPreview>;

  return (
    typeof candidate.previewId === "string" &&
    typeof candidate.createdAt === "string" &&
    typeof candidate.expiresAt === "string" &&
    typeof candidate.executionStatus === "string"
  );
}

function isCommandPreview(value: unknown): value is CommandPreview {
  if (!value || typeof value !== "object") {
    return false;
  }

  const candidate = value as Partial<CommandPreview>;

  return (
    typeof candidate.instruction === "string" &&
    typeof candidate.command === "string" &&
    typeof candidate.risk === "string" &&
    typeof candidate.allowed === "boolean" &&
    typeof candidate.requiresApproval === "boolean" &&
    typeof candidate.reason === "string"
  );
}

function formatPreviewId(previewId: string) {
  return previewId.slice(0, 8);
}
