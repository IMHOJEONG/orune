# Execute Runtime

Orune execute runtime is the boundary after command preview and approval.

The runtime must never reinterpret a user instruction as permission. It can only execute a command that already passed preview policy, preview registry validation, and required approval gates.

## Current State

Current desktop execution has two native boundaries:

```text
preview_command
-> preview registry record
-> approve_command_preview when required
-> execute_command(previewId, instruction)
-> registry validation
-> executionStatus = execute-ready
-> audit event
```

`execute_command` is still staging only.

The native runtime also has a production execution path:

```text
preview registry gate
-> run_command_execution(previewId, instruction, idempotencyKey)
-> sanitized execution request
-> real or fake command adapter
-> sanitized execution result + audit metadata
```

Real adapters are wired one command at a time. The remaining fake adapters do not touch the OS; they prove approval-gate ordering, one-shot preview consumption, idempotency-key retry behavior, adapter allowlisting, and sanitized failure metadata before their real adapters are wired.

## Shared Result Contract

`@orune/shared` defines the common execution result vocabulary.

Execution modes:

- `dry-run`: harness or preview-only execution review
- `production`: a future adapter-backed runtime path

Execution phases:

- `dry-run-review`: harness executor decides whether a command would execute, require approval, or stay blocked
- `approval-gate`: preview registry validates preview id, expiry, blocked state, approval state, and instruction match
- `runtime-adapter`: future OS/provider adapter performs a bounded primitive after all gates pass

The harness dry-run executor now emits:

```json
{
  "mode": "dry-run",
  "phase": "dry-run-review"
}
```

Production execution must use the same shape with `mode: "production"` and the correct phase.

Production execution also needs an `actualStatus` once an adapter is called:

- `executed`
- `failed`
- `cancelled`
- `skipped`
- `adapter-unavailable`

Dry-run results do not set `actualStatus`; they only report what would happen.

## Runtime Boundary

Production runtime input must be derived from a validated preview record, not from a fresh AI plan.

Required inputs:

- `previewId`
- exact instruction string used in the preview
- instruction hash
- command type
- risk
- approval state
- approval token when one is introduced
- idempotency key
- expiry state
- sanitized context or target reference needed by the adapter

The runtime must reject:

- unknown preview id
- expired preview
- blocked preview
- instruction mismatch
- approval-required command without approval
- file-write or external-write command without explicit approval
- external-write command without provider/action scope or payload preview
- missing capability
- file target outside allowed scope
- screenshot command without user-selected screenshot reference
- replayed production execution for a consumed preview
- mismatched or reused idempotency key that would duplicate an OS effect

## Stage vs Run

Current `execute_command` means "stage execution after registry validation." It stays staging-only even though a separate fake production runtime exists.

The internal boundary is split into:

- `stage_execution`: validates preview registry gates and marks a preview as ready
- `run_command_execution`: consumes a staged/approved preview through a production adapter; commands without a real adapter may still use an explicit fake adapter while the contract is being proven

The production path is one-shot. Once a preview is consumed by `run_command_execution`, the same `previewId` cannot trigger another adapter effect with a different idempotency key. Retrying with the same idempotency key returns the prior sanitized result and does not call the adapter again. Reusing an idempotency key for a different preview is rejected before the adapter runs.

## Execution Request

Production runtime should use a structured request derived from the preview record:

```typescript
type CommandExecutionRequest = {
  mode: "production";
  previewId: string;
  instructionHash: string;
  command: CommandType;
  risk: RiskLevel;
  idempotencyKey: string;
  approvalToken?: string;
  targetRef?: {
    kind: "none" | "clipboard" | "file" | "screenshot" | "external";
    hash?: string;
  };
};
```

The request must not include raw instruction text, clipboard text, selected text, screenshot pixels, file path, file content, full context JSON, or preview reason text.

## Adapter Boundary

Adapters provide primitives only.

Allowed adapter responsibilities:

