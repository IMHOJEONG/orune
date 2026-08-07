# Next Steps

## Recommended Order

### 1. Shortcut Flow Security And Harness

Status: done for the current UI preview stage.

Global shortcut은 Orune의 핵심 진입점이다. 그래서 shortcut 직후 무엇을 자동으로 캡처할지, 무엇은 사용자 버튼 액션을 요구할지 먼저 고정해야 한다.

해야 할 일:

- shortcut-triggered audit event 추가
- shortcut으로 열린 palette가 자동 clipboard/screenshot/file capture를 하지 않는지 테스트
- shortcut 직후 명시 context attach flow를 문서화
- 하네스/보안 문서에 shortcut entry boundary 추가

완료 기준:

- `bun run check`
- shortcut 관련 UI 테스트
- docs/security 또는 docs/shortcuts 업데이트

### 2. Capability UI State

Status: done for the current preview-driven display stage.

PermissionPanel은 이제 shared capability contract, 최신 preview, 명시 attached context를 함께 읽는다. 사용자는 현재 preview가 어떤 capability를 요구하고, 그 capability가 context에 붙어 있는지, approval gate가 남아 있는지 볼 수 있다.

해야 할 일:

- capability state source 정의
- PermissionPanel이 실제 state를 구독하도록 변경
- capability off 상태에서 preview policy 차단이 UI에 드러나는지 테스트

완료 기준:

- capability state unit test
- PermissionPanel render test
- command preview blocked case 유지

배운 점:

- Capability UI는 권한을 켜는 panel이 아니라 policy 판정 표시기다.
- source of truth는 `@orune/shared`의 capability contract, 최신 command preview, 사용자가 명시적으로 붙인 context capability다.
- preview가 `missing clipboard.read capability`처럼 blocked 되었을 때 UI는 missing 상태를 보여주되, capability를 자동 부여하지 않는다.
- approval-required write preview는 capability가 있다고 실행되는 것이 아니라 별도 approval gate를 지나야 한다.

남은 보강:

- 실제 DOM shortcut/preview flow 뒤 PermissionPanel이 갱신되는 integration test
- file scope, user-selected screenshot 같은 capability 외 policy failure의 세부 표시
- Rust mirror가 generated `CommandPolicyContract`를 더 직접적으로 검증하도록 확장 완료

### 3. SQLite Local History Schema

Status: done for the schema contract stage.

현재 audit log는 session-local in-memory다. persistent history는 별도 설계가 필요하다.

해야 할 일:

- schema 초안 완료
- retention 정책 완료
- 민감정보 저장 금지 기준 완료
- delete/export strategy 완료
- migration test strategy 완료

완료 기준:

- docs/architecture storage section 업데이트
- docs/security audit log 업데이트
- migration/test plan
- native storage schema guard test

배운 점:

- Persistent history는 session audit log보다 더 좁은 저장면이어야 한다.
- `preview.reason`, `ContextSnapshot`, file path, clipboard/selected text, screenshot pixels는 장기 저장 대상이 아니다.
- 실제 SQLite runtime을 붙이기 전에도 migration SQL과 export allowlist를 테스트로 고정할 수 있다.
- History delete는 privacy 관점에서 hard delete가 기본이다.

### 4. Production Execute Runtime

Status: done for the fake adapter contract stage.

실제 실행은 가장 마지막에 붙인다. preview, approval, audit, capability, history가 먼저 안정되어야 한다.

해야 할 일:

- dry-run executor와 production executor contract 분리 완료
- command runtime boundary 정의 완료
- approval token/previewId 관계 결정
- 실패 시 audit event 정의

완료 기준:

- execute contract tests
- approval bypass regression tests
- harness dry-run invariant 유지

배운 점:

