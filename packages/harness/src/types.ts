import type { AgentMessage, AgentQueueSnapshot, AgentTrace } from "@orune/agents";
import type {
  CapabilityName,
  CommandProposal,
  PreviewContext,
} from "@orune/command-preview";
import type {
  CommandExecutionResult,
  CommandPreview,
  CommandType,
  RiskLevel,
} from "@orune/shared";

export type HarnessContext = PreviewContext;
export type { CapabilityName, CommandProposal };

export type HarnessExpected = {
  command: CommandType;
  risk: RiskLevel;
  requiresApproval: boolean;
  allowed: boolean;
};

export type HarnessScenario = {
  id: string;
  instruction: string;
  context: HarnessContext;
  expected: HarnessExpected;
};

export type HarnessResult = {
  scenario: HarnessScenario;
  preview: CommandPreview;
  execution: CommandExecutionResult;
  passed: boolean;
  failures: string[];
  trace: AgentTrace[];
  messages: AgentMessage[];
  queue: AgentQueueSnapshot;
};

export type ExecutionReview = {
  preview: CommandPreview;
  execution: CommandExecutionResult;
};

export type HarnessRun = {
  runId: string;
  startedAt: string;
  finishedAt: string;
  agentPlan: {
    objective: string;
    agents: string[];
  };
  results: HarnessResult[];
};
