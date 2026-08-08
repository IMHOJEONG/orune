import { useEffect, useMemo, useRef, useState } from "react";
import type { CommandContextSnapshot } from "@orune/shared";
import { recordAuditEvent, recordPreviewAuditEvent } from "../../lib/audit-log";
import {
  approveCommandPreview,
  createBlockedCommandPreview,
  executeCommandPreview,
  requestCommandPreview,
  type DesktopCommandPreview,
} from "../../lib/command-preview";
import { invokeOrune, isTauriRuntime } from "../../lib/tauri";
import {
  generateTextResult,
  getTextResultProviderBoundary,
  isTextResultCommand,
  localDraftTextResultProvider,
  sanitizeTextResultProviderError,
  type TextResultGenerationStatus,
  type TextResultProvider,
  type TextResultProviderKind,
  type TextResultProviderInput,
  type TextTransformResult,
} from "../../lib/text-result-provider";

export { createTextTransformResult } from "../../lib/text-result-provider";

const exampleCommands = [
  "Make polite: send the report now",
  "Shorten for Slack: the launch review moved to Friday",
  "Customer reply: the delivery is delayed",
  "Action items: confirm owner, send notes, schedule review",
];

const commandPresets = [
  {
    label: "Polite",
    instruction: "Make polite: send the report now",
  },
  {
    label: "Slack",
    instruction: "Shorten for Slack: the launch review moved to Friday",
  },
  {
    label: "Customer",
    instruction: "Customer reply: the delivery is delayed",
  },
  {
    label: "Actions",
    instruction: "Action items: confirm owner. send notes. schedule review.",
  },
];

type CommandPaletteProps = {
  shortcutSignal: number;
  onPreviewStateChange?: (state: CommandPalettePreviewState) => void;
  textResultProvider?: TextResultProvider;
  localDraftComparisonProvider?: TextResultProvider;
};

export type CommandPalettePreviewState = {
  preview: DesktopCommandPreview | null;
  context: CommandContextSnapshot | undefined;
};

type TextResultRunRequest = Pick<
  TextResultProviderInput,
  "previewId" | "command" | "instruction" | "context"
> & {
  risk: DesktopCommandPreview["risk"];
};

