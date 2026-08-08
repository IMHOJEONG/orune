# Security

## Principle

Orune의 신뢰는 권한 설계에서 결정됩니다.

핵심 원칙:

- AI에는 OS 권한을 주지 않는다.
- OS 권한은 검증된 Command Runtime만 가진다.
- 사용자가 호출한 순간의 최소 컨텍스트만 수집한다.
- 읽기 권한과 쓰기 권한을 분리한다.
- 위험한 작업은 항상 승인받는다.
- 모든 실행은 감사 로그에 남긴다.

## Permission Units

권한은 기능 단위로 나눕니다.

```text
Clipboard Read
Clipboard Write
Selected Text
Screenshot
Screen Recording
Accessibility
Input Monitoring
File Read
File Write
Browser Context
Application Control
Microphone
Notifications
```

초기 MVP에서는 다음만 우선합니다.

- Clipboard Read
- Clipboard Write
- Selected Text
- User-selected Screenshot
- Dragged File Read
- Notifications

## Capability Token

내부 권한은 capability token 형태로 관리합니다.

```typescript
type Capability =
  | { type: "clipboard.read" }
  | { type: "clipboard.write" }
  | { type: "file.read"; scopes: string[] }
  | { type: "file.write"; scopes: string[] }
  | { type: "screen.capture"; mode: "user-selected" }
  | { type: "notification.send" }
  | {
      type: "external.write";
      scopes: Array<{
        provider: "slack" | "email" | "github" | "discord" | "generic";
        action: "send-message" | "create-issue" | "upload-file" | "publish";
        destinationHash?: string;
      }>;
    }
  | { type: "ui.control"; applications: string[] };
```

예:

```json
{
  "type": "file.write",
  "scopes": ["~/Downloads/**"]
}
```

이 capability는 Documents 폴더 수정 권한을 의미하지 않습니다.

## Risk Levels

| Level | Work                               | Policy           |
| ----- | ---------------------------------- | ---------------- |
| 0     | 읽기 없는 텍스트 처리              | 즉시 실행        |
| 1     | 클립보드 읽기                      | 권한 있으면 실행 |
| 2     | 클립보드 쓰기, 허용 경로 파일 읽기 | 권한 있으면 실행 |
| 3     | 파일 생성/수정                     | 미리보기 후 승인 |
| 4     | 메시지 전송, 삭제, 결제            | 항상 승인        |
| 5     | 관리자 권한, 보안 설정 변경        | 기본 차단        |

## Policy Contract

Preview policy의 공통 contract는 `@orune/shared`에 둡니다.

- `commandTypes`: planner와 UI가 다루는 command 이름
- `commandPolicyContracts`: command별 risk, required capability, 기본 approval requirement
- `commandRiskLevels`, `commandRequiredCapabilities`: policy/UI가 읽는 derived map
- `capabilityNames`: context snapshot에 붙을 수 있는 capability token 목록

Policy Engine은 `getCommandPolicyContract(command)`를 읽어 risk와 기본 approval requirement를 먼저 판정합니다. 그 다음 `commandRequiredCapabilities`와 command별 추가 조건을 검증합니다.

- file read/write는 `file.read` 또는 `file.write` capability만으로 충분하지 않고, target path가 `allowedFileScopes` 안에 있어야 합니다.
- external write는 `external.write` capability만으로 충분하지 않고, provider/action/destination scope가 `externalScopes` 안에 있어야 하며 payload preview가 필요합니다.
- screenshot 분석은 `screen.capture.user-selected` capability만으로 충분하지 않고, `screenshotSelected`가 true여야 합니다.
- blocked command는 capability가 있어도 허용되지 않습니다.
- file-write/external-write는 capability가 붙어 있어도 approval gate를 통과해야 합니다.

Rust native mirror는 generated `CommandPolicyContract`의 command별 const 값을 테스트에서 읽어 TypeScript/shared contract와 같은 risk, required capability, approval requirement를 유지합니다. File scope와 screenshot user-selection은 이 contract 이후에도 native policy에서 별도 gate로 검증합니다.

따라서 capability contract는 권한 발급 목록이 아니라 policy가 요구사항을 설명하고 검증하기 위한 최소 vocabulary입니다.

## Adapter Contract

Adapter contract는 policy contract와 분리합니다.

- `commandPolicyContracts`: command가 어떤 risk/capability/approval gate를 요구하는지 설명합니다.
- `commandAdapterContracts`: 그 command를 실제 OS/provider adapter가 지원되는지, 그리고 `runtimePhase`가 `context-capture`인지 `runtime-adapter`인지 설명합니다.

