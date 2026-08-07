# Harness Engineering

Orune should not connect powerful AI decisions directly to OS execution.

Harness engineering is the layer that lets us test command generation, policy checks, agent coordination, and failure behavior before real user data or real operating system state is touched.

## Purpose

The harness exists to answer:

- Did the AI produce a valid command?
- Did Policy Engine classify the risk correctly?
- Did the command require approval when it should?
- Did the multi-agent flow preserve the user's Scope?
- Did the Harness Executor avoid marking anything executable outside the dry-run allow rules?

## Initial Harness

The first harness is a Bun-powered scenario runner in [packages/harness](../packages/harness).

The command preview logic under test lives in [packages/command-preview](../packages/command-preview). Harness-local `planner.ts` and `policy.ts` are compatibility re-exports, so scenarios exercise the same TypeScript production preview path instead of a separate copy.

For the first adoption checklist and implementation standard, see [harness-first-adoption.md](./harness-first-adoption.md).

Current implementation:

```text
packages/harness/src/
├── agents/
│   ├── message.ts                 # typed message factory
│   ├── planner-agent.ts           # Planner runner
│   ├── policy-reviewer-agent.ts   # Policy Reviewer runner
│   ├── executor-agent.ts          # dry-run Executor runner
│   ├── observer-agent.ts          # Observer runner
│   ├── queue.ts                   # in-memory MessageQueue
│   └── runtime.ts                 # inbox/outbox orchestration
├── failure.ts                     # scenario-level runtime failure result
├── index.ts                       # entrypoint
├── scenarios.ts                   # static first-adoption scenarios
├── planner.ts                     # re-export from @orune/command-preview
├── policy.ts                      # re-export from @orune/command-preview
├── runner.ts                      # scenario entrypoint
├── reporter.ts                    # human-readable report and JSON log
├── types.ts                       # harness contracts
└── validation.ts                  # runtime command proposal validation
```

Run:

```bash
bun run harness
```

Run logs:

```text
packages/harness/harness-runs/latest.json
```

The log contains each simulated agent step:

```text
harness -> Planner: scenario.received
Planner -> Policy Reviewer: command.proposed
Policy Reviewer -> Executor: policy.reviewed
Executor -> Observer: execution.dry-run
Observer -> harness: scenario.observed
```

Each scenario must finish with no pending messages.

It starts with static scenarios:

```text
instruction
-> expected risk level
-> expected approval requirement
-> expected command shape
```

The TypeScript production preview path is connected through `@orune/command-preview`. The Tauri `preview_command` adapter now returns the same structured `CommandPreview` shape for the desktop UI and has native parity tests for representative command/risk cases. Native context capture has a safe `ContextSnapshot` contract and policy tests, while deeper OS adapters and Rust/TypeScript policy unification remain future work.

The Harness Executor does not call OS, provider, context-capture, or production runtime adapters. It consumes the reviewed preview and produces only dry-run review statuses:

- `would-execute`: the command would be eligible to continue in this harness scenario, but no effect is performed.
- `needs-approval`: the command requires user approval before any production executor could run it.
- `blocked`: the command must not be executed.

This is separate from the desktop production runtime. Production execution is gated by `previewId`, approval state, idempotency key, adapter allowlist, and sanitized adapter metadata. Context-capture adapters such as clipboard read, selected text capture, screenshot reference, and dragged file reference are explicit user-attach actions, not dry-run execution effects.

## Scenario Types

Current coverage: 21 scenarios

These labels describe preview-policy and `ContextSnapshot` scenarios. They do not mean the harness reads the real clipboard, captures pixels, accesses files, or calls production runtime adapters.

- Text transform with no external data
- Clipboard read
- Clipboard write
- Clipboard write blocked without capability
- User-selected screenshot
- Non-user-selected screenshot block
- Dragged file read
- Out-of-scope file read block
- Path traversal file read block
- Same-prefix sibling path block
- File rename proposal
- File creation proposal
- Notification preview
- External message draft
- External message blocked without provider scope
- External message blocked without capability
- Upload classified as external-write instead of file-read fallback
- Blocked admin/system action
- Unsupported destructive intent block
- Unsupported file move intent block

Implemented runner checks:

- Message routing by recipient, type, and correlationId
- Duplicate message ID rejection
- Pending message failure detection
- Agent retry with final failure context
- Scenario-level failure isolation

Planned expansion:

- Multi-file operations
- Rust/TypeScript policy unification
- Persistent local history backed by the retention/export/delete policy
- Provider-specific `external-write` scopes and adapters

## Rule

Every command that can modify user data must have a harness scenario before it ships.

For day-to-day development, follow [development-workflow.md](./development-workflow.md): safety-sensitive work must run the relevant tests, run the harness, and receive sub-agent review before it is considered complete.
