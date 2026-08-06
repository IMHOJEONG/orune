import type { AgentRunPlan } from "@orune/agents";
import { printReport, writeRunLog } from "./reporter";
import { runScenarios } from "./runner";
import { scenarios } from "./scenarios";
import type { HarnessRun } from "./types";

const agentPlan: AgentRunPlan = {
  objective: "Validate command preview policy before OS execution",
  agents: ["planner", "policy-reviewer", "executor", "observer"],
};

console.log(`Agent plan: ${agentPlan.agents.join(" -> ")}`);
console.log(`Objective: ${agentPlan.objective}`);
console.log("");

const startedAt = new Date().toISOString();
const results = await runScenarios(scenarios);
const finishedAt = new Date().toISOString();
const run: HarnessRun = {
  runId: `harness-${Date.now()}`,
  startedAt,
  finishedAt,
  agentPlan,
  results,
};

printReport(results);
await writeRunLog(run);
console.log(`Run log: harness-runs/latest.json`);
