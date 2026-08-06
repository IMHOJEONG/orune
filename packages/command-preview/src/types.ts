import type { AgentTrace } from "@orune/agents";
import type { CommandPreview, CommandType } from "@orune/shared";

export type CapabilityName =
  | "clipboard.read"
  | "clipboard.write"
  | "file.read"
  | "file.write"
  | "screen.capture.user-selected"
  | "notification.send"
  | "external.write";

export type PreviewContext = {
  selectedText?: string;
  clipboardPreview?: string;
  selectedFiles?: string[];
  activeApplication?: string;
  screenshotSelected?: boolean;
  capabilities?: CapabilityName[];
  allowedFileScopes?: string[];
};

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
