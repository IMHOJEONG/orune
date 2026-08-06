export type AgentRole =
  | "planner"
  | "policy-reviewer"
  | "executor"
  | "observer";

export type AgentRunPlan = {
  objective: string;
  agents: AgentRole[];
};

export type AgentMessageType =
  | "scenario.received"
  | "command.proposed"
  | "policy.reviewed"
  | "execution.dry-run"
  | "scenario.observed";

export type AgentMessage<TPayload = unknown> = {
  id: string;
  correlationId: string;
  sequence: number;
  from: AgentRole | "harness";
  to: AgentRole | "harness";
  type: AgentMessageType;
  timestamp: string;
  payload: TPayload;
};

export type AgentTrace = {
  id: string;
  sequence: number;
  role: AgentRole | "harness";
  action: string;
  timestamp: string;
  input?: unknown;
  output?: unknown;
  note: string;
};

export type AgentRunnerResult<TOutput = unknown> = {
  trace: AgentTrace;
  outbox: AgentMessage<TOutput>[];
};

export type AgentRunner<TInput = unknown, TOutput = unknown> = (
  inbox: AgentMessage<TInput>[],
  sequence: number,
) => Promise<AgentRunnerResult<TOutput>> | AgentRunnerResult<TOutput>;

export type AgentQueueSnapshot = {
  messages: AgentMessage[];
  pending: AgentMessage[];
};
