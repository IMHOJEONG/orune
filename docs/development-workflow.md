# Development Workflow

Orune development should use harness engineering and multi-agent review as the default way of working.

The goal is not to move fast around the safety model. The goal is to make every meaningful change pass through the safety model.

For the operational checklist used before, during, and after each task, see [checkpoint](../checkpoint).

## Required Flow

```text
Implement scoped change
-> Run local tests
-> Run harness
-> Ask a sub-agent to review or verify the change
-> Fix findings
-> Re-run tests and harness
-> Commit
```

## Non-negotiables

- Every behavior change must have a relevant test, harness scenario, or explicit reason why neither applies yet.
- Every command that can read, write, send, approve, execute, or touch OS state must be checked against the harness model.
- Every change to command preview, approval, execution, policy, capabilities, file Scope, shortcuts, or agent messages must run `bun run check`.
- Every change that can affect scenario behavior must run `bun run harness`.
- A sub-agent review is required before considering safety-sensitive work complete.
- Sub-agent output is advisory, not authoritative. The main agent must verify findings against the actual filesystem before accepting or rejecting them.
- Generated logs and local artifacts must not be committed unless they are intentional fixtures.

## Safety-sensitive Work

Treat these areas as safety-sensitive:

- Command preview and command classification
- Policy, risk, approval, capability, and file Scope logic
- Clipboard, file, screenshot, notification, external write, and OS adapter behavior
- Global shortcut entry points into Command Palette
- Preview ID, approval state, execution state, and audit/history behavior
- Multi-agent message routing, queue behavior, retry behavior, and pending message handling
- Tauri commands and native adapters

Safety-sensitive work must include both implementation checks and adversarial checks. Examples:

- Missing capability should block.
- Out-of-scope file access should block.
- Path traversal should block.
- Same-prefix sibling paths should block.
- Blocked commands should not expose execute or approve actions.
- Approval-required commands should not execute without approval.
- Preview and execution state must not be inferred from stale instruction text alone.

## Required Commands

Run this before finalizing any meaningful change:

```bash
bun run check
```

Run this when command preview, policy, agent routing, approval, execution, or safety behavior changes:

```bash
bun run harness
```

For UI changes, also run:

```bash
bun run --cwd apps/desktop build
```

For native Rust changes, `bun run check` already includes `cargo check --workspace` and `cargo test --workspace`. Run narrower Rust commands only while iterating.

## Sub-agent Review

Use sub-agents for bounded review or verification work, not as a substitute for the main implementation owner.

Good sub-agent tasks:

- Verify current files only and report blockers.
- Review a specific safety boundary.
- Check docs against current implementation.
- Implement a small, isolated UI slice with a clear write scope.
- Cross-check harness scenarios against recent behavior changes.

Bad sub-agent tasks:

- Broad, ambiguous ownership of the whole system.
- Overlapping edits in the same files without coordination.
- Safety decisions that the main agent accepts without local verification.
- Replacing `bun run check` or `bun run harness`.

When a sub-agent reports findings:

```text
Read current files
-> Reproduce or inspect the finding
-> Patch if valid
-> Explain if stale or invalid
-> Re-run required checks
```

## Completion Standard

A task is complete only when:

- The requested behavior is implemented or explicitly deferred.
- Required tests pass.
- Required harness scenarios pass.
- Sub-agent review has no unresolved blocker, or every blocker is addressed with a documented reason.
- Docs are updated when the workflow, architecture, harness, safety policy, or user-facing behavior changes.

## Commit Guidance

Prefer small commits grouped by boundary:

- Scaffold and docs
- Harness or policy behavior
- Command preview behavior
- Desktop UI behavior
- Native Tauri behavior
- Shortcut behavior

Avoid mixing unrelated safety, UI, native, and documentation changes unless the change is intentionally cross-cutting.
