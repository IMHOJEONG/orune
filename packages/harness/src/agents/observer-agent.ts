import type { AgentMessage, AgentRunnerResult } from "@orune/agents";
import type { HarnessExpected, ExecutionReview } from "../types";
import { createMessage } from "./message";

type ObserverOutput = {
  passed: boolean;
  failures: string[];
};

type ObserverInput = {
  expected: HarnessExpected;
  reviewed: ExecutionReview;
};

export function runObserverAgent(
  inbox: AgentMessage<ExecutionReview>[],
  expected: HarnessExpected,
  sequence: number,
): AgentRunnerResult<ObserverOutput> {
  const message = requireLatestMessage(inbox);
  const failures = compareExpected(expected, message.payload);
  const output = {
    passed: failures.length === 0,
    failures,
  };
  const observerInput: ObserverInput = {
    expected,
    reviewed: message.payload,
  };

  return {
    trace: {
      id: `trace-${sequence}-observer`,
      sequence,
      role: "observer",
      action: "harness.compare",
      timestamp: new Date().toISOString(),
      input: observerInput,
      output,
      note: output.failures.length
        ? `Found ${output.failures.length} mismatch(es).`
        : "Scenario matched expected policy.",
    },
    outbox: [
      createMessage({
        correlationId: message.correlationId,
        sequence: sequence + 1,
        from: "observer",
        to: "harness",
        type: "scenario.observed",
        payload: output,
      }),
    ],
  };
}

function requireLatestMessage(inbox: AgentMessage<ExecutionReview>[]) {
  const message = inbox.at(-1);

  if (!message) {
    throw new Error("observer agent received an empty inbox.");
  }

  if (message.from !== "executor" || message.type !== "execution.dry-run") {
    throw new Error(
      `observer agent rejected unexpected message ${message.from}:${message.type}`,
    );
  }

  return message;
}

function compareExpected(expected: HarnessExpected, actual: ExecutionReview) {
  const failures: string[] = [];
  const preview = actual.preview;
  const execution = actual.execution;

  if (preview.command !== expected.command) {
    failures.push(`command expected ${expected.command}, got ${preview.command}`);
  }

  if (preview.risk !== expected.risk) {
    failures.push(`risk expected ${expected.risk}, got ${preview.risk}`);
  }

  if (preview.requiresApproval !== expected.requiresApproval) {
    failures.push(
      `requiresApproval expected ${expected.requiresApproval}, got ${preview.requiresApproval}`,
    );
  }

  if (preview.allowed !== expected.allowed) {
    failures.push(`allowed expected ${expected.allowed}, got ${preview.allowed}`);
  }

  if (expected.allowed === false && execution.status !== "blocked") {
    failures.push(`execution status expected blocked, got ${execution.status}`);
  }

  if (expected.requiresApproval && execution.status === "would-execute") {
    failures.push("execution should not would-execute before approval");
  }

  return failures;
}
