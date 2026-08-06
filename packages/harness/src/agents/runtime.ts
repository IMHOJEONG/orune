import type { AgentMessage } from "@orune/agents";
import type {
  CommandProposal,
  ExecutionReview,
  HarnessResult,
  HarnessScenario,
} from "../types";
import { runExecutorAgent } from "./executor-agent";
import { createMessage } from "./message";
import { runObserverAgent } from "./observer-agent";
import { runPlannerAgent } from "./planner-agent";
import { runPolicyReviewerAgent } from "./policy-reviewer-agent";
import { MessageQueue } from "./queue";

type PlannerInput = {
  scenario: HarnessScenario;
};

export async function runAgentScenario(
  scenario: HarnessScenario,
  scenarioIndex: number,
): Promise<HarnessResult> {
  const baseSequence = scenarioIndex * 100;
  const correlationId = scenario.id;
  const queue = new MessageQueue();

  queue.publish(
    createMessage<PlannerInput>({
      correlationId,
      sequence: baseSequence + 1,
      from: "harness",
      to: "planner",
      type: "scenario.received",
      payload: { scenario },
    }),
  );

  const plannerInbox = queue.pull<PlannerInput>({
    to: "planner",
    type: "scenario.received",
    correlationId,
  });
  const planned = await runWithRetry("planner", () =>
    runPlannerAgent(plannerInbox, baseSequence + 2),
  );
  queue.publishMany(planned.outbox);

  const policyInbox = queue.pull<CommandProposal>({
    to: "policy-reviewer",
    type: "command.proposed",
    correlationId,
  });
  const reviewed = await runWithRetry("policy-reviewer", () =>
    runPolicyReviewerAgent(policyInbox, baseSequence + 4),
  );
  queue.publishMany(reviewed.outbox);

  const executorInbox = queue.pull<ExecutionReview["preview"]>({
    to: "executor",
    type: "policy.reviewed",
    correlationId,
  });
  const executed = await runWithRetry("executor", () =>
    runExecutorAgent(executorInbox, baseSequence + 6),
  );
  queue.publishMany(executed.outbox);

  const observerInbox = queue.pull<ExecutionReview>({
    to: "observer",
    type: "execution.dry-run",
    correlationId,
  });
  const observed = await runWithRetry("observer", () =>
    runObserverAgent(observerInbox, scenario.expected, baseSequence + 8),
  );
  queue.publishMany(observed.outbox);
  const harnessInbox = queue.pull<{ passed: boolean; failures: string[] }>({
    to: "harness",
    type: "scenario.observed",
    correlationId,
  });

  const observedOutput = harnessInbox[0]?.payload as
    | { passed: boolean; failures: string[] }
    | undefined;
  const executionReview = executed.outbox[0]?.payload;

  if (!observedOutput || !executionReview) {
    throw new Error(`Agent runtime failed for scenario ${scenario.id}.`);
  }

  const queueSnapshot = queue.snapshot();
  const pendingFailures = getPendingMessageFailures(queueSnapshot.pending);
  const failures = [...observedOutput.failures, ...pendingFailures];

  return {
    scenario,
    preview: executionReview.preview,
    execution: executionReview.execution,
    passed: observedOutput.passed && pendingFailures.length === 0,
    failures,
    trace: [planned.trace, reviewed.trace, executed.trace, observed.trace],
    messages: queue.all(),
    queue: queueSnapshot,
  };
}

export function getPendingMessageFailures(messages: AgentMessage[]) {
  return messages.map(
    (message) =>
      `pending message #${message.sequence} ${message.from} -> ${message.to}: ${message.type}`,
  );
}

export async function runWithRetry<T>(
  label: string,
  run: () => T | Promise<T>,
  attempts = 2,
): Promise<T> {
  let lastError: unknown;

  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      return await run();
    } catch (error) {
      lastError = error;
      if (attempt === attempts) break;
    }
  }

  throw new Error(
    `${label} agent failed after ${attempts} attempt(s): ${formatError(lastError)}`,
  );
}

function formatError(error: unknown) {
  if (error instanceof Error) {
    return error.message;
  }

  return String(error);
}