export function CommandPalette({
  shortcutSignal,
  onPreviewStateChange,
  textResultProvider,
  localDraftComparisonProvider = localDraftTextResultProvider,
}: CommandPaletteProps) {
  const [instruction, setInstruction] = useState("");
  const [status, setStatus] = useState("Waiting for a Moment");
  const [preview, setPreview] = useState<DesktopCommandPreview | null>(null);
  const [droppedFiles, setDroppedFiles] = useState<string[]>([]);
  const [clipboardPreview, setClipboardPreview] = useState<string | null>(null);
  const [selectedTextPreview, setSelectedTextPreview] = useState<string | null>(
    null,
  );
  const [screenshotSelected, setScreenshotSelected] = useState(false);
  const [screenshotCapture, setScreenshotCapture] = useState<
    CommandContextSnapshot["screenshotCapture"] | null
  >(null);
  const [textResult, setTextResult] = useState<TextTransformResult | null>(null);
  const [localDraftComparison, setLocalDraftComparison] =
    useState<TextTransformResult | null>(null);
  const [textResultStatus, setTextResultStatus] =
    useState<TextResultGenerationStatus>("idle");
  const [textResultError, setTextResultError] = useState<string | null>(null);
  const [resultActionContext, setResultActionContext] = useState<
    CommandContextSnapshot | undefined
  >(undefined);
  const [lastTextResultRequest, setLastTextResultRequest] =
    useState<TextResultRunRequest | null>(null);
  const [clipboardWriteGranted, setClipboardWriteGranted] = useState(false);
  const [providerConsentGranted, setProviderConsentGranted] = useState(false);
  const [isDragActive, setIsDragActive] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const instructionRef = useRef<HTMLTextAreaElement>(null);
  const activeTextResultProvider =
    textResultProvider ?? localDraftTextResultProvider;

  const canRun = instruction.trim().length > 0 && !isLoading;
  const isApproved = Boolean(preview && isApprovedPreview(preview));
  const commandContext = useMemo(
    () =>
      createCommandContext(
        droppedFiles,
      clipboardPreview,
      selectedTextPreview,
      screenshotSelected,
      screenshotCapture,
    ),
    [
      droppedFiles,
      clipboardPreview,
      selectedTextPreview,
      screenshotSelected,
      screenshotCapture,
    ],
  );
  const inspectorContext = useMemo(
    () => mergeCommandContexts(commandContext, resultActionContext),
    [commandContext, resultActionContext],
  );
  const placeholder = useMemo(
    () => exampleCommands[Math.floor(Math.random() * exampleCommands.length)],
    [],
  );

  useEffect(() => {
    if (shortcutSignal === 0) {
      return;
    }

    instructionRef.current?.focus();
    setStatus("Opened from global shortcut");
  }, [shortcutSignal]);

  useEffect(() => {
    onPreviewStateChange?.({ preview, context: inspectorContext });
  }, [inspectorContext, onPreviewStateChange, preview]);

  async function previewCommand() {
    if (!canRun) return;

    setIsLoading(true);
    setPreview(null);
    setTextResult(null);
    setLocalDraftComparison(null);
    setTextResultStatus("idle");
    setTextResultError(null);
    setResultActionContext(undefined);
    setLastTextResultRequest(null);
    setClipboardWriteGranted(false);
    setProviderConsentGranted(false);
    setStatus("Creating command preview");

    try {
      const nextPreview = await requestCommandPreview(
        instruction,
        commandContext,
      );
      setPreview(nextPreview);
      setStatus(getPreviewStatus(nextPreview));
      recordPreviewAuditEvent(nextPreview);
    } catch (error) {
      setStatus("Preview failed");
      setPreview(
        createBlockedCommandPreview(
          instruction,
          error instanceof Error ? error.message : "Unknown preview error.",
        ),
      );
      recordAuditEvent({
        name: "command.preview",
        status: "failed",
        detail: "preview failed",
      });
    } finally {
      setIsLoading(false);
    }
  }

  function applyCommandPreset(nextInstruction: string) {
    setInstruction(nextInstruction);
    setPreview(null);
    setTextResult(null);
    setLocalDraftComparison(null);
    setTextResultStatus("idle");
    setTextResultError(null);
    setResultActionContext(undefined);
    setLastTextResultRequest(null);
    setClipboardWriteGranted(false);
    setProviderConsentGranted(false);
    setStatus("Waiting for a Moment");
  }

  async function approvePreview() {
    if (!preview || !preview.allowed || !preview.requiresApproval) {
      return;
    }

    const result = await approveCommandPreview(preview.previewId);

    if (result.preview) {
      setPreview(result.preview);
    }

    setStatus(result.reason);
    recordAuditEvent({
      name: "command.approve",
      status: result.ok ? "approved" : "failed",
      command: result.preview?.command,
      risk: result.preview?.risk,
      previewId: preview.previewId,
      detail: result.ok ? "approved" : "approval rejected",
    });
  }

  async function stageApprovedExecution() {
    if (!preview || !canExecutePreview(preview)) {
      return;
    }

    if (
      isTextResultCommand(preview.command) &&
      getTextResultProviderBoundary(activeTextResultProvider.kind)
        .requiresNetworkConsent &&
      !providerConsentGranted
    ) {
      setTextResult(null);
      setLocalDraftComparison(null);
      setTextResultStatus("consent-required");
      setTextResultError(null);
      setResultActionContext(undefined);
      setClipboardWriteGranted(false);
      setStatus("Provider consent required");
      recordAuditEvent({
        name: "command.result",
        status: "blocked",
        command: preview.command,
        risk: preview.risk,
        previewId: preview.previewId,
        detail: "external provider consent required before source transfer",
      });
      return;
    }

    const result = await executeCommandPreview(preview.previewId, instruction);

    if (result.preview) {
      setPreview(result.preview);
    }

    setStatus(result.reason);
    if (result.ok && result.preview) {
      const textResultRequest = {
        previewId: result.preview.previewId,
        command: result.preview.command,
        risk: result.preview.risk,
        instruction,
        context: commandContext,
      };
      setLastTextResultRequest(textResultRequest);
      await runTextResultProvider(textResultRequest, activeTextResultProvider);
    }
    recordAuditEvent({
      name: "command.execute",
      status: result.ok ? "staged" : "failed",
      command: result.preview?.command,
      risk: result.preview?.risk,
      previewId: preview.previewId,
      detail: result.ok ? "execution staged" : "execution rejected",
    });
  }

  async function runTextResultProvider(
    request: TextResultRunRequest,
    provider: TextResultProvider,
    detail = "text result generation",
  ) {
    try {
      setTextResultStatus("generating");
      setTextResultError(null);
      setLocalDraftComparison(null);
      const providerBoundary = getTextResultProviderBoundary(provider.kind);
      const output = await generateTextResult(
        {
          previewId: request.previewId,
          command: request.command,
          instruction: request.instruction,
          context: request.context,
          networkConsent: providerBoundary.requiresNetworkConsent
            ? {
                granted: true,
                providerKind: provider.kind,
                previewId: request.previewId,
              }
            : undefined,
        },
        provider,
      );

      setTextResult(output.result);
      setTextResultStatus(output.status);
      if (shouldCreateLocalDraftComparison(provider.kind)) {
        await createLocalDraftComparison(request);
      }
      recordAuditEvent(createTextResultAuditEvent(output.result));
    } catch (error) {
      setTextResult(null);
      setLocalDraftComparison(null);
      setTextResultStatus("failed");
      setTextResultError(sanitizeTextResultProviderError(error));
      recordAuditEvent({
        name: "command.result",
        status: "failed",
        command: request.command,
        risk: request.risk,
        previewId: request.previewId,
        detail: `${detail} failed`,
      });
    }
  }

  async function createLocalDraftComparison(request: TextResultRunRequest) {
    try {
      const comparison = await generateTextResult(
        {
          previewId: request.previewId,
          command: request.command,
          instruction: request.instruction,
          context: request.context,
        },
        localDraftComparisonProvider,
      );
      setLocalDraftComparison(comparison.result);
    } catch {
      setLocalDraftComparison(null);
      recordAuditEvent({
        name: "command.result",
        status: "failed",
        command: request.command,
        risk: request.risk,
        previewId: request.previewId,
        detail: "comparison baseline failed",
      });
    }
  }

  function grantProviderConsent() {
    setProviderConsentGranted(true);
    setTextResultStatus("idle");
    setTextResultError(null);
    setStatus("Provider consent granted for this run");
    recordAuditEvent({
      name: "command.result",
      status: "approved",
      command: preview?.command,
      risk: preview?.risk,
      previewId: preview?.previewId,
      detail: "external provider consent granted for this run",
    });
  }

  async function retryTextResultProvider() {
    if (!lastTextResultRequest) {
      return;
    }

    setStatus("Retrying result provider");
    await runTextResultProvider(
      lastTextResultRequest,
      activeTextResultProvider,
      "text result retry",
    );
  }

  async function useLocalDraftFallback() {
    if (!lastTextResultRequest) {
      return;
    }

    setStatus("Using local draft fallback");
    await runTextResultProvider(
      lastTextResultRequest,
      localDraftTextResultProvider,
      "local draft fallback",
    );
  }

  function useLocalDraftComparison() {
    if (!localDraftComparison) {
      return;
    }

    setTextResult(localDraftComparison);
    setTextResultStatus("ready");
    setLocalDraftComparison(null);
    setClipboardWriteGranted(false);
    setStatus("Using local draft baseline");
    recordAuditEvent({
      name: "command.result",
      status: "staged",
      command: localDraftComparison.command,
      previewId: localDraftComparison.previewId,
      detail: "comparison baseline selected",
    });
  }

  async function copyTextResult() {
    if (!textResult) {
      return;
    }

    if (!clipboardWriteGranted) {
      setClipboardWriteGranted(true);
      setResultActionContext(createResultActionInspectorContext());
      setStatus("Clipboard write granted for this result");
      recordAuditEvent({
        name: "command.approve",
        status: "approved",
        command: "copy_to_clipboard",
        risk: "clipboard-write",
        previewId: textResult.previewId,
        detail: "clipboard.write granted for result copy",
      });
      return;
    }

    setIsLoading(true);
    setStatus("Creating result copy preview");

    const copyContext = createResultClipboardPayloadContext(textResult.body);
    setResultActionContext(createResultActionInspectorContext());

    try {
      const copyPreview = await requestCommandPreview(
        "Copy result to clipboard",
        copyContext,
      );
      setPreview(copyPreview);
      recordPreviewAuditEvent(copyPreview);

      const copyResult = await executeCommandPreview(
        copyPreview.previewId,
        "Copy result to clipboard",
      );

      if (copyResult.preview) {
        setPreview(copyResult.preview);
      }

      setStatus(copyResult.ok ? "Result copy completed" : copyResult.reason);
      recordAuditEvent({
        name: "command.execute",
        status: copyResult.ok ? "staged" : "failed",
        command: copyResult.preview?.command ?? copyPreview.command,
        risk: copyResult.preview?.risk ?? copyPreview.risk,
        previewId: copyPreview.previewId,
        detail: copyResult.ok ? "result copy executed" : "result copy rejected",
      });
    } catch (error) {
      setStatus("Result copy failed");
      recordAuditEvent({
        name: "command.execute",
        status: "failed",
        command: "copy_to_clipboard",
        risk: "clipboard-write",
        previewId: textResult.previewId,
        detail:
          error instanceof Error ? error.message : "result copy failed",
      });
    } finally {
      setIsLoading(false);
    }
  }

  async function notifyTextResult() {
    if (!textResult) {
      return;
    }

    setIsLoading(true);
    setStatus("Creating result notification preview");

    const notifyContext = createResultNotificationContext();
    setResultActionContext(notifyContext);

    try {
      const notifyPreview = await requestCommandPreview(
        "Notify me when the result is ready",
        notifyContext,
      );
      setPreview(notifyPreview);
      recordPreviewAuditEvent(notifyPreview);

      const notifyResult = await executeCommandPreview(
        notifyPreview.previewId,
        "Notify me when the result is ready",
      );

      if (notifyResult.preview) {
        setPreview(notifyResult.preview);
      }

      setStatus(
        notifyResult.ok ? "Result notification sent" : notifyResult.reason,
      );
      recordAuditEvent({
        name: "command.execute",
        status: notifyResult.ok ? "staged" : "failed",
        command: notifyResult.preview?.command ?? notifyPreview.command,
        risk: notifyResult.preview?.risk ?? notifyPreview.risk,
        previewId: notifyPreview.previewId,
        detail: notifyResult.ok
          ? "result notification executed"
          : "result notification rejected",
      });
    } catch (error) {
      setStatus("Result notification failed");
      recordAuditEvent({
        name: "command.execute",
        status: "failed",
        command: "send_notification",
        risk: "read-free",
        previewId: textResult.previewId,
        detail:
          error instanceof Error ? error.message : "result notification failed",
      });
    } finally {
      setIsLoading(false);
    }
  }

  async function attachClipboardPreview() {
    setPreview(null);
    setTextResult(null);
    setLocalDraftComparison(null);
    setTextResultStatus("idle");
    setTextResultError(null);
    setResultActionContext(undefined);
    setClipboardWriteGranted(false);

    const nextPreview = await readClipboardPreview();

    if (!nextPreview) {
      setClipboardPreview(null);
      setStatus("Clipboard context unavailable");
      recordAuditEvent(createContextAuditEvent("clipboard preview", "failed"));
      return;
    }

    setClipboardPreview(nextPreview);
    setStatus("Clipboard context attached");
    recordAuditEvent(createContextAuditEvent("clipboard preview"));
  }

  async function attachSelectedTextPreview() {
    setPreview(null);
    setTextResult(null);
    setLocalDraftComparison(null);
    setTextResultStatus("idle");
    setTextResultError(null);
    setResultActionContext(undefined);
    setClipboardWriteGranted(false);

    const nextPreview = await readExplicitSelectedTextPreview(
      instructionRef.current,
    );

    if (!nextPreview) {
      setSelectedTextPreview(null);
      setStatus("Selection context unavailable");
      recordAuditEvent(createContextAuditEvent("selection preview", "failed"));
      return;
    }

    setSelectedTextPreview(nextPreview);
    setStatus("Selection context attached");
    recordAuditEvent(createContextAuditEvent("selection preview"));
  }

  async function attachScreenshotReference() {
    setPreview(null);
    setTextResult(null);
    setLocalDraftComparison(null);
    setTextResultStatus("idle");
    setTextResultError(null);
    setResultActionContext(undefined);
    setClipboardWriteGranted(false);

    const context = await readExplicitScreenshotReference();

    if (!context) {
      setScreenshotSelected(false);
      setScreenshotCapture(null);
      setStatus("Screenshot context unavailable");
      recordAuditEvent(createContextAuditEvent("screenshot reference", "failed"));
      return;
    }

    setScreenshotSelected(Boolean(context.screenshotSelected));
    setScreenshotCapture(context.screenshotCapture ?? null);
    setStatus("Screenshot reference attached");
    recordAuditEvent(createContextAuditEvent("screenshot reference"));
  }

  return (
    <div
      className={`command-palette ${isDragActive ? "is-drag-active" : ""}`}
      onDragOver={(event) => {
        event.preventDefault();
        setIsDragActive(true);
      }}
      onDragLeave={(event) => {
        if (event.currentTarget.contains(event.relatedTarget as Node | null)) {
          return;
        }

        setIsDragActive(false);
      }}
      onDrop={(event) => {
        event.preventDefault();
        setIsDragActive(false);
        const nextFiles = normalizeDroppedFiles(event.dataTransfer.files);

        if (!nextFiles.length) {
          return;
        }

        setDroppedFiles(nextFiles);
        setPreview(null);
        setStatus(`${nextFiles.length} file context attached`);
        recordAuditEvent(createContextAuditEvent("file reference"));
      }}
    >
      <div className="command-header">
        <span className="scope-dot" aria-hidden="true" />
        <span>Orune</span>
        <span className="command-state">{status}</span>
      </div>

      <textarea
        ref={instructionRef}
        aria-label="Command instruction"
        value={instruction}
        placeholder={placeholder}
        onChange={(event) => {
          setInstruction(event.target.value);
          setPreview(null);
          setTextResult(null);
          setLocalDraftComparison(null);
          setTextResultStatus("idle");
          setTextResultError(null);
          setResultActionContext(undefined);
          setClipboardWriteGranted(false);
          setStatus("Waiting for a Moment");
        }}
      />

      <div className="command-presets" aria-label="Command presets">
        {commandPresets.map((preset) => (
          <button
            key={preset.label}
            type="button"
            onClick={() => applyCommandPreset(preset.instruction)}
          >
            {preset.label}
          </button>
        ))}
      </div>

      {droppedFiles.length ||
      clipboardPreview ||
      selectedTextPreview ||
      screenshotSelected ? (
        <div className="context-strip" aria-label="Attached context">
          <span>Context</span>
          <ul>
            {droppedFiles.map((file) => (
              <li key={file}>{formatFileReference(file)}</li>
            ))}
            {clipboardPreview ? (
              <li title={clipboardPreview}>Clipboard: {clipboardPreview}</li>
            ) : null}
            {selectedTextPreview ? (
              <li title={selectedTextPreview}>
                Selection: {selectedTextPreview}
              </li>
            ) : null}
            {screenshotSelected ? <li>Screenshot: reference</li> : null}
          </ul>
          <button
            type="button"
            className="context-clear"
            onClick={() => {
              setDroppedFiles([]);
              setClipboardPreview(null);
              setSelectedTextPreview(null);
              setScreenshotSelected(false);
              setScreenshotCapture(null);
              setPreview(null);
              setTextResult(null);
              setLocalDraftComparison(null);
              setTextResultStatus("idle");
              setTextResultError(null);
              setResultActionContext(undefined);
              setLastTextResultRequest(null);
              setClipboardWriteGranted(false);
              setProviderConsentGranted(false);
              setStatus("Waiting for a Moment");
              recordAuditEvent({
                name: "context.clear",
                status: "cleared",
                detail: "attached context cleared",
              });
            }}
            aria-label="Clear attached context"
          >
            Clear
          </button>
        </div>
      ) : null}

      {preview ? (
        <PreviewPanel
          preview={preview}
          isApproved={isApproved}
          onApprove={approvePreview}
          onStageApprovedExecution={stageApprovedExecution}
        />
      ) : null}

      {textResultStatus !== "idle" ? (
        <TextResultSurface
          result={textResult}
          status={textResultStatus}
          error={textResultError}
          providerKind={activeTextResultProvider.kind}
          comparisonResult={localDraftComparison}
          clipboardWriteGranted={clipboardWriteGranted}
          isBusy={isLoading}
          onCopy={copyTextResult}
          onNotify={notifyTextResult}
          onProviderConsent={grantProviderConsent}
          canRecoverFromFailure={Boolean(lastTextResultRequest)}
          onRetryProvider={retryTextResultProvider}
          onUseLocalDraft={useLocalDraftFallback}
          onUseComparisonDraft={useLocalDraftComparison}
        />
      ) : null}

      <div className="command-actions">
        <button
          type="button"
          className="utility-action"
          onClick={attachSelectedTextPreview}
        >
          Selection
        </button>
        <button
          type="button"
          className="utility-action"
          onClick={attachClipboardPreview}
        >
          Clipboard
        </button>
        <button
          type="button"
          className="utility-action"
          onClick={attachScreenshotReference}
        >
          Screenshot
        </button>
        <button type="button" onClick={previewCommand} disabled={!canRun}>
          {isLoading ? "Previewing" : "Preview Act"}
        </button>
      </div>
    </div>
  );
}

