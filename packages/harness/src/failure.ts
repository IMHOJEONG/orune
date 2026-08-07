import type { HarnessResult, HarnessScenario } from "./types";

export function createFailedHarnessResult(
  scenario: HarnessScenario,
  scenarioIndex: number,
  error: unknown,
): HarnessResult {
  const message = error instanceof Error ? error.message : String(error);

  return {
    scenario,
    preview: {
      instruction: scenario.instruction,
      command: "unsupported_intent",
      risk: "blocked",
      allowed: false,
      requiresApproval: true,
      reason: `Harness runtime failed: ${message}`,
    },
    execution: {
      mode: "dry-run",
      phase: "dry-run-review",
      command: "unsupported_intent",
      status: "blocked",
      wouldExecute: false,
      reason: "Harness failure blocked execution.",
    },
    passed: false,
    failures: [`harness runtime failed: ${message}`],
    trace: [
      {
        id: `trace-${scenarioIndex * 100}-harness-error`,
        sequence: scenarioIndex * 100,
        role: "harness",
        action: "harness.error",
        timestamp: new Date().toISOString(),
        input: scenario,
        output: {
          error: message,
        },
        note: "Scenario failed before normal agent completion.",
      },
    ],
    messages: [],
    queue: {
      messages: [],
      pending: [],
    },
  };
}
