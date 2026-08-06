import { runAgentScenario } from "./agents/runtime";
import { createFailedHarnessResult } from "./failure";
import type { HarnessResult, HarnessScenario } from "./types";

export function runScenario(
  scenario: HarnessScenario,
  scenarioIndex: number,
): Promise<HarnessResult> {
  return runAgentScenario(scenario, scenarioIndex);
}

export function runScenarios(
  scenarioList: HarnessScenario[],
): Promise<HarnessResult[]> {
  return Promise.all(
    scenarioList.map(async (scenario, index) => {
      try {
        return await runScenario(scenario, index);
      } catch (error) {
        return createFailedHarnessResult(scenario, index, error);
      }
    }),
  );
}