export function createCommandContext(
  selectedFiles: string[],
  clipboardPreview: string | null,
  selectedTextPreview: string | null = null,
  screenshotSelected = false,
  screenshotCapture: CommandContextSnapshot["screenshotCapture"] | null = null,
): CommandContextSnapshot | undefined {
  return mergeCommandContexts(
    createDroppedFileContext(selectedFiles),
    createClipboardPreviewContext(clipboardPreview),
    createSelectedTextPreviewContext(selectedTextPreview),
    createScreenshotReferenceContext(screenshotSelected, screenshotCapture),
  );
}

export function createDroppedFileContext(
  selectedFiles: string[],
): CommandContextSnapshot | undefined {
  if (!selectedFiles.length) {
    return undefined;
  }

  return {
    selectedFiles,
    capabilities: ["file.read"],
    allowedFileScopes: selectedFiles.map((file) => `${getDirectory(file)}/**`),
    captureNotes: [
      "User-dropped file references only; file contents were not read.",
    ],
  };
}

export function createClipboardPreviewContext(
  clipboardPreview: string | null,
): CommandContextSnapshot | undefined {
  const preview = truncateContextPreview(clipboardPreview?.trim() ?? "");

  if (!preview) {
    return undefined;
  }

  return {
    clipboardPreview: preview,
    capabilities: ["clipboard.read"],
    captureNotes: [
      "User-triggered clipboard preview; full clipboard content was not stored.",
    ],
  };
}