따라서 policy상 allowed인 command도 adapter가 `planned` 또는 `unavailable`이면 production runtime에서 실행되지 않습니다. 현재 real OS runtime adapter는 `send_notification`과 `copy_to_clipboard`만 production 지원 상태이고, `read_clipboard`, `summarize_selected_text`, `analyze_user_selected_screenshot`은 production context-capture adapter입니다. file rename/create는 OS effect 없이 contract 테스트용 fake runtime에 남아 있습니다.

Clipboard write는 payload preview가 없으면 policy에서 차단됩니다. `copy_to_clipboard` production request/audit는 raw payload text를 저장하지 않고 `payloadRef.kind`, opaque `payloadRef.handle`, `payloadRef.hash`, `payloadRef.byteLength`만 전달합니다. Raw payload text는 native in-memory payload store에만 있고, runtime이 handle/hash/byte length를 검증한 뒤에만 macOS clipboard adapter로 전달합니다. Clipboard read는 명시적인 `Clipboard` 액션으로만 native `capture_clipboard_preview`를 호출해 짧은 preview를 붙이며, runtime execution 중 자동 재캡처하지 않습니다.

Selected text capture도 context-capture adapter입니다. 기본 `capture_context`나 shortcut open에서 자동 실행하지 않고, 사용자가 `Selection` 액션을 누른 경우에만 native `capture_selected_text`가 짧은 preview를 붙입니다. macOS 구현은 기존 clipboard를 snapshot/restore하므로 clipboard write runtime과 분리되어 있고, audit/history/execution request에는 raw selected text를 저장하지 않습니다.

Screenshot capture도 context-capture adapter입니다. 기본 `capture_context`나 shortcut open에서 자동 실행하지 않고, 사용자가 `Screenshot` 액션을 누른 경우에만 native `capture_screenshot_reference`가 OS의 user-selected capture flow를 호출합니다. 임시 screenshot pixels는 hash/byte length 계산 후 삭제하고, context/audit/history/execution request에는 `screenshotCapture.captured/hash/byteLength` 같은 sanitized metadata만 남깁니다.

`send_external_message`는 preview policy에서 `external.write`, provider/action scope, payload preview, approval gate를 요구합니다. 그래도 provider adapter와 revoke 정책이 실제로 붙기 전까지 production runtime에서는 `adapter-unavailable`입니다.

`send_notification` real adapter는 raw instruction이나 context를 OS로 전달하지 않습니다. 현재는 고정된 제목과 메시지만 macOS notification primitive로 전송합니다. `copy_to_clipboard` real adapter는 검증된 transient payload만 OS clipboard primitive로 전달하고, audit/history에는 원문 payload를 남기지 않습니다.

## Context Policy

Orune은 지속 관찰이 아니라 Just-in-time Context를 기본으로 합니다.

허용:

- 사용자가 호출한 순간의 선택 텍스트
- 사용자가 직접 붙여넣은 텍스트
- 사용자가 드래그한 파일
- 사용자가 직접 선택한 화면 영역
- 현재 활성 앱 이름과 창 제목

현재 P2 구현은 native context contract와 명시 clipboard/selected text/screenshot capture adapter를 제공합니다. 기본 `capture_context`는 자동 clipboard/screen/selected text/file 읽기를 하지 않고, capability와 사용자 선택 여부가 명시된 snapshot만 preview policy에 반영합니다.

Context snapshot 원칙:

- 선택 텍스트와 클립보드는 원문 전체가 아니라 짧은 preview만 사용합니다.
- 드래그 파일은 path reference와 allowed scope로만 검증합니다.
- screenshot은 `screenshotSelected`가 true인 사용자 선택 reference만 허용하고, 실제 pixels 대신 sanitized capture metadata만 유지합니다.
- capture 실패나 미구현 adapter는 blocked가 아니라 빈 context + capture note로 degrade합니다.
- Desktop selected text context는 사용자 버튼 액션으로만 짧은 preview를 붙이고 write capability를 부여하지 않습니다.
- Desktop dropped file context는 파일 내용 읽기 없이 단일 file reference만 preview policy에 전달합니다.
- Desktop clipboard context는 사용자 버튼 액션으로만 native preview를 붙이고 `clipboard.read`만 부여합니다.
- Desktop screenshot context는 사용자 버튼 액션으로만 user-selected metadata를 붙이고 screenshot pixels와 temp path를 저장하지 않습니다.
- Desktop PermissionPanel은 preview/context에서 파생한 capability 상태를 표시만 합니다. `Missing` 표시가 capability 요청이나 자동 context capture로 이어지면 안 됩니다.

