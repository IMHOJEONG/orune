# Architecture

## Overview

Orune은 모든 권한을 가진 거대한 에이전트가 아닙니다.

목표 구조는 **안전한 로컬 자동화 런타임 + AI 인터페이스**입니다.

```text
Desktop UI
-> Orune Core
-> Context Engine
-> AI Planner
-> Command Runtime
-> Policy Engine
-> Harness Runtime
-> Agent Runtime
-> OS Adapter / Integration Hub
-> Local Storage / Secure Vault
```

## Recommended Stack

```text
Tauri 2
Rust
React
TypeScript
Bun workspace
Vite
SQLite + SQLx
Tokio
Zustand
TanStack Query
Tauri commands/events
OS Keychain / Credential Manager
```

## Runtime Axes

Orune has three runtime axes.

| Axis            | Purpose                                                               |
| --------------- | --------------------------------------------------------------------- |
| Desktop Runtime | User-facing Tauri app and OS adapter                                  |
| Harness Runtime | Scenario-based command, policy, and agent validation                  |
| Agent Runtime   | Typed collaboration between planner, reviewer, executor, and observer |

The Harness Runtime should validate behavior before Desktop Runtime receives powerful OS integrations.

The Agent Runtime should never bypass Policy Engine.

## Layer Responsibilities

### Desktop UI

사용자가 직접 보는 계층입니다.

- Command Palette
- Overlay window
- Tray/Menu bar
- Settings
- History
- Permission status
- Execution preview

### Orune Core

제품의 중심 로직입니다.

- Context orchestration
- Command generation flow
- Policy checks
- Workflow run coordination
- Audit logging
- Integration routing

### Context Engine

사용자가 호출한 순간의 최소 맥락만 수집합니다.

```typescript
type ContextSnapshot = {
  activeApplication?: ApplicationContext;
  selectedText?: string;
  clipboard?: ClipboardContent;
  selectedFiles?: FileReference[];
  screenshot?: ScreenshotReference;
  browser?: BrowserContext;
  userInstruction: string;
};
```

초기 원칙:

```text
사용자 호출
-> 최소 컨텍스트 수집
-> 사용 데이터 표시
-> AI 요청
-> 폐기 또는 명시적 저장
```

### AI Planner

AI는 직접 OS 권한을 갖지 않습니다.

AI는 사용자의 요청과 ContextSnapshot을 바탕으로 구조화된 제안을 생성합니다.

```json
{
  "command": "copy_to_clipboard",
  "arguments": {
    "content": "rewritten text"
  }
}
```

### Command Runtime

실제로 실행 가능한 명령만 정의합니다.

```rust
pub enum DesktopCommand {
    OpenApplication { application_id: String },
    OpenFile { path: SafePath },
    CopyToClipboard { content: String },
    CreateFile { directory: SafePath, name: String, content: Vec<u8> },
    RenameFile { source: SafePath, new_name: String },
    SendNotification { title: String, body: String },
}
```

명령 실행 흐름:

```text
LLM proposal
-> Schema validation
-> Capability check
-> Path scope check
-> Risk scoring
-> User approval when needed
-> Execution
-> Audit log
```

### Production Command Preview

실제 실행 전에 앱이 보여주는 공식 미리보기 경로입니다.

현재 TypeScript production preview는 [packages/command-preview](../packages/command-preview)에 있습니다.

```text
User instruction + Moment context
-> @orune/command-preview previewCommand
-> CommandProposal
-> Policy review
-> CommandPreview
-> Preview registry record
-> UI preview or approval flow
```

[packages/harness](../packages/harness)는 Planner와 Policy Reviewer 단계에서 이 패키지를 호출합니다. 따라서 preview command 분류, risk, capability, file Scope 규칙이 바뀌면 하네스 시나리오가 같은 경로를 검증합니다.

Tauri `preview_command`도 desktop UI가 소비하는 structured `CommandPreview` contract를 반환합니다. 현재 native adapter는 instruction과 `ContextSnapshot`을 함께 사용해 clipboard, file scope, screenshot selection, capability 조건을 검증합니다. 실제 OS adapter는 다음 단계에서 확장합니다.

