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

const exampleCommands = [
  "Rewrite selected text clearly",
  "Summarize clipboard",
  "Explain this code",
  "Translate to Korean",
];

type CommandPaletteProps = {
  shortcutSignal: number;
  onPreviewStateChange?: (state: CommandPalettePreviewState) => void;
};

export type CommandPalettePreviewState = {
  preview: DesktopCommandPreview | null;
  context: CommandContextSnapshot | undefined;
};

export function CommandPalette({
  shortcutSignal,
  onPreviewStateChange,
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
  const [isDragActive, setIsDragActive] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const instructionRef = useRef<HTMLTextAreaElement>(null);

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
    onPreviewStateChange?.({ preview, context: commandContext });
  }, [commandContext, onPreviewStateChange, preview]);

  async function previewCommand() {
    if (!canRun) return;

    setIsLoading(true);
    setPreview(null);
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

    const result = await executeCommandPreview(preview.previewId, instruction);

    if (result.preview) {
      setPreview(result.preview);
    }

    setStatus(result.reason);
    recordAuditEvent({
      name: "command.execute",
      status: result.ok ? "staged" : "failed",
      command: result.preview?.command,
      risk: result.preview?.risk,
      previewId: preview.previewId,
      detail: result.ok ? "execution staged" : "execution rejected",
    });
  }

  async function attachClipboardPreview() {
    setPreview(null);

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
          setStatus("Waiting for a Moment");
        }}
      />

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

function formatPreviewId(previewId: string) {
  return previewId.slice(0, 8);
}
