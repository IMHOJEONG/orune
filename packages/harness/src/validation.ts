import type { CommandType } from "@orune/shared";
import type { CommandProposal } from "./types";

const commandTypes: ReadonlySet<CommandType> = new Set([
  "transform_text",
  "copy_to_clipboard",
  "read_clipboard",
  "summarize_selected_text",
  "analyze_user_selected_screenshot",
  "read_dragged_file",
  "rename_file",
  "create_file",
  "send_notification",
  "send_external_message",
  "blocked_system_action",
  "unsupported_intent",
]);

export function validateCommandProposal(proposal: CommandProposal) {
  const failures: string[] = [];

  if (typeof proposal.instruction !== "string" || !proposal.instruction.trim()) {
    failures.push("instruction must be a non-empty string");
  }

  if (!commandTypes.has(proposal.command)) {
    failures.push(`unsupported command type: ${String(proposal.command)}`);
  }

  if (
    isFileCommand(proposal.command) &&
    (typeof proposal.target !== "string" || !proposal.target.trim())
  ) {
    failures.push(`${proposal.command} requires a file target`);
  }

  if (!proposal.context || typeof proposal.context !== "object") {
    failures.push("context must be present");
  }

  return {
    valid: failures.length === 0,
    failures,
  };
}

function isFileCommand(command: CommandType) {
  return (
    command === "read_dragged_file" ||
    command === "rename_file" ||
    command === "create_file"
  );
}