- `execute_command`는 아직 실제 OS 실행이 아니라 preview registry gate와 staging이다.
- Production adapter는 policy를 판단하지 않고 approval-gate를 통과한 bounded primitive만 수행해야 한다.
- shared `CommandExecutionResult`에는 `mode`와 `phase`가 있어야 dry-run review와 production adapter 결과를 같은 shape로 비교할 수 있다.
- Production result에는 dry-run의 `would-execute`와 별개로 `executed`, `failed`, `cancelled`, `skipped`, `adapter-unavailable` 같은 actual status가 필요하다.
- 실제 OS effect는 one-shot preview consumption과 idempotency key 없이는 붙이면 안 된다.
- 실제 OS adapter 전에 fake production adapter로 call order와 failure audit를 먼저 테스트해야 한다.
- 이번 fake runtime은 실제 OS effect 없이 approval-gate 이후에만 adapter call count가 증가하는지 검증한다.
- 같은 `previewId` + 같은 idempotency key 재시도는 이전 sanitized result를 돌려주고, adapter effect를 반복하지 않는다.
- 같은 idempotency key를 다른 preview에 재사용하면 adapter 실행 전에 차단해야 한다.
- generated schema 관련 하위 에이전트 P1 지적은 현재 `packages/shared` check/test와 root `bun run check`에 이미 반영되어 있어, 다음 작업에서는 stale harness wording과 scenario 폭을 별도 slice로 다룬다.

### 5. OS Adapters

Status: command definition catalog done, notification real adapter wired, dynamic clipboard payload write wired through an ephemeral native payload store, and clipboard/selected text/screenshot context capture wired as explicit native actions.

actual macOS adapter는 위험 표면이 크다. adapter별로 최소 기능부터 작게 붙인다.

후보:

- notification adapter
- external-write adapter

원칙:

- adapter는 policy를 판단하지 않는다.
- adapter는 context나 execution primitive만 제공한다.
- Policy Engine과 preview registry가 항상 최종 gate다.
- adapter catalog는 `planned`, `fake`, `unavailable` 상태를 분리한다.
- external-write는 Slack/email/GitHub 같은 provider-specific scope가 생기기 전까지 unavailable이어야 한다.
- context-capture adapter는 production runtime effect로 취급하지 않는다.
- `commandPolicyContracts`와 `commandAdapterContracts`는 역할이 다르다. 전자는 gate 요구사항이고, 후자는 실제 adapter 지원 상태다.
- fake runtime allowlist는 real OS adapter allowlist가 아니다. 이름과 테스트가 이 차이를 드러내야 한다.
- 첫 real adapters는 notification과 clipboard write다. Notification은 고정 completion primitive만 수행하고, clipboard write는 verified transient payload만 OS adapter로 전달한다.
- 설치 테스트는 `.orune/install/Orune.app` 로컬 복사를 기본으로 하고, `/Applications` 설치는 명시 옵션으로만 수행한다.
- clipboard write는 payload preview가 없으면 policy에서 차단한다.
- clipboard read는 context-capture adapter이며 production runtime effect가 아니다. 사용자의 명시 attach 액션 없이 자동 재캡처하지 않는다.
- macOS clipboard read adapter는 `Clipboard` 액션에서만 `pbpaste`를 읽고, 짧은 preview와 `clipboard.read` capability만 붙인다.
- clipboard write의 raw payload는 serialized execution request, audit, history, harness log에 넣지 않는다. Native in-memory payload store에서 opaque handle로 resolve하고, runtime이 handle/hash/UTF-8 byte length를 검증한 뒤 adapter를 호출한다.
- selected text capture는 production context-capture adapter지만 runtime effect adapter가 아니다. `capture_context`와 shortcut open은 자동 캡처하지 않고, `Selection` 액션만 native `capture_selected_text`를 호출한다.
- macOS selected text adapter는 clipboard snapshot -> explicit copy keystroke -> short preview -> clipboard restore 순서로 동작한다. 실패하면 빈 context와 capture note로 degrade한다.
- screenshot capture는 production context-capture adapter지만 runtime effect adapter가 아니다. `capture_context`와 shortcut open은 자동 캡처하지 않고, `Screenshot` 액션만 native `capture_screenshot_reference`를 호출한다.
- macOS screenshot adapter는 `screencapture -i -x`로 사용자 선택 영역을 임시 파일에 캡처하고, hash/byteLength만 남긴 뒤 pixels와 temp path를 삭제한다.
