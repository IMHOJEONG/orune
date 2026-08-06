import type { AgentMessage, AgentRunnerResult } from "@orune/agents";
import type { CommandPreview } from "@orune/shared";
import { reviewPolicy } from "../policy";
import type { CommandProposal } from "../types";
import { validateCommandProposal } from "../validation";
import { createMessage } from "./message";

export function runPolicyReviewerAgent(
  inbox: AgentMessage<CommandProposal>[],
  sequence: number,
): AgentRunnerResult<CommandPreview> {
  const message = requireLatestMessage(inbox);
  const reviewed = reviewPolicy(message.payload);

  return {
    trace: {
      ...reviewed.trace,
      id: `trace-${sequence}-policy-reviewer`,
      sequence,
      input: message,
      output: reviewed.preview,
    },
    outbox: [
      createMessage({
        correlationId: message.correlationId,
        sequence: sequence + 1,
        from: "policy-reviewer",
        to: "executor",
        type: "policy.reviewed",
        payload: reviewed.preview,
      }),
    ],
  };
}

function requireLatestMessage(inbox: AgentMessage<CommandProposal>[]) {
  const message = inbox.at(-1);

  if (!message) {
    throw new Error("policy-reviewer agent received an empty inbox.");
  }

  if (message.from !== "planner" || message.type !== "command.proposed") {
    throw new Error(
      `policy-reviewer agent rejected unexpected message ${message.from}:${message.type}`,
    );
  }

  const validation = validateCommandProposal(message.payload);

  if (!validation.valid) {
    throw new Error(
      `policy-reviewer rejected invalid command proposal: ${validation.failures.join(", ")}`,
    );
  }

  return message;
}
