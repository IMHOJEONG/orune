# Local History

Orune local history is the persistent counterpart to the current session audit log.

The first rule is that persistence must be narrower than the live preview surface. A user may see rich preview context during an active command, but persistent history stores only sanitized metadata needed for accountability, debugging, and user review.

## Boundary

### Session Audit Log

The session audit log is in-memory and UI-facing.

It may show recent event detail such as `ready`, `approval required`, or `clipboard preview`, but it must not store clipboard text, selected text, screenshot pixels, file contents, prompt bodies, model responses, or preview reason text.

Current implementation:

- TypeScript: `apps/desktop/src/lib/audit-log.ts`
- UI: `apps/desktop/src/features/history/HistoryPanel.tsx`
- Result storage policy: `apps/desktop/src/lib/local-history-policy.ts`

### Persistent Local History

Persistent local history is SQLite-backed metadata.

It stores:

- event id
- event name
- status
- occurrence time
- command
- risk
- preview id
- bounded detail code
- optional target reference kind
- optional target reference hash
- retention deadline

It does not store:

- command instruction
- prompt or response text
- preview reason text
- clipboard text or preview
- selected text
- screenshot pixels
- file path
- file content
- full context JSON

Native schema source:

- `apps/desktop/src-tauri/src/storage/mod.rs`

## Schema V1

Schema version `1` creates:

- `schema_migrations`
- `local_history_events`
- indexes for occurrence time and retention cleanup

The history event table is intentionally metadata-only. `target_ref_hash` may be used later when a user needs stable correlation without storing a raw path, URL, provider payload, or document title.

## Retention

Default retention is `30` days.

Each row has `retention_until_ms`. Cleanup should hard-delete expired rows. The app should not keep a soft-deleted copy of sensitive-adjacent metadata unless a later feature explicitly introduces a user-visible trash/recovery policy.

Retention changes apply to future rows first. A separate migration or maintenance command may shorten existing row retention if the user requests it.

## Result Storage Policy

The desktop History UI exposes the local history policy before SQLite persistence is wired into the app.

Current default:

- active result storage mode: `metadata-only`
- raw result text: unavailable
- retention: `30` days
- export: sanitized allowlist
- delete: hard delete, counts only

This UI is intentionally a policy surface, not a hidden persistence toggle. Until an explicit encrypted opt-in design exists, generated result bodies stay ephemeral and must not be written to local history.

The TypeScript policy helper currently returns `false` for raw result persistence even if a hypothetical caller constructs a raw-result policy object. A future encrypted opt-in mode must introduce a new reviewed policy version instead of flipping the current helper open.

## Export

Export is allowed only from the explicit allowlist in native storage:

- `LOCAL_HISTORY_EXPORT_COLUMNS`

Export must not include raw paths, clipboard text, selected text, screenshot pixels, prompt text, response text, preview reason text, or serialized context snapshots.

The desktop TypeScript policy mirrors the native export and forbidden column arrays. Tests parse `apps/desktop/src-tauri/src/storage/mod.rs` and fail if the UI policy drifts from:

- `LOCAL_HISTORY_EXPORT_COLUMNS`
- `LOCAL_HISTORY_FORBIDDEN_COLUMNS`

If a future export needs richer detail, add a new sanitized column and test it against `LOCAL_HISTORY_FORBIDDEN_COLUMNS`.

## Delete

Delete is a hard delete.

Required commands before wiring UI:

- delete one event by id
- delete a time range
- delete all local history
- delete expired rows

Delete commands should return counts, not deleted row bodies.

The desktop policy exposes delete as `hard-delete` with `counts-only` return semantics. UI and contract tests must not introduce a path where delete returns row bodies, raw result text, context JSON, or source content.

## Migration Strategy

Migrations are versioned and append-only.

Rules:

- Never edit a migration that has shipped.
- Add a new migration for schema changes.
- Every migration must be idempotent where practical.
- Every new column must be classified as sanitized metadata or rejected.
- Export allowlist must be updated only when tests prove the column is safe.

## Test Strategy

Required tests:

- schema version and migration list are stable
- migration SQL creates `local_history_events`
- schema excludes forbidden raw context columns
- export allowlist is backed by schema columns
- export allowlist excludes forbidden raw context columns
- desktop policy UI shows `metadata-only` as active and raw result storage as unavailable
- desktop policy mirrors native export/forbidden columns
- desktop policy keeps raw result fields excluded from export and delete row bodies unavailable
- future SQLite integration tests run migrations from an empty database
- future migration tests upgrade from each supported previous schema version

## Open Follow-Up

The current UI derives blocked reason detail by parsing `preview.reason`. Before storing persistent blocked reason categories, promote this into a generated `blockedReasonCode` contract shared by TypeScript, Rust, and export policy.
