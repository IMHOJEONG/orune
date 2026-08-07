import {
  capabilityNames,
  commandRequiredCapabilities,
  type CapabilityName,
  type CommandContextSnapshot,
} from "@orune/shared";
import type { DesktopCommandPreview } from "../../lib/command-preview";

type CapabilityState = "idle" | "attached" | "missing" | "approval" | "blocked";

type CapabilityRow = {
  name: CapabilityName;
  label: string;
  state: CapabilityState;
  detail: string;
};

type BlockedReasonKind =
  | "missing-capability"
  | "file-scope"
  | "user-selection"
  | "safety-policy"
  | "unknown";

type BlockedReasonDetail = {
  kind: BlockedReasonKind;
  label: string;
  detail: string;
};

type PermissionPanelProps = {
  preview?: DesktopCommandPreview | null;
  context?: CommandContextSnapshot;
};

const capabilityLabels: Record<CapabilityName, string> = {
  "clipboard.read": "Read clipboard",
  "clipboard.write": "Write clipboard",
  "file.read": "Read file",
  "file.write": "Write file",
  "screen.capture.user-selected": "Screenshot reference",
  "notification.send": "Send notification",
  "external.write": "External write",
};

export function PermissionPanel({
  preview = null,
  context,
}: PermissionPanelProps) {
  const rows = getCapabilityRows(preview, context);
  const blockedReason = getBlockedReasonDetail(preview);

  return (
    <section className="panel permission-panel">
      <div className="panel-heading">
        <h2>Capabilities</h2>
        <span className="panel-kicker">View only</span>
      </div>

      {preview ? (
        <div
          className={`permission-summary permission-${getSummaryState(preview)}`}
        >
          <span>{formatPreviewState(preview)}</span>
          <strong>{preview.command}</strong>
        </div>
      ) : context?.capabilities?.length ? (
        <p className="muted">Context capability attached before preview.</p>
      ) : (
        <p className="muted">No active preview.</p>
      )}

      {blockedReason ? (
        <div
          className={`blocked-reason blocked-reason-${blockedReason.kind}`}
          aria-label="Blocked reason"
        >
          <span>{blockedReason.label}</span>
          <p>{blockedReason.detail}</p>
        </div>
      ) : null}

      <ul className="capability-list">
        {rows.map((row) => (
          <li
            key={row.name}
            className={`capability-item capability-${row.state}`}
          >
            <div>
              <span className="capability-label">{row.label}</span>
              <span className="capability-name">{row.name}</span>
            </div>
            <span className="capability-state">{row.detail}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function getCapabilityRows(
  preview?: DesktopCommandPreview | null,
  context?: CommandContextSnapshot,
): CapabilityRow[] {
  const requiredCapabilities = new Set(getRequiredCapabilities(preview));
  const attachedCapabilities = new Set(context?.capabilities ?? []);

  return capabilityNames.map((name) => ({
    name,
    label: capabilityLabels[name],
    state: getCapabilityState(
      name,
      requiredCapabilities,
      attachedCapabilities,
      preview,
    ),
    detail: getCapabilityDetail(
      name,
      requiredCapabilities,
      attachedCapabilities,
      preview,
    ),
  }));
}

export function getRequiredCapabilities(
  preview?: DesktopCommandPreview | null,
): CapabilityName[] {
  return preview ? [...commandRequiredCapabilities[preview.command]] : [];
}

export function getBlockedReasonDetail(
  preview?: DesktopCommandPreview | null,
): BlockedReasonDetail | null {
  if (!preview || preview.allowed) {
    return null;
  }

  const reason = preview.reason.toLowerCase();
  const missingCapability = getMissingCapabilityFromReason(preview.reason);

  if (missingCapability) {
    return {
      kind: "missing-capability",
      label: "Missing capability",
      detail: `${formatCapabilityLabel(missingCapability)} must be explicitly attached before this preview can continue.`,
    };
  }

  if (
    reason.includes("outside allowed file scopes") ||
    reason.includes("missing file target")
  ) {
    return {
      kind: "file-scope",
      label: "File scope blocked",
      detail:
        "The target must come from an explicitly attached file reference inside the allowed scope.",
    };
  }

  if (reason.includes("screenshot was not user-selected")) {
    return {
      kind: "user-selection",
      label: "User selection required",
      detail:
        "Screenshot analysis requires an explicit user-selected screenshot reference.",
    };
  }

  if (preview.risk === "blocked") {
    return {
      kind: "safety-policy",
      label: "Safety policy blocked",
      detail:
        "This command is outside the current executable Orune policy surface.",
    };
  }

  return {
    kind: "unknown",
    label: "Policy blocked",
    detail: "This preview did not satisfy the current policy requirements.",
  };
}

function getCapabilityState(
  name: CapabilityName,
  requiredCapabilities: Set<CapabilityName>,
  attachedCapabilities: Set<CapabilityName>,
  preview?: DesktopCommandPreview | null,
): CapabilityState {
  const isRequired = requiredCapabilities.has(name);
  const isAttached = attachedCapabilities.has(name);

  if (!isRequired) {
    return isAttached ? "attached" : "idle";
  }

  if (!isAttached) {
    return "missing";
  }

  if (!preview || !preview.allowed) {
    return "blocked";
  }

  if (preview.requiresApproval) {
    return "approval";
  }

  return "attached";
}

function getCapabilityDetail(
  name: CapabilityName,
  requiredCapabilities: Set<CapabilityName>,
  attachedCapabilities: Set<CapabilityName>,
  preview?: DesktopCommandPreview | null,
) {
  const isRequired = requiredCapabilities.has(name);
  const isAttached = attachedCapabilities.has(name);

  if (!isRequired) {
    return isAttached ? "Attached" : "Not needed";
  }

  if (!isAttached) {
    return "Missing";
  }

  if (!preview || !preview.allowed) {
    return "Blocked";
  }

  if (preview.requiresApproval) {
    return "Approval";
  }

  return "Attached";
}

function getMissingCapabilityFromReason(reason: string): CapabilityName | null {
  const match = reason.match(/missing ([a-z.-]+) capability/i);
  const candidate = match?.[1];

  if (!candidate || !isCapabilityName(candidate)) {
    return null;
  }

  return candidate;
}

function isCapabilityName(value: string): value is CapabilityName {
  return capabilityNames.includes(value as CapabilityName);
}

function formatCapabilityLabel(capability: CapabilityName) {
  return capabilityLabels[capability];
}

function getSummaryState(preview: DesktopCommandPreview): CapabilityState {
  if (!preview.allowed) {
    return "blocked";
  }

  if (preview.requiresApproval) {
    return "approval";
  }

  return "attached";
}

function formatPreviewState(preview: DesktopCommandPreview) {
  if (!preview.allowed) {
    return "Blocked";
  }

  if (preview.executionStatus === "execute-ready") {
    return "Execution staged";
  }

  if (preview.requiresApproval) {
    return "Approval required";
  }

  return "Preview ready";
}
