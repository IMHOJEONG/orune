# Execute Runtime

Orune execute runtime is the boundary after command preview and approval.

The runtime must never reinterpret a user instruction as permission. It can only execute a command that already passed preview policy, preview registry validation, and required approval gates.

## Current State

Current desktop execution is staging only.

```text
preview_command
-> preview registry record
-> approve_command_preview when required
-> execute_command(previewId, instruction)
-> registry validation
-> executionStatus = execute-ready
-> audit event
```

No production OS adapter is called yet.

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
- missing capability
- file target outside allowed scope
- screenshot command without user-selected screenshot reference
- replayed production execution for a consumed preview
- mismatched or reused idempotency key that would duplicate an OS effect

## Stage vs Run

Current `execute_command` means "stage execution after registry validation." It must stay staging-only until a production runtime module exists.

Before real OS effects are wired, split the internal boundary into:

- `stage_execution`: validates preview registry gates and marks a preview as ready
- `run_execution`: consumes a staged/approved preview through a runtime adapter

The production path must be one-shot. Once a preview is consumed by `run_execution`, the same `previewId` cannot trigger another OS effect. Retrying with the same idempotency key may return the prior sanitized result, but must not call the adapter again.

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

Production adapter support must be allowlisted separately from policy. A command can be valid in policy and still be unavailable in production if no adapter has been implemented. The future runtime adapter contract should include:

- `productionSupported`
- `adapterKind`
- `effectKind`
- `requiresOneShotApproval`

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

## Next Implementation Step

Add a native execution runtime module with a fake production adapter first.

The fake adapter should not touch the OS. It should prove the call order:

```text
preview registry gate
-> runtime request
-> fake adapter
-> sanitized audit result
```

Only after that should individual OS adapters be wired.
