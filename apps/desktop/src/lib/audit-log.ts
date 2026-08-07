import type { CommandPreviewRecord, RiskLevel } from "@orune/shared";

export type AuditEventName =
  | "shortcut.open"
  | "context.attach"
  | "context.clear"
  | "command.preview"
  | "command.blocked"
  | "command.approve"
  | "command.execute"
  | "command.result";

export type AuditEventStatus =
  | "opened"
  | "attached"
  | "cleared"
  | "previewed"
  | "blocked"
  | "approved"
  | "staged"
  | "generated"
  | "failed";

export type AuditLogEvent = {
  id: string;
  name: AuditEventName;
  status: AuditEventStatus;
  occurredAt: string;
  command?: string;
  risk?: RiskLevel;
  previewId?: string;
  detail?: string;
};

const maxEvents = 20;
let sequence = 0;
let events: AuditLogEvent[] = [];
const listeners = new Set<() => void>();

export function recordAuditEvent(
  event: Omit<AuditLogEvent, "id" | "occurredAt">,
) {
  const nextEvent: AuditLogEvent = {
    ...event,
    id: `audit-${Date.now()}-${sequence++}`,
    occurredAt: new Date().toISOString(),
  };

  events = [nextEvent, ...events].slice(0, maxEvents);
  emitChange();

  return nextEvent;
}

export function recordPreviewAuditEvent(preview: CommandPreviewRecord) {
  return recordAuditEvent({
    name: preview.allowed ? "command.preview" : "command.blocked",
    status: preview.allowed ? "previewed" : "blocked",
    command: preview.command,
    risk: preview.risk,
    previewId: preview.previewId,
    detail: preview.requiresApproval ? "approval required" : "ready",
  });
}

export function subscribeAuditLog(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getAuditLogSnapshot() {
  return events;
}

export function resetAuditLog() {
  events = [];
  sequence = 0;
  emitChange();
}

function emitChange() {
  for (const listener of listeners) {
    listener();
  }
}
