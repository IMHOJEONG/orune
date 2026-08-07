import { previewCommand, type PreviewContext } from "@orune/command-preview";
import type { CommandContextSnapshot, CommandPreview } from "@orune/shared";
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
  contextOverride?: CommandContextSnapshot,
): Promise<DesktopCommandPreview> {
  if (!isTauriRuntime()) {
    const result = previewCommand({
      instruction,
      context: createBrowserPreviewContext(instruction, contextOverride),
    }).preview;

    return createPreviewRecord(result);
  }

  const response = await invokeOrune<unknown>("preview_command", {
    instruction,
    context: mergePreviewContexts(
      await captureNativeContext(),
      contextOverride,
    ),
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

export async function captureNativeContext(): Promise<
  CommandContextSnapshot | undefined
> {
  if (!isTauriRuntime()) {
    return undefined;
  }

  try {
    const response = await invokeOrune<unknown>("capture_context");

    if (isPreviewContext(response)) {
      return response;
    }
  } catch {
    return undefined;
  }

  return undefined;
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

function createBrowserPreviewContext(
  instruction: string,
  contextOverride?: CommandContextSnapshot,
): PreviewContext {
  const lower = instruction.toLowerCase();
  const mentionsFile =
    lower.includes("file") ||
    lower.includes("pdf") ||
    lower.includes("rename") ||
    lower.includes("upload");

  return mergePreviewContexts(
    {
      selectedText: "Selected text preview",
      clipboardPreview: "Clipboard preview",
      selectedFiles: contextOverride?.selectedFiles?.length
        ? undefined
        : mentionsFile
          ? ["~/Downloads/report.pdf"]
          : undefined,
      activeApplication: "Browser Preview",
      screenshotSelected: lower.includes("screenshot"),
      capabilities: createBrowserCapabilities(contextOverride),
      allowedFileScopes: contextOverride?.selectedFiles?.length
        ? undefined
        : ["~/Downloads/**"],
    },
    contextOverride,
  );
}

function createBrowserCapabilities(
  contextOverride?: CommandContextSnapshot,
): PreviewContext["capabilities"] {
  const hasDroppedFileContext = Boolean(contextOverride?.selectedFiles?.length);
  const hasClipboardPreviewContext = Boolean(contextOverride?.clipboardPreview);

  return [
    ...(hasClipboardPreviewContext ? [] : (["clipboard.write"] as const)),
    "file.read",
    ...(hasDroppedFileContext ? [] : (["file.write"] as const)),
    "screen.capture.user-selected",
    "notification.send",
    "external.write",
  ];
}

function mergePreviewContexts(
  base: CommandContextSnapshot | undefined,
  override: CommandContextSnapshot | undefined,
): PreviewContext {
  return {
    ...base,
    ...override,
    selectedFiles: override?.selectedFiles ?? base?.selectedFiles,
    capabilities: mergeUnique(base?.capabilities, override?.capabilities),
    allowedFileScopes: mergeUnique(
      base?.allowedFileScopes,
      override?.allowedFileScopes,
    ),
    captureNotes: mergeUnique(base?.captureNotes, override?.captureNotes),
  };
}

function mergeUnique<T>(base?: T[], override?: T[]) {
  const merged = [...(base ?? []), ...(override ?? [])];
  return merged.length ? [...new Set(merged)] : undefined;
}

function isPreviewContext(value: unknown): value is CommandContextSnapshot {
  if (!value || typeof value !== "object") {
    return false;
  }

  const candidate = value as Partial<CommandContextSnapshot>;

  return (
    isOptionalString(candidate.selectedText) &&
    isOptionalString(candidate.clipboardPreview) &&
    isOptionalString(candidate.activeApplication) &&
    isOptionalBoolean(candidate.screenshotSelected) &&
    isOptionalStringArray(candidate.selectedFiles) &&
    isOptionalStringArray(candidate.capabilities) &&
    isOptionalStringArray(candidate.allowedFileScopes) &&
    isOptionalStringArray(candidate.captureNotes)
  );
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

function isOptionalString(value: unknown) {
  return value === undefined || typeof value === "string";
}

function isOptionalBoolean(value: unknown) {
  return value === undefined || typeof value === "boolean";
}

function isOptionalStringArray(value: unknown) {
  return (
    value === undefined ||
    (Array.isArray(value) && value.every((item) => typeof item === "string"))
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
