import type { AgentMessage, AgentRunnerResult } from "@orune/agents";
import type {
  CommandExecutionResult,
  CommandExecutionStatus,
  CommandPreview,
} from "@orune/shared";
import type { ExecutionReview } from "../types";
import { createMessage } from "./message";

export function runExecutorAgent(
  inbox: AgentMessage<CommandPreview>[],
  sequence: number,
): AgentRunnerResult<ExecutionReview> {
  const message = requireLatestMessage(inbox);
  const execution = dryRunExecution(message.payload);
  const output = {
    preview: message.payload,
    execution,
  };

  return {
    trace: {
      id: `trace-${sequence}-executor`,
      sequence,
      role: "executor",
      action: "execution.dry-run",
      timestamp: new Date().toISOString(),
      input: message,
      output,
      note: execution.reason,
    },
    outbox: [
      createMessage({
        correlationId: message.correlationId,
        sequence: sequence + 1,
        from: "executor",
        to: "observer",
        type: "execution.dry-run",
        payload: output,
      }),
    ],
  };
}

function requireLatestMessage(inbox: AgentMessage<CommandPreview>[]) {
  const message = inbox.at(-1);

  if (!message) {
    throw new Error("executor agent received an empty inbox.");
  }

  if (
    message.from !== "policy-reviewer" ||
    message.type !== "policy.reviewed"
  ) {
    throw new Error(
      `executor agent rejected unexpected message ${message.from}:${message.type}`,
    );
  }

  return message;
}

function dryRunExecution(preview: CommandPreview): CommandExecutionResult {
  const status = getStatus(preview);

  return {
    mode: "dry-run",
    phase: "dry-run-review",
    command: preview.command,
    status,
    wouldExecute: status === "would-execute",
    reason: getReason(status, preview),
  };
}

function getStatus(preview: CommandPreview): CommandExecutionStatus {
  if (!preview.allowed) {
    return "blocked";
  }

  if (
    preview.requiresApproval ||
    preview.risk === "file-write" ||
    preview.risk === "external-write"
  ) {
    return "needs-approval";
  }

  return "would-execute";
}

function getReason(status: CommandExecutionStatus, preview: CommandPreview) {
  if (status === "blocked") {
    return `${preview.command} is blocked and will not execute.`;
  }

  if (status === "needs-approval") {
    return `${preview.command} would require approval before execution.`;
  }

  return `${preview.command} would execute in dry-run mode only.`;
}
