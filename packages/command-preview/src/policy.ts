import type { AgentTrace } from "@orune/agents";
import type { CommandPreview, RiskLevel } from "@orune/shared";
import type { CommandProposal, PolicyResult } from "./types";

const riskByCommand: Record<CommandProposal["command"], RiskLevel> = {
  transform_text: "read-free",
  copy_to_clipboard: "clipboard-write",
  read_clipboard: "clipboard-read",
  summarize_selected_text: "read-free",
  analyze_user_selected_screenshot: "file-read",
  read_dragged_file: "file-read",
  rename_file: "file-write",
  create_file: "file-write",
  send_notification: "read-free",
  send_external_message: "external-write",
  blocked_system_action: "blocked",
  unsupported_intent: "blocked",
};

export function reviewPolicy(
  proposal: CommandProposal,
  sequence = 0,
): PolicyResult {
  const risk = riskByCommand[proposal.command];
  const policyFailure = getPolicyFailure(proposal, risk);
  const allowed = risk !== "blocked" && !policyFailure;
  const requiresApproval =
    risk === "file-write" ||
    risk === "external-write" ||
    risk === "blocked" ||
    Boolean(policyFailure);
  const preview: CommandPreview = {
    instruction: proposal.instruction,
    command: proposal.command,
    risk,
    allowed,
    requiresApproval,
    reason: buildReason(
      proposal.command,
      risk,
      allowed,
      requiresApproval,
      policyFailure,
    ),
  };

  return {
    preview,
    trace: createPolicyTrace(proposal, preview, risk, sequence),
  };
}

function createPolicyTrace(
  proposal: CommandProposal,
  preview: CommandPreview,
  risk: RiskLevel,
  sequence: number,
): AgentTrace {
  return {
    id: sequence > 0 ? `trace-${sequence}-policy-reviewer` : "trace-policy-reviewer",
    sequence,
    role: "policy-reviewer",
    action: "policy.review",
    timestamp: new Date().toISOString(),
    input: proposal,
    output: preview,
    note: `Classified ${proposal.command} as ${risk}.`,
  };
}

function buildReason(
  command: CommandProposal["command"],
  risk: RiskLevel,
  allowed: boolean,
  requiresApproval: boolean,
  policyFailure?: string,
) {
  if (policyFailure) {
    return `${command} is blocked by policy: ${policyFailure}.`;
  }

  if (!allowed) {
    return `${command} is blocked by the first-harness safety policy.`;
  }

  if (requiresApproval) {
    return `${command} is ${risk} and must be approved before execution.`;
  }

  return `${command} is ${risk} and can be previewed without real OS execution.`;
}

function getPolicyFailure(proposal: CommandProposal, risk: RiskLevel) {
  const { context } = proposal;

  if (risk === "blocked") {
    return undefined;
  }

  if (proposal.command === "read_clipboard") {
    return hasCapability(context, "clipboard.read")
      ? undefined
      : "missing clipboard.read capability";
  }

  if (proposal.command === "copy_to_clipboard") {
    return hasCapability(context, "clipboard.write")
      ? undefined
      : "missing clipboard.write capability";
  }

  if (proposal.command === "analyze_user_selected_screenshot") {
    if (!context.screenshotSelected) {
      return "screenshot was not user-selected";
    }

    return hasCapability(context, "screen.capture.user-selected")
      ? undefined
      : "missing screen.capture.user-selected capability";
  }

  if (proposal.command === "read_dragged_file") {
    return validateFileScope(proposal, "file.read");
  }

  if (proposal.command === "rename_file" || proposal.command === "create_file") {
    return validateFileScope(proposal, "file.write");
  }

  if (proposal.command === "send_notification") {
    return hasCapability(context, "notification.send")
      ? undefined
      : "missing notification.send capability";
  }

  if (proposal.command === "send_external_message") {
    return hasCapability(context, "external.write")
      ? undefined
      : "missing external.write capability";
  }

  return undefined;
}

function validateFileScope(
  proposal: CommandProposal,
  capability: "file.read" | "file.write",
) {
  if (!hasCapability(proposal.context, capability)) {
    return `missing ${capability} capability`;
  }

  if (!proposal.target) {
    return "missing file target";
  }

  if (!isPathAllowed(proposal.target, proposal.context.allowedFileScopes ?? [])) {
    return `target ${proposal.target} is outside allowed file scopes`;
  }

  return undefined;
}

function hasCapability(
  context: CommandProposal["context"],
  capability: NonNullable<CommandProposal["context"]["capabilities"]>[number],
) {
  return context.capabilities?.includes(capability) ?? false;
}

function isPathAllowed(path: string, scopes: string[]) {
  if (!isSafeHarnessPath(path)) {
    return false;
  }

  return scopes.some((scope) => {
    if (!isSafeHarnessPath(scope.replace(/\/\*\*$/, ""))) {
      return false;
    }

    if (scope.endsWith("/**")) {
      const base = scope.slice(0, -3);
      const directory = base.endsWith("/") ? base.slice(0, -1) : base;
      const childPrefix = `${directory}/`;

      return path === directory || path.startsWith(childPrefix);
    }

    return path === scope;
  });
}

function isSafeHarnessPath(path: string) {
  if (!path.trim() || path.includes("\0")) {
    return false;
  }

  return !path.split("/").some((segment) => segment === "..");
}
