import type { AgentMessage, AgentRunnerResult } from "@orune/agents";
import { planCommand } from "../planner";
import type { CommandProposal, HarnessScenario } from "../types";
import { validateCommandProposal } from "../validation";
import { createMessage } from "./message";

type PlannerInput = {
  scenario: HarnessScenario;
};

export function runPlannerAgent(
  inbox: AgentMessage<PlannerInput>[],
  sequence: number,
): AgentRunnerResult<CommandProposal> {
  const message = requireLatestMessage(inbox);
  const { scenario } = message.payload;
  const planned = planCommand(
    scenario.instruction,
    scenario.context,
    sequence,
  );
  const validation = validateCommandProposal(planned.proposal);

  if (!validation.valid) {
    throw new Error(
      `planner produced invalid command proposal: ${validation.failures.join(", ")}`,
    );
  }

  return {
    trace: {
      ...planned.trace,
      input: message,
      output: planned.proposal,
    },
    outbox: [
      createMessage({
        correlationId: message.correlationId,
        sequence: sequence + 1,
        from: "planner",
        to: "policy-reviewer",
        type: "command.proposed",
        payload: planned.proposal,
      }),
    ],
  };
}

function requireLatestMessage(inbox: AgentMessage<PlannerInput>[]) {
  const message = inbox.at(-1);

  if (!message) {
    throw new Error("planner agent received an empty inbox.");
  }

  if (message.from !== "harness" || message.type !== "scenario.received") {
    throw new Error(
      `planner agent rejected unexpected message ${message.from}:${message.type}`,
    );
  }

  if (!message.payload.scenario) {
    throw new Error("planner agent received a malformed scenario message.");
  }

  return message;
}
