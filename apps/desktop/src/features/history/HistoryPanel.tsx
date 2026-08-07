import { useSyncExternalStore } from "react";
import {
  getAuditLogSnapshot,
  subscribeAuditLog,
  type AuditLogEvent,
} from "../../lib/audit-log";

export function HistoryPanel() {
  const events = useSyncExternalStore(
    subscribeAuditLog,
    getAuditLogSnapshot,
    getAuditLogSnapshot,
  );

  return (
    <section className="panel history-panel">
      <h2>Audit</h2>
      {events.length ? (
        <ol className="audit-list">
          {events.slice(0, 8).map((event) => (
            <li key={event.id} className={`audit-item audit-${event.status}`}>
              <div>
                <span className="audit-name">{formatEventName(event)}</span>
                <span className="audit-detail">{formatEventDetail(event)}</span>
              </div>
              <time dateTime={event.occurredAt}>
                {formatEventTime(event.occurredAt)}
              </time>
            </li>
          ))}
        </ol>
      ) : (
        <p className="muted">No audit events yet.</p>
      )}
    </section>
  );
}

function formatEventName(event: AuditLogEvent) {
  if (event.command) {
    return event.command;
  }

  return event.name;
}

function formatEventDetail(event: AuditLogEvent) {
  return [event.status, event.risk, event.detail].filter(Boolean).join(" · ");
}

function formatEventTime(value: string) {
  return new Intl.DateTimeFormat(undefined, {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).format(new Date(value));
}