- read a selected text reference
- read or write clipboard when the gate allows it
- read a user-attached file reference inside scope
- rename or create a file inside scope after approval
- send notification after policy allows it
- call an external provider after approval and scoped capability

Forbidden adapter responsibilities:

- decide policy
- request hidden capabilities
- recapture clipboard, file, or screenshot context automatically
- execute a different command than the preview record
- store raw prompt/context/history
- bypass audit logging

Production adapter support is allowlisted separately from policy. A command can be valid in policy and still be unavailable in production if no adapter has been implemented. The runtime adapter contract includes:

- `productionSupported`
- `adapterKind`
- `effectKind`
- `runtimePhase`
- `requiresOneShotApproval`
- `requiresPayloadPreview`

`@orune/shared` exposes this as `commandAdapterContracts`. This contract is not a permission grant. It is a support matrix used by UI, tests, and native mirror code to answer:

- whether the command is only planned, fake-runtime only, or unavailable
- whether a real production adapter exists, and whether it is `context-capture` or `runtime-adapter`
- whether the fake production runtime may exercise the command without touching the OS
- whether the adapter needs one-shot approval semantics
- whether the adapter needs an explicit user-selected target reference
- whether the adapter needs a user-visible payload preview before a real OS/provider write

Native adapter definitions live in `apps/desktop/src-tauri/src/os/mod.rs`.

Current definition status:

- `summarize_selected_text`: production `macos-selected-text` context capture
- `analyze_user_selected_screenshot`: production `macos-screenshot` context capture
- `read_clipboard`: production `macos-clipboard` context capture
- `copy_to_clipboard`: production `macos-clipboard` runtime adapter
- `rename_file`: fake `macos-file` runtime adapter
- `create_file`: fake `macos-file` runtime adapter
- `send_notification`: production `macos-notification` runtime adapter
- `send_external_message`: unavailable `provider-external` runtime adapter

`send_external_message` preview policy now requires `external.write`, a matching provider/action `externalScopes` entry, a visible payload preview, and approval. It still stays `adapter-unavailable` in production runtime until provider adapters and revocation rules exist.

`send_notification` sends a fixed Orune completion notification and does not pass raw instruction text, selected text, clipboard text, file path, screenshot pixels, context JSON, or preview reason text to the OS adapter.

## Clipboard Adapter Decision

Clipboard read and clipboard write have different boundaries.

`read_clipboard` is a production context-capture adapter, not a production runtime adapter. The desktop UI may attach a short clipboard preview only from an explicit `Clipboard` action. Runtime adapters must not silently recapture clipboard content after preview, approval, or execution.

`copy_to_clipboard` now has a production adapter. A visible payload preview is required before policy allows the preview, and the serialized production execution request carries only sanitized payload metadata: kind, opaque handle, hash, and byte length. Raw payload text is held only in a native in-memory payload store keyed by the handle. Immediately before `pbcopy`, the runtime verifies handle, kind, hash, and UTF-8 byte length; mismatch or missing payload fails before the OS adapter is called.

Browser development fallback follows the same payload boundary. It keeps the user-confirmed result payload in a module-local transient store keyed by preview id, calls `navigator.clipboard.writeText` only after the preview gate succeeds, and reports completion only after the browser clipboard write resolves. If the browser Clipboard API is unavailable or fails, the UI must show a failure reason instead of `Result copy completed`.

Manual browser testing should prefer `http://localhost:1420/` over `http://127.0.0.1:1420/` when verifying clipboard write. Some browser permission stores treat these origins separately, so clipboard write may work on `localhost` after allow-listing while still failing on `127.0.0.1`.

Safe production criteria for clipboard write:

- explicit user command and preview record
- `clipboard.write` capability present at preview time
- user-visible payload preview before execution
- `payloadRef` metadata with handle/hash/length rather than raw text
- browser fallback uses transient preview-id payload storage and must not put raw payload in the preview record
- one-shot preview consumption and idempotency retry semantics
- no automatic clipboard read as part of write execution
- audit metadata limited to command, risk, preview id, phase, detail code, target ref, and payload hash/length

