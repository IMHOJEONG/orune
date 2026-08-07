import { previewCommand, type PreviewContext } from "@orune/command-preview";
import type {
  CommandContextSnapshot,
  CommandExecutionResult,
  CommandPreview,
} from "@orune/shared";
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

const executionIdempotencyKeys = new Map<string, string>();
const browserClipboardPayloads = new Map<string, string>();

export async function requestCommandPreview(
  instruction: string,
  contextOverride?: CommandContextSnapshot,
): Promise<DesktopCommandPreview> {
  if (!isTauriRuntime()) {
    const result = previewCommand({
      instruction,
      context: createBrowserPreviewContext(instruction, contextOverride),
    }).preview;

    const preview = createPreviewRecord(result);
    storeBrowserClipboardPayload(preview, contextOverride);

    return preview;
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
  const preview = getPreviewRecord(previewId);

  if (preview && isLocalTextResultCommand(preview.command)) {
    const staged = stagePreviewExecution(previewId, instruction);

    return staged.ok
      ? {
          ...staged,
          reason: `Text result generated for ${formatPreviewId(previewId)}.`,
        }
      : staged;
  }

  if (!isTauriRuntime()) {
    const staged = stagePreviewExecution(previewId, instruction);

    if (!staged.ok) {
      if (preview?.command === "copy_to_clipboard") {
        browserClipboardPayloads.delete(previewId);
      }

      return staged;
    }

    if (staged.preview?.command !== "copy_to_clipboard") {
      return staged;
    }

    return executeBrowserClipboardWrite(previewId, staged);
  }

  try {
    const response = await invokeOrune<unknown>("run_command_execution", {
      previewId,
      instruction,
      idempotencyKey: getExecutionIdempotencyKey(previewId),
    });
    const execution = isCommandExecutionResult(response) ? response : undefined;
    const staged = stagePreviewExecution(previewId, instruction);

    if (!execution) {
      return {
        ...staged,
        ok: false,
        reason: "Native run_command_execution returned an invalid result.",
      };
    }

    return {
      ...staged,
      ok: staged.ok && execution.actualStatus === "executed",
      reason: execution.reason,
    };
  } catch (error) {
    return {
      ok: false,
      reason: error instanceof Error ? error.message : String(error),
      preview: getPreviewRecord(previewId),
    };
  }
}

function isLocalTextResultCommand(command: CommandPreview["command"]) {
  return command === "transform_text" || command === "summarize_selected_text";
}

function storeBrowserClipboardPayload(
  preview: DesktopCommandPreview,
  contextOverride?: CommandContextSnapshot,
) {
  if (!preview.allowed || preview.command !== "copy_to_clipboard") {
    return;
  }

  const payload = contextOverride?.clipboardPayloadPreview;

  if (!payload?.trim()) {
    return;
  }

  browserClipboardPayloads.set(preview.previewId, payload);
}

async function executeBrowserClipboardWrite(
  previewId: string,
  staged: PreviewRegistryResult,
): Promise<PreviewRegistryResult> {
  const payload = browserClipboardPayloads.get(previewId);

  if (!payload) {
    browserClipboardPayloads.delete(previewId);

    return {
      ...staged,
      ok: false,
      reason: "Browser clipboard payload was not available.",
    };
  }

  if (!hasBrowserClipboardWrite()) {
    browserClipboardPayloads.delete(previewId);

    return {
      ...staged,
      ok: false,
      reason: "Browser clipboard adapter is unavailable.",
    };
  }

  try {
    await globalThis.navigator.clipboard.writeText(payload);
    browserClipboardPayloads.delete(previewId);

    return {
      ...staged,
      reason: "copy_to_clipboard executed through the browser clipboard adapter.",
    };
  } catch {
    browserClipboardPayloads.delete(previewId);

    return {
      ...staged,
      ok: false,
      reason: "Browser clipboard write failed.",
    };
  }
}

function hasBrowserClipboardWrite() {
  return (
    typeof globalThis.navigator !== "undefined" &&
    typeof globalThis.navigator.clipboard?.writeText === "function"
  );
}

function getExecutionIdempotencyKey(previewId: string) {
  const existing = executionIdempotencyKeys.get(previewId);

  if (existing) {
    return existing;
  }

  const next =
    globalThis.crypto?.randomUUID?.() ?? `execution-${previewId}-${Date.now()}`;
  executionIdempotencyKeys.set(previewId, next);
  return next;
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
      selectedFiles: contextOverride?.selectedFiles?.length
        ? undefined
        : mentionsFile
          ? ["~/Downloads/report.pdf"]
          : undefined,
      activeApplication: "Browser Preview",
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
  if (contextOverride) {
    return undefined;
  }

  return [
    "clipboard.write",
    "file.read",
    "file.write",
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
    clipboardPayloadPreview:
      override?.clipboardPayloadPreview ?? base?.clipboardPayloadPreview,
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
    isOptionalString(candidate.clipboardPayloadPreview) &&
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

function isCommandExecutionResult(
  value: unknown,
): value is CommandExecutionResult {
  if (!value || typeof value !== "object") {
    return false;
  }

  const candidate = value as Partial<CommandExecutionResult>;

  return (
    candidate.mode === "production" &&
    candidate.phase === "runtime-adapter" &&
    typeof candidate.command === "string" &&
    typeof candidate.status === "string" &&
    typeof candidate.wouldExecute === "boolean" &&
    typeof candidate.reason === "string"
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
