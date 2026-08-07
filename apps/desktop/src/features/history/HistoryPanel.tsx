import { useSyncExternalStore } from "react";
import {
  getAuditLogSnapshot,
  subscribeAuditLog,
  type AuditLogEvent,
} from "../../lib/audit-log";
import {
  defaultLocalHistoryPolicy,
  getActiveResultStorageOption,
} from "../../lib/local-history-policy";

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
      <LocalHistoryPolicyPanel />
    </section>
  );
}

function LocalHistoryPolicyPanel() {
  const activeOption = getActiveResultStorageOption(defaultLocalHistoryPolicy);

  return (
    <section className="local-history-policy" aria-label="Local history policy">
      <div className="policy-heading">
        <h3>Local History</h3>
        <span>{defaultLocalHistoryPolicy.persistenceState}</span>
      </div>
      <fieldset>
        <legend>Result storage</legend>
        {defaultLocalHistoryPolicy.resultStorageOptions.map((option) => (
          <label
            key={option.id}
            className={`policy-option ${option.enabled ? "" : "is-disabled"}`}
          >
            <input
              type="radio"
              name="result-storage-policy"
              value={option.id}
              checked={
                option.id === defaultLocalHistoryPolicy.activeResultStorageMode
              }
              disabled={!option.enabled}
              readOnly
            />
            <span>
              <strong>{option.label}</strong>
              <small>{option.description}</small>
            </span>
          </label>
        ))}
      </fieldset>
      <dl className="policy-facts">
        <div>
          <dt>Active</dt>
          <dd>{activeOption?.label ?? "Metadata only"}</dd>
        </div>
        <div>
          <dt>Retention</dt>
          <dd>{defaultLocalHistoryPolicy.retentionDays} days</dd>
        </div>
        <div>
          <dt>Export</dt>
          <dd>Sanitized allowlist</dd>
        </div>
        <div>
          <dt>Delete</dt>
          <dd>Hard delete</dd>
        </div>
      </dl>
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
