import type { AgentTrace } from "@orune/agents";
import {
  commandRequiredCapabilities,
  getCommandPolicyContract,
  type CapabilityName,
  type CommandPreview,
  type RiskLevel,
} from "@orune/shared";
import type { CommandProposal, PolicyResult } from "./types";

export function reviewPolicy(
  proposal: CommandProposal,
  sequence = 0,
): PolicyResult {
  const contract = getCommandPolicyContract(proposal.command);
  const risk = contract.risk;
  const policyFailure = getPolicyFailure(proposal, risk);
  const allowed = risk !== "blocked" && !policyFailure;
  const requiresApproval = contract.requiresApproval || Boolean(policyFailure);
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
    id:
      sequence > 0
        ? `trace-${sequence}-policy-reviewer`
        : "trace-policy-reviewer",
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

  if (proposal.command === "analyze_user_selected_screenshot") {
    if (!context.screenshotSelected) {
      return "screenshot was not user-selected";
    }

    return getMissingRequiredCapability(proposal);
  }

  if (proposal.command === "copy_to_clipboard") {
    return validateClipboardWritePayload(proposal);
  }

  if (proposal.command === "read_dragged_file") {
    return validateFileScope(proposal, "file.read");
  }

  if (
    proposal.command === "rename_file" ||
    proposal.command === "create_file"
  ) {
    return validateFileScope(proposal, "file.write");
  }

  if (proposal.command === "send_external_message") {
    return validateExternalWrite(proposal);
  }

  return getMissingRequiredCapability(proposal);
}

function validateClipboardWritePayload(proposal: CommandProposal) {
  const capabilityFailure = getMissingRequiredCapability(proposal);

  if (capabilityFailure) {
    return capabilityFailure;
  }

  if (
    !proposal.context.selectedText?.trim() &&
    !proposal.context.clipboardPreview?.trim()
  ) {
    return "missing clipboard payload preview";
  }

  return undefined;
}

function validateExternalWrite(proposal: CommandProposal) {
  const capabilityFailure = getMissingRequiredCapability(proposal);

  if (capabilityFailure) {
    return capabilityFailure;
  }

  if (!hasExternalPayloadPreview(proposal)) {
    return "missing external payload preview";
  }

  if (!proposal.externalTarget) {
    return "missing external target";
  }

  if (!hasMatchingExternalScope(proposal)) {
    return `missing external scope for ${proposal.externalTarget.provider}:${proposal.externalTarget.action}`;
  }

  return undefined;
}

function hasExternalPayloadPreview(proposal: CommandProposal) {
  return Boolean(
    proposal.context.selectedText?.trim() ||
      proposal.context.clipboardPreview?.trim(),
  );
}

function hasMatchingExternalScope(proposal: CommandProposal) {
  const target = proposal.externalTarget;

  if (!target) {
    return false;
  }

  return (
    proposal.context.externalScopes?.some(
      (scope) =>
        scope.provider === target.provider &&
        scope.action === target.action &&
        scope.destinationHash === target.destinationHash,
    ) ?? false
  );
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

  if (
    !isPathAllowed(proposal.target, proposal.context.allowedFileScopes ?? [])
  ) {
    return `target ${proposal.target} is outside allowed file scopes`;
  }

  return undefined;
}

function hasCapability(
  context: CommandProposal["context"],
  capability: CapabilityName,
) {
  return context.capabilities?.includes(capability) ?? false;
}

function getMissingRequiredCapability(proposal: CommandProposal) {
  const missingCapability = commandRequiredCapabilities[proposal.command].find(
    (capability) => !hasCapability(proposal.context, capability),
  );

  return missingCapability
    ? `missing ${missingCapability} capability`
    : undefined;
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