현재 command/risk 정책의 기준 구현은 TypeScript `@orune/command-preview`입니다. Rust native adapter는 같은 동작을 mirror로 유지하되, 대표 정책 케이스는 [packages/shared/src/fixtures/command-preview-cases.json](../packages/shared/src/fixtures/command-preview-cases.json)에 둡니다. TypeScript command-preview 테스트, harness scenarios, Rust native parity 테스트가 이 shared fixture를 함께 읽어 command/risk/approval drift를 조기에 잡습니다.

Shared policy contract는 [packages/shared/src/contracts.ts](../packages/shared/src/contracts.ts)에 둡니다.

- `commandTypes`: UI, planner, policy가 다루는 command enum
- `riskLevels`: preview risk enum
- `capabilityNames`: context가 명시적으로 붙일 수 있는 capability enum
- `commandPolicyContracts`: command별 `risk`, `requiredCapabilities`, 기본 `requiresApproval`
- `commandAdapterContracts`: command별 `adapterKind`, `effectKind`, `runtimePhase`, 지원 상태와 payload/approval 요구사항
- `commandRiskLevels`, `commandRequiredCapabilities`: policy/UI 소비를 위한 derived map

`@orune/command-preview`는 `getCommandPolicyContract(command)`로 risk와 기본 approval requirement를 읽고, `commandRequiredCapabilities`로 missing capability를 계산합니다. 단, 이 shared contract는 최소 capability requirement만 표현합니다. file command의 `allowedFileScopes`, path traversal/same-prefix 방어, screenshot의 `screenshotSelected` 같은 조건은 여전히 Policy Engine의 별도 검증입니다.

Contract schema는 [packages/shared/src/generated/command-preview.schema.json](../packages/shared/src/generated/command-preview.schema.json)에서 생성물로 관리합니다. 생성기는 shared literal contract constants를 읽어 schema enum, object shape, `CommandPolicyContract`, `CommandAdapterContract`, `CommandRiskContract`, `CommandCapabilityContract`를 만들고, `bun run --cwd packages/shared schema:check`가 생성물 drift를 차단합니다. Root `bun run check`는 shared schema check와 fixture validation을 먼저 실행합니다.

Rust native mirror는 [apps/desktop/src-tauri/src/commands/mod.rs](../apps/desktop/src-tauri/src/commands/mod.rs)의 `command_contract`로 같은 command policy를 mirror합니다. Native test는 generated schema의 `CommandPolicyContract` command별 `const` 값을 읽어 Rust mirror의 risk, required capabilities, approval requirement와 직접 비교합니다. OS adapter catalog test는 generated `CommandAdapterContract`의 `runtimePhase`까지 비교해 context-capture adapter가 runtime-adapter로 오해되는 drift를 잡습니다.

### Native Context Capture

P2의 첫 단계는 실제 OS 권한을 열기 전에 context contract와 policy 연결을 고정하는 것입니다.

Native `capture_context`는 `selectedText`, `clipboardPreview`, `selectedFiles`, `activeApplication`, `screenshotSelected`, `screenshotCapture`, `capabilities`, `allowedFileScopes`, `captureNotes` 형태의 `ContextSnapshot`을 반환합니다. 기본 snapshot은 안전한 manual snapshot이며 clipboard, screen, selected text, file content를 자동 수집하지 않습니다.

Tauri `preview_command(instruction, context?)`는 이 context를 사용해 다음을 검증합니다.

- clipboard read/write capability
- dragged file target과 allowed file scope
- user-selected screenshot 여부
- notification/external write capability

