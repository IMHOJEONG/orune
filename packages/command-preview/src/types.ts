import type { AgentTrace } from "@orune/agents";
import type {
  CapabilityName,
  CommandContextSnapshot,
  CommandPreview,
  CommandType,
} from "@orune/shared";

export type PreviewContext = CommandContextSnapshot;
export type { CapabilityName } from "@orune/shared";

export type CommandProposal = {
  instruction: string;
  command: CommandType;
  target?: string;
  context: PreviewContext;
};

export type PlannerResult = {
  proposal: CommandProposal;
  trace: AgentTrace;
};

export type PolicyResult = {
  preview: CommandPreview;
  trace: AgentTrace;
};

export type ProductionPreviewResult = {
  proposal: CommandProposal;
  preview: CommandPreview;
  trace: AgentTrace[];
};
