import { useEffect, useMemo, useRef, useState } from "react";
import type { CommandContextSnapshot } from "@orune/shared";
import {
  approveCommandPreview,
  createBlockedCommandPreview,
  executeCommandPreview,
  requestCommandPreview,
  type DesktopCommandPreview,
} from "../../lib/command-preview";

const exampleCommands = [
  "Rewrite selected text clearly",
  "Summarize clipboard",
  "Explain this code",
  "Translate to Korean",
];

type CommandPaletteProps = {
  shortcutSignal: number;
};

export function CommandPalette({ shortcutSignal }: CommandPaletteProps) {
  const [instruction, setInstruction] = useState("");
  const [status, setStatus] = useState("Waiting for a Moment");
  const [preview, setPreview] = useState<DesktopCommandPreview | null>(null);
  const [droppedFiles, setDroppedFiles] = useState<string[]>([]);
  const [isDragActive, setIsDragActive] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const instructionRef = useRef<HTMLTextAreaElement>(null);

  const canRun = instruction.trim().length > 0 && !isLoading;
  const isApproved = Boolean(preview && isApprovedPreview(preview));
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

  async function previewCommand() {
    if (!canRun) return;

    setIsLoading(true);
    setPreview(null);
    setStatus("Creating command preview");

    try {
      const nextPreview = await requestCommandPreview(
        instruction,
        createDroppedFileContext(droppedFiles),
      );
      setPreview(nextPreview);
      setStatus(getPreviewStatus(nextPreview));
    } catch (error) {
      setStatus("Preview failed");
      setPreview(
        createBlockedCommandPreview(
          instruction,
          error instanceof Error ? error.message : "Unknown preview error.",
        ),
      );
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
  }

  async function stageApprovedExecution() {
    if (!preview || !isApprovedPreview(preview)) {
      return;
    }

    const result = await executeCommandPreview(preview.previewId, instruction);

    if (result.preview) {
      setPreview(result.preview);
    }

    setStatus(result.reason);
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

      {droppedFiles.length ? (
        <div className="context-strip" aria-label="Attached file context">
          <span>Context</span>
          <ul>
            {droppedFiles.map((file) => (
              <li key={file}>{formatFileReference(file)}</li>
            ))}
          </ul>
          <button
            type="button"
            className="context-clear"
            onClick={() => {
              setDroppedFiles([]);
              setPreview(null);
              setStatus("Waiting for a Moment");
            }}
            aria-label="Clear attached file context"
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
        <button type="button" onClick={previewCommand} disabled={!canRun}>
          {isLoading ? "Previewing" : "Preview Act"}
        </button>
      </div>
    </div>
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

function normalizeDroppedFiles(files: FileList) {
  return Array.from(files)
    .map(normalizeDroppedFile)
    .filter((file) => file.length > 0)
    .slice(0, 1);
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
      <button type="button" className="secondary-action" disabled>
        Execute Ready
      </button>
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
    return "Staged, not wired";
  }

  if (preview.requiresApproval) {
    return isApproved ? "Approved" : "Awaiting approval";
  }

  return "Ready, not wired";
}

function isApprovedPreview(preview: DesktopCommandPreview) {
  return Boolean(preview.approvedAt && preview.executionStatus === "approved");
}

function formatPreviewId(previewId: string) {
  return previewId.slice(0, 8);
}