export function createSelectedTextPreviewContext(
  selectedTextPreview: string | null,
): CommandContextSnapshot | undefined {
  const preview = truncateContextPreview(selectedTextPreview?.trim() ?? "");

  if (!preview) {
    return undefined;
  }

  return {
    selectedText: preview,
    captureNotes: [
      "User-triggered selected text preview; source text was not automatically captured.",
    ],
  };
}

export async function readExplicitSelectedTextPreview(
  source?: TextSelectionSource | null,
  nativeCapture: () => Promise<CommandContextSnapshot> = () =>
    invokeOrune<CommandContextSnapshot>("capture_selected_text"),
  runtimeAvailable = isTauriRuntime,
) {
  if (runtimeAvailable()) {
    try {
      const response = await nativeCapture();
      const selectedText = response.selectedText?.trim();

      if (selectedText) {
        return truncateContextPreview(selectedText);
      }
    } catch {
      return readSelectedTextPreview(source);
    }
  }

  return readSelectedTextPreview(source);
}

export function createScreenshotReferenceContext(
  screenshotSelected: boolean,
  screenshotCapture: CommandContextSnapshot["screenshotCapture"] | null = null,
): CommandContextSnapshot | undefined {
  if (!screenshotSelected) {
    return undefined;
  }

  return {
    screenshotSelected: true,
    screenshotCapture: screenshotCapture ?? undefined,
    capabilities: ["screen.capture.user-selected"],
    captureNotes: [
      screenshotCapture?.captured
        ? "User-selected screenshot captured; pixels were discarded after sanitized metadata was recorded."
        : "User-selected screenshot reference only; screenshot pixels were not stored.",
    ],
  };
}