Desktop UI는 이 contract 위에서 사용자 액션 기반 context를 조금씩 붙입니다. 현재 selected text는 `Selection` 버튼을 누른 경우에만 native `capture_selected_text`로 짧은 preview를 연결하고, dropped file은 file content를 읽지 않는 reference context로 연결합니다. clipboard는 `Clipboard` 버튼을 누른 경우에만 native `capture_clipboard_preview`로 짧은 preview와 `clipboard.read` capability를 전달합니다. screenshot은 `Screenshot` 버튼을 누른 경우에만 native `capture_screenshot_reference`로 user-selected capture metadata와 `screen.capture.user-selected` capability를 전달합니다. selected text context는 write capability를 부여하지 않고, clipboard preview context는 `clipboard.write`를 부여하지 않습니다. screenshot context도 clipboard/file write capability를 부여하지 않습니다.

macOS selected text, clipboard read, screenshot adapter는 context-capture adapter입니다. 실행 runtime allowlist가 아니라 명시 UI 액션에서만 호출됩니다. Selected text는 clipboard를 snapshot한 뒤 `Command+C`로 짧은 preview를 읽고 원래 clipboard를 복원합니다. Clipboard read는 `pbpaste` 결과를 짧은 preview로만 붙이고 `clipboard.write` capability를 만들지 않습니다. Screenshot은 `screencapture -i -x`로 사용자 선택 영역을 임시 파일에 캡처한 뒤 hash/byte length만 남기고 pixels와 temp path를 삭제합니다. Clipboard write adapter는 별도 runtime adapter로 payloadRef 검증 뒤에만 실행됩니다.

### Preview Registry

Desktop UI는 `CommandPreview`를 그대로 승인 상태로 사용하지 않고, `previewId`, 생성/만료 시간, 승인 시간, 실행 준비 상태를 포함한 registry record로 승격합니다.

현재 desktop browser fallback registry는 [apps/desktop/src/lib/preview-registry.ts](../apps/desktop/src/lib/preview-registry.ts)에 있는 in-memory 구현입니다. Tauri runtime에서는 native `preview_command`, `approve_command_preview`, `execute_command`도 같은 preview record contract를 사용합니다.

```text
CommandPreview
-> create preview record
-> approve preview by previewId
-> stage execution by previewId + instruction
-> reject missing, expired, blocked, unapproved, or mismatched previews
```

`execute_command`는 아직 실제 OS 실행이 아니라 execution staging과 audit event 반환입니다. Native `execute_command`는 `previewId`와 instruction을 함께 받아, 사용자가 본 preview record와 실행 요청이 같은지 검증합니다.

별도 native `run_command_execution` 경로는 [Execute Runtime](./execute-runtime.md)의 `approval-gate -> runtime-adapter` 경계를 통과한 뒤 command별 production adapter를 호출합니다. 현재 `send_notification`과 `copy_to_clipboard`는 real adapter이고, file rename/create는 OS를 건드리지 않는 fake adapter로 approval/idempotency/audit boundary를 검증합니다.

Desktop History/Audit panel은 현재 session-local in-memory audit log를 구독합니다. `CommandPalette`는 context attach, preview, blocked preview, approval, execution staging 이벤트를 기록하고, panel은 최신 이벤트를 표시합니다. 이 로그는 원문 context를 저장하지 않고 command, risk, previewId, status 같은 metadata만 유지합니다. SQLite 기반 영속 history는 [Local History](./local-history.md)의 metadata-only schema, retention, export/delete 정책을 기준으로 확장합니다.

Shortcut entry도 같은 audit boundary를 따릅니다. Global/local shortcut은 Command Palette를 열고 focus한 뒤 `shortcut.open` metadata만 남깁니다. 이 이벤트는 capability를 만들거나 clipboard, file, selected text, screenshot context를 자동 attach하지 않습니다. Context snapshot은 이후 사용자가 `Selection`, `Clipboard`, dropped file, `Screenshot` 같은 명시 액션을 수행할 때만 생성됩니다.

Desktop PermissionPanel은 최신 `CommandPreviewRecord`와 사용자가 명시적으로 붙인 `ContextSnapshot` capability를 표시 전용으로 구독합니다. capability 목록의 source of truth는 `@orune/shared` capability contract이고, required capability는 `commandRequiredCapabilities`에서 가져옵니다. Panel은 `Attached`, `Missing`, `Approval`, `Blocked` 같은 상태를 보여주지만 capability를 켜거나 context를 자동 capture하지 않습니다. `Missing`은 policy가 요구하지만 현재 context에 없는 capability이고, `Approval`은 capability가 붙어 있어도 preview registry approval gate가 남아 있다는 뜻입니다.

