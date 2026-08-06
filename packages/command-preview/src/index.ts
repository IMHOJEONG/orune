import { planCommand } from "./planner";
import { reviewPolicy } from "./policy";
import type { PreviewContext, ProductionPreviewResult } from "./types";

export function previewCommand(input: {
  instruction: string;
  context: PreviewContext;
  sequence?: number;
}): ProductionPreviewResult {
  const sequence = input.sequence ?? 0;
  const planned = planCommand(input.instruction, input.context, sequence + 1);
  const reviewed = reviewPolicy(planned.proposal, sequence + 2);

  return {
    proposal: planned.proposal,
    preview: reviewed.preview,
    trace: [planned.trace, reviewed.trace],
  };
}

export { planCommand } from "./planner";
export { reviewPolicy } from "./policy";
export type {
  CapabilityName,
  CommandProposal,
  PlannerResult,
  PolicyResult,
  PreviewContext,
  ProductionPreviewResult,
} from "./types";