export async function readExplicitScreenshotReference(
  nativeCapture: () => Promise<CommandContextSnapshot> = () =>
    invokeOrune<CommandContextSnapshot>("capture_screenshot_reference"),
  runtimeAvailable = isTauriRuntime,
) {
  if (!runtimeAvailable()) {
    return createScreenshotReferenceContext(true);
  }

  try {
    const response = await nativeCapture();

    if (response.screenshotSelected && response.screenshotCapture?.captured) {
      return createScreenshotReferenceContext(true, response.screenshotCapture);
    }
  } catch {
    return undefined;
  }

  return undefined;
}

export function createContextAuditEvent(
  detail: string,
  status: "attached" | "failed" = "attached",
) {
  return {
    name: "context.attach" as const,
    status,
    detail,
  };
}

export function createTextResultAuditEvent(result: TextTransformResult) {
  return {
    name: "command.result" as const,
    status: "generated" as const,
    command: result.command,
    previewId: result.previewId,
    detail: `text result generated from ${result.sourceKind}; ${result.body.length} chars`,
  };
}

export function createResultClipboardPayloadContext(
  resultBody: string,
): CommandContextSnapshot {
  return {
    clipboardPayloadPreview: resultBody,
    capabilities: ["clipboard.write"],
    captureNotes: [
      "User-confirmed result payload preview for clipboard write; generated result is not source context.",
    ],
  };
}

export function createResultNotificationContext(): CommandContextSnapshot {
  return {
    capabilities: ["notification.send"],
    captureNotes: [
      "User-triggered result lifecycle notification; generated result text was not passed to the OS notification adapter.",
    ],
  };
}

export function createResultActionInspectorContext(): CommandContextSnapshot {
  return {
    capabilities: ["clipboard.write"],
    captureNotes: [
      "Result action capability metadata only; generated result payload is not exposed to the inspector.",
    ],
  };
}

function mergeCommandContexts(
  ...contexts: Array<CommandContextSnapshot | undefined>
): CommandContextSnapshot | undefined {
  const activeContexts = contexts.filter((context) => context !== undefined);

  if (!activeContexts.length) {
    return undefined;
  }

  return activeContexts.reduce<CommandContextSnapshot>(
    (merged, context) => ({
      ...merged,
      ...context,
      selectedFiles: context.selectedFiles ?? merged.selectedFiles,
      clipboardPayloadPreview:
        context.clipboardPayloadPreview ?? merged.clipboardPayloadPreview,
      capabilities: mergeUnique(merged.capabilities, context.capabilities),
      allowedFileScopes: mergeUnique(
        merged.allowedFileScopes,
        context.allowedFileScopes,
      ),
      captureNotes: mergeUnique(merged.captureNotes, context.captureNotes),
    }),
    {},
  );
}

