import { useMemo, useState } from "react";
import { invokeOrune } from "../../lib/tauri";

const exampleCommands = [
  "Rewrite selected text clearly",
  "Summarize clipboard",
  "Explain this code",
  "Translate to Korean",
];

export function CommandPalette() {
  const [instruction, setInstruction] = useState("");
  const [status, setStatus] = useState("Waiting for a Moment");

  const canRun = instruction.trim().length > 0;
  const placeholder = useMemo(
    () => exampleCommands[Math.floor(Math.random() * exampleCommands.length)],
    [],
  );

  async function previewCommand() {
    if (!canRun) return;

    setStatus("Creating command preview");
    const response = await invokeOrune<string>("preview_command", {
      instruction,
    });
    setStatus(response);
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
        onChange={(event) => setInstruction(event.target.value)}
      />

      <div className="command-actions">
        <button type="button" onClick={previewCommand} disabled={!canRun}>
          Preview Act
        </button>
      </div>
    </div>
  );
}