초기 제외:

- 모든 화면 지속 저장
- 모든 클립보드 지속 저장
- 키 입력 기록
- 전체 파일 자동 색인
- 백그라운드 행동 추론

## Approval Policy

사용자에게 보여줘야 하는 정보:

- 어떤 데이터를 읽는지
- 어떤 모델이나 provider로 전송되는지
- 어떤 파일이나 앱을 수정하는지
- 실행 후 되돌릴 수 있는지
- 감사 로그에 무엇이 남는지

예:

```text
Action: Rename file
File: ~/Downloads/report-final-final.pdf
New name: 2026-08_sales-report.pdf
Scope: Downloads folder
Risk: Level 3
Requires approval: Yes
```

현재 desktop approval flow는 preview registry를 통과해야 합니다.

- `blocked` preview는 승인할 수 없습니다.
- `file-write`와 `external-write` preview는 승인 전 실행 준비 상태로 넘어갈 수 없습니다.
- `previewId`가 없거나 만료된 preview는 사용할 수 없습니다.
- 승인된 preview라도 실행 요청 instruction이 preview instruction과 다르면 차단합니다.
- Tauri runtime의 native `execute_command`도 instruction만 재분류하지 않고 `previewId` 기반 registry record를 검증합니다.
- 현재 `execute_command` execution은 실제 OS 실행이 아니라 staging과 audit event 반환 상태입니다.
- 별도 `run_command_execution` fake production path는 OS를 건드리지 않고 approval gate, idempotency, adapter allowlist, sanitized audit metadata를 검증합니다.

Production execute runtime은 [Execute Runtime](./execute-runtime.md)을 따릅니다. OS/provider adapter는 policy를 판단하지 않고, approval gate를 통과한 preview record에서 파생된 bounded primitive만 실행합니다. Adapter는 hidden capability 요청, 자동 context recapture, command 재해석, audit bypass를 할 수 없습니다.

## Audit Log

모든 권한 사용과 실행은 기록합니다.

```text
18:31 clipboard.read
18:31 model.openai.send
18:31 command.copy_to_clipboard
18:31 clipboard.write
```

현재 desktop History/Audit panel은 session-local in-memory log입니다. context attach, preview, blocked preview, approval, execution staging 이벤트를 표시하지만 clipboard/selected text 원문, screenshot pixels, file content는 저장하지 않습니다. Fake production runtime의 audit metadata도 command, risk, preview id, phase, detail code, target ref hash만 포함하고 raw instruction/path/context/reason text를 저장하지 않습니다.

Shortcut entry는 `shortcut.open` metadata만 기록합니다. Shortcut은 Command Palette를 열고 focus하는 진입점이며, clipboard/file/selected text/screenshot context를 자동으로 캡처하거나 capability를 부여하지 않습니다.

장기 로그에는 민감한 원문 전체를 저장하지 않는 것을 기본으로 합니다. 필요한 경우 해시, provider 이름, risk level, execution status처럼 최소 metadata만 저장합니다. 파일 경로 저장 여부는 별도 설정과 retention 정책을 붙인 뒤 결정합니다.

SQLite 기반 persistent local history는 [Local History](./local-history.md)를 따릅니다. 기본 schema는 `instruction`, prompt/response, preview reason text, clipboard/selected text, screenshot pixels, file path, file content, full context JSON을 저장하지 않습니다. Export도 native storage의 allowlist에 있는 sanitized metadata만 내보냅니다.

API key와 provider credential은 [Secure Storage Decision](./secure-storage.md)을 따릅니다. 기본 저장소는 OS native credential store이며, SQLite, Tauri Store, audit/history에는 credential 원문을 저장하지 않습니다.

## Capability Display

Desktop PermissionPanel은 현재 context와 preview를 읽는 표시 전용 UI입니다. shared `commandRequiredCapabilities`, 명시적으로 attach된 context capability, 최신 command preview를 기준으로 필요한 capability, attached/missing 상태, approval-required 상태를 보여줍니다.

이 panel은 capability를 발급하거나 context를 capture하지 않습니다. Clipboard, file reference, selected text, screenshot reference는 Command Palette의 명시 액션으로만 붙고, approval과 execution은 preview registry gate를 통과해야 합니다.

## Stop and Recovery

자동화가 도입되는 시점부터 다음 기능이 필요합니다.

- Emergency Stop 단축키
- 실행 중 작업 표시
- 작업 일시 중지
- 최근 작업 취소
- 실패한 작업의 재시도/복구 기록

MVP 1에서는 최소한 실행 중 상태와 취소 버튼을 제공합니다.