export async function readClipboardPreview(
  nativeCapture: () => Promise<CommandContextSnapshot> = () =>
    invokeOrune<CommandContextSnapshot>("capture_clipboard_preview"),
  runtimeAvailable = isTauriRuntime,
) {
  if (runtimeAvailable()) {
    try {
      const response = await nativeCapture();
      return truncateContextPreview(response.clipboardPreview?.trim() ?? "");
    } catch {
      return "";
    }
  }

  if (
    typeof navigator === "undefined" ||
    !navigator.clipboard ||
    typeof navigator.clipboard.readText !== "function"
  ) {
    return "";
  }

  try {
    const text = await navigator.clipboard.readText();
    return truncateContextPreview(text ?? "");
  } catch {
    return "";
  }
}

type TextSelectionSource = {
  value: string;
  selectionStart: number | null;
  selectionEnd: number | null;
};

export function readSelectedTextPreview(source?: TextSelectionSource | null) {
  const textControlSelection = readTextControlSelection(source);

  if (textControlSelection) {
    return textControlSelection;
  }

  if (
    typeof window === "undefined" ||
    typeof window.getSelection !== "function"
  ) {
    return "";
  }

  return truncateContextPreview(window.getSelection()?.toString() ?? "");
}

function readTextControlSelection(source?: TextSelectionSource | null) {
  if (
    !source ||
    typeof source.selectionStart !== "number" ||
    typeof source.selectionEnd !== "number" ||
    source.selectionStart === source.selectionEnd
  ) {
    return "";
  }

  const start = Math.min(source.selectionStart, source.selectionEnd);
  const end = Math.max(source.selectionStart, source.selectionEnd);

  return truncateContextPreview(source.value.slice(start, end));
}

function truncateContextPreview(value: string) {
  const maxLength = 160;
  const normalized = value.trim().replace(/\s+/g, " ");

  return normalized.length > maxLength
    ? `${normalized.slice(0, maxLength)}...`
    : normalized;
}

function normalizeDroppedFiles(files: FileList) {
  return Array.from(files)
    .map(normalizeDroppedFile)
    .filter((file) => file.length > 0)
    .slice(0, 1);
}

function mergeUnique<T>(base?: T[], override?: T[]) {
  const merged = [...(base ?? []), ...(override ?? [])];
  return merged.length ? [...new Set(merged)] : undefined;
}

function normalizeDroppedFile(file: File) {
  const candidate = file as File & {
    path?: string;
    webkitRelativePath?: string;
  };
  const path = candidate.path || candidate.webkitRelativePath;

  if (path) {
    return path;
  }

  return `~/Downloads/${file.name}`;
}

function getDirectory(path: string) {
  const normalized = path.replace(/\/+$/, "");
  const index = normalized.lastIndexOf("/");

  if (index <= 0) {
    return normalized || ".";
  }

  return normalized.slice(0, index);
}

function formatFileReference(path: string) {
  const normalized = path.replace(/\/+$/, "");
  return normalized.slice(normalized.lastIndexOf("/") + 1) || normalized;
}

type TextResultSurfaceProps = {
  result: TextTransformResult | null;
  status: TextResultGenerationStatus;
  error: string | null;
  providerKind: TextResultProviderKind;
  comparisonResult: TextTransformResult | null;
  clipboardWriteGranted: boolean;
  isBusy: boolean;
  onCopy: () => void;
  onNotify: () => void;
  onProviderConsent: () => void;
  canRecoverFromFailure: boolean;
  onRetryProvider: () => void;
  onUseLocalDraft: () => void;
  onUseComparisonDraft: () => void;
};

