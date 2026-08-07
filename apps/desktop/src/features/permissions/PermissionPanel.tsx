import {
  capabilityNames,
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
  if (!preview) {
    return [];
  }

  switch (preview.command) {
    case "read_clipboard":
      return ["clipboard.read"];
    case "copy_to_clipboard":
      return ["clipboard.write"];
    case "read_dragged_file":
      return ["file.read"];
    case "rename_file":
    case "create_file":
      return ["file.write"];
    case "analyze_user_selected_screenshot":
      return ["screen.capture.user-selected"];
    case "send_notification":
      return ["notification.send"];
    case "send_external_message":
      return ["external.write"];
    default:
      return [];
  }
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
