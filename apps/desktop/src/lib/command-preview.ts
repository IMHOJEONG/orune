import { previewCommand, type PreviewContext } from "@orune/command-preview";
import type { CommandPreview } from "@orune/shared";
import {
  createPreviewRecord,
  type DesktopCommandPreview,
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