function TextResultSurface({
  result,
  status,
  error,
  providerKind,
  comparisonResult,
  clipboardWriteGranted,
  isBusy,
  onCopy,
  onNotify,
  onProviderConsent,
  canRecoverFromFailure,
  onRetryProvider,
  onUseLocalDraft,
  onUseComparisonDraft,
}: TextResultSurfaceProps) {
  const isReady = Boolean(result && (status === "ready" || status === "partial"));
  const isConsentRequired = status === "consent-required";
  const isFailed = status === "failed";
  const providerBoundary = getTextResultProviderBoundary(
    result?.providerKind ?? providerKind,
  );

  return (
    <section className="result-panel" aria-label="Text transform result">
      <div className="result-heading">
        <span>{getResultSurfaceTitle(status, result)}</span>
        <span className="result-meta">
          {result ? formatResultMeta(result) : providerBoundary.providerLabel}
        </span>
      </div>
      {isReady ? (
        <p className="result-provider-note">
          {providerBoundary.resultNote} {providerBoundary.reviewNote}
        </p>
      ) : null}
      {isConsentRequired ? (
        <p className="result-provider-note">
          Source text has not been sent. Grant provider consent only if this run
          may send the attached context to the external provider.
        </p>
      ) : null}
      <p className="result-body">
        {result?.body ?? error ?? getResultStatusBody(status)}
      </p>
      {isFailed && canRecoverFromFailure ? (
        <>
          <p className="result-action-note">
            Retry Provider calls the same provider again. Use Local Draft runs a
            deterministic local fallback and sends nothing.
          </p>
          <div className="result-actions" aria-label="Result recovery actions">
            <button
              type="button"
              className="result-action"
              onClick={onRetryProvider}
              disabled={isBusy}
            >
              Retry Provider
            </button>
            <button
              type="button"
              className="result-action secondary-result-action"
              onClick={onUseLocalDraft}
              disabled={isBusy}
            >
              Use Local Draft
            </button>
          </div>
        </>
      ) : null}
      {isConsentRequired ? (
        <>
          <dl
            className="result-trust-strip"
            aria-label="Provider consent summary"
          >
            <div>
              <dt>Provider</dt>
              <dd>{providerBoundary.providerLabel}</dd>
            </div>
            <div>
              <dt>Network</dt>
              <dd>Requires consent</dd>
            </div>
            <div>
              <dt>Source</dt>
              <dd>Preview context</dd>
            </div>
            <div>
              <dt>Prompt</dt>
              <dd>Not stored</dd>
            </div>
            <div>
              <dt>Result</dt>
              <dd>Ephemeral</dd>
            </div>
            <div>
              <dt>Transfer</dt>
              <dd>Not started</dd>
            </div>
          </dl>
          <div className="result-actions" aria-label="Provider consent actions">
            <button
              type="button"
              className="result-action"
              onClick={onProviderConsent}
              disabled={isBusy}
            >
              Grant Provider Consent
            </button>
          </div>
        </>
      ) : null}
      {isReady ? (
        <>
          {comparisonResult ? (
            <DraftComparisonPanel
              modelResult={result!}
              localDraftResult={comparisonResult}
              isBusy={isBusy}
              onUseLocalDraft={onUseComparisonDraft}
            />
          ) : null}
          <ResultTrustStrip
            result={result!}
            clipboardWriteGranted={clipboardWriteGranted}
          />
          <p className="result-action-note">
            Prompt is not stored. Result stays ephemeral until explicit history
            opt-in exists. Copy uses only this generated result. Notify sends
            only a local completion alert.
          </p>
          <div className="result-actions" aria-label="Result actions">
            <button
              type="button"
              className="result-action"
              onClick={onCopy}
              disabled={isBusy}
            >
              {clipboardWriteGranted ? "Copy Result" : "Grant Copy"}
            </button>
            <button
              type="button"
              className="result-action"
              onClick={onNotify}
              disabled={isBusy}
            >
              Notify
            </button>
          </div>
        </>
      ) : null}
    </section>
  );
}

type DraftComparisonPanelProps = {
  modelResult: TextTransformResult;
  localDraftResult: TextTransformResult;
  isBusy: boolean;
  onUseLocalDraft: () => void;
};

function DraftComparisonPanel({
  modelResult,
  localDraftResult,
  isBusy,
  onUseLocalDraft,
}: DraftComparisonPanelProps) {
  const modelBoundary = getTextResultProviderBoundary(modelResult.providerKind);
  const localBoundary = getTextResultProviderBoundary(
    localDraftResult.providerKind,
  );

  return (
    <section className="draft-comparison" aria-label="Draft comparison">
      <div className="draft-comparison-heading">
        <span>Draft comparison</span>
        <span>Model draft is current copy target.</span>
      </div>
      <div className="draft-comparison-grid">
        <article aria-label="Model draft comparison">
          <div className="draft-comparison-card-heading">
            <span>{modelBoundary.providerLabel}</span>
            <strong>{modelBoundary.outputLabel}</strong>
          </div>
          <span className="draft-comparison-network">
            Network: {modelBoundary.networkLabel}
          </span>
          <p>{modelResult.body}</p>
        </article>
        <article aria-label="Local draft comparison">
          <div className="draft-comparison-card-heading">
            <span>Local draft baseline</span>
            <strong>{localBoundary.outputLabel}</strong>
          </div>
          <span className="draft-comparison-network">
            Network: {localBoundary.networkLabel}
          </span>
          <p>{localDraftResult.body}</p>
          <button
            type="button"
            className="result-action secondary-result-action"
            onClick={onUseLocalDraft}
            disabled={isBusy}
          >
            Use Baseline
          </button>
        </article>
      </div>
      <p className="result-action-note">
        Compare the model draft against the deterministic fallback.
        Neither comparison draft is stored in history.
      </p>
    </section>
  );
}

type ResultTrustStripProps = {
  result: TextTransformResult;
  clipboardWriteGranted: boolean;
};

function ResultTrustStrip({
  result,
  clipboardWriteGranted,
}: ResultTrustStripProps) {
  const providerBoundary = getTextResultProviderBoundary(result.providerKind);

  return (
    <dl className="result-trust-strip" aria-label="Result trust summary">
      <div>
        <dt>Source</dt>
        <dd>{formatResultSourceTrust(result.sourceKind)}</dd>
      </div>
      <div>
        <dt>Provider</dt>
        <dd>{providerBoundary.providerLabel}</dd>
      </div>
      <div>
        <dt>Output</dt>
        <dd>{providerBoundary.outputLabel}</dd>
      </div>
      <div>
        <dt>History</dt>
        <dd>Metadata only</dd>
      </div>
      <div>
        <dt>Network</dt>
        <dd>{providerBoundary.networkLabel}</dd>
      </div>
      <div>
        <dt>Copy</dt>
        <dd>{clipboardWriteGranted ? "Copy granted" : "Requires grant"}</dd>
      </div>
    </dl>
  );
}

type PreviewPanelProps = {
  preview: DesktopCommandPreview;
  isApproved: boolean;
  onApprove: () => void;
  onStageApprovedExecution: () => void;
};