Safe production criteria for clipboard read:

- explicit user action before capture
- short preview only, not full raw clipboard persistence
- `clipboard.read` capability only
- no `clipboard.write`, file, screenshot, or external capability grant
- runtime execution allowlist still excludes `read_clipboard`
- audit/history/execution request do not store raw clipboard content

## Selected Text Adapter Decision

`summarize_selected_text` now has a production context-capture adapter, not a production runtime adapter.

The desktop UI calls native `capture_selected_text` only from the explicit `Selection` action. The default `capture_context` command remains manual and does not auto-capture selected text, clipboard content, files, or screenshot pixels. On macOS the adapter snapshots the current clipboard, sends `Command+C` through System Events, reads a short text preview through `pbpaste`, and restores the previous clipboard.

Safe production criteria for selected text capture:

- explicit user action before capture
- no automatic capture from shortcut open, preview render, approval, or execution
- short preview only, not full raw text persistence
- no `clipboard.write`, file, screenshot, or external capability grant
- runtime execution allowlist still excludes `summarize_selected_text`
- audit/history/execution request do not store raw selected text

## Screenshot Adapter Decision

`analyze_user_selected_screenshot` now has a production context-capture adapter, not a production runtime adapter.

The desktop UI calls native `capture_screenshot_reference` only from the explicit `Screenshot` action. The default `capture_context` command, shortcut open, preview render, approval, and execution paths do not capture screenshots. On macOS the adapter invokes `screencapture -i -x` so the user selects the capture area through the OS. The temporary image is read only to compute sanitized metadata, then deleted.

Safe production criteria for screenshot capture:

- explicit user action before capture
- user-selected OS capture flow
- `screenshotSelected=true` only after successful capture
- sanitized `screenshotCapture.captured/hash/byteLength` metadata only
- no screenshot pixels or temp path in context, audit, history, harness log, or execution request
- runtime execution allowlist still excludes `analyze_user_selected_screenshot`

## Failure Policy

Production runtime failure must be non-destructive by default.

Rules:

- Failed adapter calls return structured failure metadata.
- Failure audit events store command, risk, preview id, phase, and bounded detail code.
- Failure audit events do not store raw file paths, clipboard content, selected text, screenshot pixels, prompt text, response text, or preview reason text.
- Adapter failure must not mutate preview approval state into success.

## Test Strategy

Required before wiring production adapters:

- shared schema includes execution mode and phase
- shared schema includes execution request and production actual status
- harness dry-run emits `mode: "dry-run"` and `phase: "dry-run-review"`
- native `execute_command` continues to reject unknown, expired, blocked, unapproved, and mismatched previews
- production adapter tests use a fake adapter and prove it is called only after approval-gate success
- blocked preview never reaches a production adapter
- file-write/external-write never reaches a production adapter without approval
- consumed previews cannot trigger a second adapter call
- repeated idempotency key returns the same sanitized result without repeating the effect
- unsupported production command returns `adapter-unavailable`
- adapter failure emits failed audit metadata without raw context

## Implemented Fake Runtime Checks

Native tests now cover:

- fake adapter runs only after approval gate succeeds
- blocked and unapproved previews never call the fake adapter
- consumed preview cannot repeat an adapter effect
- same idempotency key retry returns the prior sanitized result
- reused idempotency key for another preview is rejected before adapter execution
- unsupported production command returns `adapter-unavailable`
- external-write remains `adapter-unavailable` after approval until provider adapters and revocation rules exist
- external-write preview policy blocks missing provider/action scope and missing payload preview
- adapter failure result/audit metadata exclude raw instruction, file path, context, or reason text

## Next Implementation Step

Implement real OS adapters against the definition catalog one at a time.

The next real adapters should be attached one at a time:

- external-write adapter only after provider-specific adapter and revocation policy exists