### Policy Engine

권한, 위험도, 사용자 승인 필요 여부를 판단합니다.

Policy Engine은 AI 결과를 신뢰하지 않고 항상 로컬 규칙으로 검증합니다.

### OS Adapter

운영체제별 기능을 추상화합니다.

Native OS adapter command definitions are cataloged in [apps/desktop/src-tauri/src/os/mod.rs](../apps/desktop/src-tauri/src/os/mod.rs). The catalog separates context-capture adapters from runtime-adapter effects and marks each command as `planned`, `fake`, `production`, or `unavailable`.

Current runtime support is intentionally narrow: notification and clipboard write are the first real OS adapters. Clipboard write still uses a bounded completion payload, while file rename/create exercise the production execution contract through fake adapters without touching the OS. External write now has provider/action scope policy at preview time, but remains unavailable in production until provider adapters and revocation rules exist.

공통:

- Global shortcut
- Tray/Menu bar
- Notifications
- File system access
- Clipboard
- Window metadata

macOS:

- Swift / Objective-C bridge
- Accessibility API
- ScreenCaptureKit
- Keychain
- App Sandbox / notarization 검토

Windows:

- Win32 / Windows Runtime
- UI Automation
- Credential Manager / DPAPI
- Code signing 검토

### Integration Hub

외부 앱 연결은 안정성 순서로 접근합니다.

1. 공식 API
2. 브라우저 확장 프로그램
3. OS Accessibility API
4. 좌표/이미지 기반 제어

좌표/이미지 기반 제어는 핵심 기능에 사용하지 않습니다.

### Local Storage

기본 저장소는 SQLite입니다.

```text
SQLite
├── settings
├── capabilities
├── commands
├── workflows
├── workflow_runs
├── context_items
├── integrations
└── audit_logs
```

민감 정보는 SQLite에 저장하지 않습니다.

- macOS: Keychain
- Windows: Credential Manager
- Linux: Secret Service

API key와 provider credential의 구체 정책은 [Secure Storage Decision](./secure-storage.md)을 따릅니다. 기본 저장소는 OS native credential store이며, Tauri Store와 SQLite에는 credential 원문을 저장하지 않습니다. DPAPI는 Windows Credential Manager를 직접 쓰기 어려운 특수한 로컬 암호화 fallback이 필요한 경우에만 재검토합니다.

## Initial Project Structure

추천 코드 구조입니다.

```text
orune/
├── docs/
├── apps/
│   └── desktop/
│       ├── src/
│       │   ├── app/
│       │   ├── components/
│       │   ├── features/
│       │   │   ├── command-palette/
│       │   │   ├── history/
│       │   │   ├── settings/
│       │   │   └── permissions/
│       │   ├── lib/
│       │   └── routes/
│       └── src-tauri/
│           ├── src/
│           │   ├── main.rs
│           │   ├── commands/
│           │   ├── context/
│           │   ├── policy/
│           │   ├── storage/
│           │   ├── ai/
│           │   └── os/
│           └── capabilities/
├── crates/
│   ├── orune-core/
│   ├── orune-policy/
│   └── orune-ai/
└── packages/
    ├── shared/
    ├── agents/
    ├── command-preview/
    └── harness/
```

처음에는 `apps/desktop` 안에서 시작해도 됩니다. 공통 로직이 커질 때 `crates`와 `packages`로 분리합니다.

## Key Decisions

- Desktop shell은 Tauri 2를 사용한다.
- Native core는 Rust로 작성한다.
- UI는 React + TypeScript를 사용한다.
- 초기 DB는 SQLite + SQLx를 사용한다.
- 검색은 SQLite FTS5로 시작한다.
- AI provider는 OpenAI, OpenRouter, Ollama를 추상화한다.
- AI와 실행 권한은 분리한다.
- 모든 쓰기 작업은 Command Runtime을 통과한다.
