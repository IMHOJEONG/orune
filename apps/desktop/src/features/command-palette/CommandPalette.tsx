import { useMemo, useState } from "react";
import type { CommandPreview } from "@orune/shared";
import { requestCommandPreview } from "../../lib/command-preview";

const exampleCommands = [
  "Rewrite selected text clearly",
  "Summarize clipboard",
  "Explain this code",
  "Translate to Korean",
];

export function CommandPalette() {
  const [instruction, setInstruction] = useState("");
  const [status, setStatus] = useState("Waiting for a Moment");
  const [preview, setPreview] = useState<CommandPreview | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const canRun = instruction.trim().length > 0 && !isLoading;
  const placeholder = useMemo(
    () => exampleCommands[Math.floor(Math.random() * exampleCommands.length)],
    [],
  );

  async function previewCommand() {
    if (!canRun) return;

    setIsLoading(true);
    setPreview(null);
    setStatus("Creating command preview");

    try {
      const nextPreview = await requestCommandPreview(instruction);
      setPreview(nextPreview);
      setStatus(getPreviewStatus(nextPreview));
    } catch (error) {
      setStatus("Preview failed");
      setPreview({
        instruction,
        command: "unsupported_intent",
        risk: "blocked",
        allowed: false,
        requiresApproval: true,
        reason: error instanceof Error ? error.message : "Unknown preview error.",
      });
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <div className="command-palette">
      <div className="command-header">
        <span className="scope-dot" aria-hidden="true" />
        <span>Orune</span>
        <span className="command-state">{status}</span>
      </div>

      <textarea
        aria-label="Command instruction"
        value={instruction}
        placeholder={placeholder}
        onChange={(event) => {
          setInstruction(event.target.value);
          setPreview(null);
          setStatus("Waiting for a Moment");
        }}
      />

      {preview ? <PreviewPanel preview={preview} /> : null}

      <div className="command-actions">
        <button type="button" onClick={previewCommand} disabled={!canRun}>
          {isLoading ? "Previewing" : "Preview Act"}
        </button>
      </div>
    </div>
  );
}

function PreviewPanel({ preview }: { preview: CommandPreview }) {
  return (
    <section className="preview-panel" aria-label="Command preview">
      <div className="preview-summary">
        <span className={`risk-badge risk-${preview.risk}`}>{preview.risk}</span>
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
      </dl>

      <p className="preview-reason">{preview.reason}</p>
    </section>
  );
}

function getPreviewStatus(preview: CommandPreview) {
  if (!preview.allowed) {
    return "Blocked by policy";
  }

  if (preview.requiresApproval) {
    return "Approval required";
  }

  return "Preview ready";
}
