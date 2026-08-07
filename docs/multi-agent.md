# Multi-agent Programming

Orune should support multiple specialized agents, but it should not let agents bypass policy.

Multi-agent programming in Orune means agents collaborate to produce and review commands through typed boundaries. Production execution goes through the Command Runtime and Policy Engine gates; harness execution stays dry-run only.

## Roles

| Role | Responsibility |
|---|---|
| Planner | Converts user intent and Moment into a command proposal |
| Policy Reviewer | Checks Scope, risk, approval needs, and blocked actions |
| Harness Executor | Produces dry-run review status without touching OS/provider/context-capture adapters |
| Production Executor | Runs only approved runtime-adapter commands through Command Runtime |
| Observer | Records results, failures, and audit events |

## Flow

```text
Moment
-> Planner
-> Policy Reviewer
-> Preview
-> User approval when required
-> Executor
-> Observer
-> Audit Log
```

## Guardrails

- Agents never receive raw OS privileges.
- Agents communicate through typed messages.
- Planner output must be schema-validated.
- Harness Executor may inspect blocked or approval-required previews, but only to return dry-run status.
- Production Executor only accepts approved previews through `previewId`, idempotency, and adapter allowlist gates.
- Observer records metadata without storing sensitive content by default.

## Initial Implementation

The TypeScript agent contracts live in [packages/agents](../packages/agents).

The production TypeScript command preview path lives in [packages/command-preview](../packages/command-preview). The harness Planner and Policy Reviewer call this package through compatibility re-exports, so scenario failures catch regressions in the shared preview logic.

The Rust placeholder crate lives in [crates/orune-agents](../crates/orune-agents).

The first desktop integration should use agents for preview only. Real OS execution comes after harness scenarios and policy checks are stable.

## Current Runtime Status

현재 멀티 에이전트는 실제 병렬 에이전트 런타임이 아닙니다.

첫 도입 단계에서는 [packages/harness](../packages/harness) 안에서 각 역할이 `AgentRunner` 단위로 분리되어 있고, `MessageQueue`를 통해 inbox/outbox 메시지를 주고받습니다.

```text
harness -> Planner: scenario.received
Planner -> Policy Reviewer: command.proposed
Policy Reviewer -> Executor: policy.reviewed
Executor -> Observer: execution.dry-run
Observer -> harness: scenario.observed
```

목적은 에이전트를 많이 띄우는 것이 아니라, 역할별 책임과 정책 우회 방지를 먼저 검증하는 것입니다.

실행:

```bash
bun run harness
```

동작 기록:

```text
packages/harness/harness-runs/latest.json
```

이 로그에는 각 role의 `input`, `output`, `timestamp`, `sequence`, `action`, `note`와 전체 message flow가 저장됩니다.

Harness Executor는 현재 실제 OS 실행을 하지 않고 `dry-run` review만 수행합니다.

이 단계는 runtime-adapter 호출이 아닙니다. Clipboard read, selected text capture, screenshot reference, dragged file reference 같은 native context-capture adapter는 사용자의 명시 attach 액션에만 연결됩니다. Harness Executor의 `would-execute`는 그런 capture나 production effect가 일어났다는 뜻이 아닙니다.

Planner output is runtime-validated before it is sent to Policy Reviewer.

Policy Reviewer re-validates command proposal shape, then checks command risk, capabilities, and file Scope.

Harness file Scope rejects path traversal before wildcard Scope matching.

실행 상태는 다음 중 하나입니다.

| Status | Meaning |
|---|---|
| would-execute | 하네스 리뷰상 승인 없이 진행 가능하지만 실제 adapter는 호출하지 않음 |
| needs-approval | 실행 전 사용자 승인이 필요한 명령 |
| blocked | 정책상 실행 불가 |

## Current Queue Model

현재 큐 모델은 in-memory입니다.

```text
MessageQueue.publish(message)
-> AgentRunner pulls inbox by role, type, and correlationId
-> AgentRunner returns outbox
-> MessageQueue.publishMany(outbox)
-> harness consumes final observer message
```

각 scenario가 끝날 때 `pendingMessages`가 0이어야 합니다.

현재 구현:

- [queue.ts](../packages/harness/src/agents/queue.ts)
- [runtime.ts](../packages/harness/src/agents/runtime.ts)

## Development Use

멀티 에이전트 작업 방식은 구현 런타임뿐 아니라 개발 절차에도 적용합니다.

메인 에이전트는 구현 책임을 유지하고, 하위 에이전트는 좁은 범위의 검토와 검증을 맡습니다.

기본 흐름은 [development-workflow.md](./development-workflow.md)를 따릅니다.

```text
Main agent implements scoped change
-> Sub-agent reviews current files or isolated slice
-> Main agent verifies findings locally
-> Tests and harness run before completion
```

하위 에이전트 검토는 `bun run check`나 `bun run harness`를 대체하지 않습니다. 특히 policy, command preview, approval, execution, Scope, capability, shortcut, native adapter 변경은 테스트 코드 검증과 하네스 검증을 항상 함께 통과해야 합니다.