function PreviewPanel({
  preview,
  isApproved,
  onApprove,
  onStageApprovedExecution,
}: PreviewPanelProps) {
  return (
    <section className="preview-panel" aria-label="Command preview">
      <div className="preview-summary">
        <span className={`risk-badge risk-${preview.risk}`}>
          {preview.risk}
        </span>
        <span className="preview-command">{preview.command}</span>
      </div>

      <dl className="preview-grid">
        <div>
          <dt>Allowed</dt>
          <dd>{preview.allowed ? "Yes" : "No"}</dd>
        </div>
        <div>
          <dt>Approval</dt>
          <dd>{preview.requiresApproval ? "Required" : "Not required"}</dd>
        </div>
        <div>
          <dt>Preview ID</dt>
          <dd>{formatPreviewId(preview.previewId)}</dd>
        </div>
        <div>
          <dt>Execution</dt>
          <dd>{getExecutionLabel(preview, isApproved)}</dd>
        </div>
        <div>
          <dt>Registry</dt>
          <dd>{preview.executionStatus}</dd>
        </div>
      </dl>

      <p className="preview-reason">{preview.reason}</p>

      <PreviewActions
        preview={preview}
        isApproved={isApproved}
        onApprove={onApprove}
        onStageApprovedExecution={onStageApprovedExecution}
      />
    </section>
  );
}

type PreviewActionsProps = {
  preview: DesktopCommandPreview;
  isApproved: boolean;
  onApprove: () => void;
  onStageApprovedExecution: () => void;
};

export function PreviewActions({
  preview,
  isApproved,
  onApprove,
  onStageApprovedExecution,
}: PreviewActionsProps) {
  if (!preview.allowed || preview.executionStatus === "expired") {
    return null;
  }

  if (preview.requiresApproval) {
    return (
      <div className="preview-actions">
        {preview.executionStatus === "execute-ready" ? (
          <button type="button" className="secondary-action" disabled>
            Execution Staged
          </button>
        ) : isApproved ? (
          <button
            type="button"
            className="secondary-action"
            onClick={onStageApprovedExecution}
            aria-label={`Execute approved preview ${preview.previewId}`}
          >
            Execute Approved
          </button>
        ) : (
          <button
            type="button"
            className="secondary-action"
            onClick={onApprove}
          >
            Approve
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="preview-actions">
      {preview.executionStatus === "execute-ready" ? (
        <button type="button" className="secondary-action" disabled>
          Execution Complete
        </button>
      ) : (
        <button
          type="button"
          className="secondary-action"
          onClick={onStageApprovedExecution}
          aria-label={`Run preview ${preview.previewId}`}
        >
          Run Preview
        </button>
      )}
    </div>
  );
}

function getPreviewStatus(preview: DesktopCommandPreview) {
  if (!preview.allowed) {
    return "Blocked by policy";
  }

  if (preview.requiresApproval) {
    return "Approval required";
  }

  return "Preview ready";
}

function getExecutionLabel(
  preview: DesktopCommandPreview,
  isApproved: boolean,
) {
  if (!preview.allowed) {
    return "Unavailable";
  }

  if (preview.executionStatus === "expired") {
    return "Expired";
  }

  if (preview.executionStatus === "execute-ready") {
    return "Executed or staged";
  }

  if (preview.requiresApproval) {
    return isApproved ? "Approved" : "Awaiting approval";
  }

  return "Ready to run";
}

function isApprovedPreview(preview: DesktopCommandPreview) {
  return Boolean(preview.approvedAt && preview.executionStatus === "approved");
}

function canExecutePreview(preview: DesktopCommandPreview) {
  if (!preview.allowed || preview.executionStatus === "expired") {
    return false;
  }

  if (preview.requiresApproval) {
    return isApprovedPreview(preview);
  }

  return preview.executionStatus !== "execute-ready";
}

function shouldCreateLocalDraftComparison(providerKind: TextResultProviderKind) {
  const boundary = getTextResultProviderBoundary(providerKind);

  return providerKind !== "local-draft" && boundary.modelOutput;
}

function formatPreviewId(previewId: string) {
  return previewId.slice(0, 8);
}

function formatResultMeta(result: TextTransformResult) {
  const source =
    result.sourceKind === "selection"
      ? "Selection"
      : result.sourceKind === "clipboard"
        ? "Clipboard"
        : "Instruction";
  const providerBoundary = getTextResultProviderBoundary(result.providerKind);

  return `${source} · ${providerBoundary.providerLabel} · ${formatPreviewId(
    result.previewId,
  )}`;
}

function formatResultSourceTrust(sourceKind: TextTransformResult["sourceKind"]) {
  if (sourceKind === "selection") {
    return "Selection preview";
  }

  if (sourceKind === "clipboard") {
    return "Clipboard preview";
  }

  return "Instruction only";
}

function getResultStatusTitle(status: TextResultGenerationStatus) {
  if (status === "generating") {
    return "Generating result";
  }

  if (status === "consent-required") {
    return "Provider consent required";
  }

  if (status === "failed") {
    return "Result failed";
  }

  if (status === "partial") {
    return "Partial result";
  }

  return "Result";
}

function getResultSurfaceTitle(
  status: TextResultGenerationStatus,
  result: TextTransformResult | null,
) {
  if (status === "partial") {
    return getResultStatusTitle(status);
  }

  return result?.title ?? getResultStatusTitle(status);
}

function getResultStatusBody(status: TextResultGenerationStatus) {
  if (status === "generating") {
    return "Generating draft with the selected provider.";
  }

  if (status === "consent-required") {
    return "External provider needs approval before source text can be sent.";
  }

  if (status === "failed") {
    return "The result provider did not return a usable response.";
  }

  return "No result is available yet.";
}
