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

Status: next focus.

PermissionPanel은 아직 정적 표시다. 실제 capability state와 연결해야 사용자가 왜 blocked 되었는지 볼 수 있다.

해야 할 일:

- capability state source 정의
- PermissionPanel이 실제 state를 구독하도록 변경
- capability off 상태에서 preview policy 차단이 UI에 드러나는지 테스트

완료 기준:

- capability state unit test
- PermissionPanel render test
- command preview blocked case 유지

### 3. SQLite Local History Schema

현재 audit log는 session-local in-memory다. persistent history는 별도 설계가 필요하다.

해야 할 일:

- schema 초안
- retention 정책
- 민감정보 저장 금지 기준
- delete/export strategy
- migration test strategy

완료 기준:

- docs/architecture storage section 업데이트
- docs/security audit log 업데이트
- migration/test plan

### 4. Production Execute Runtime

실제 실행은 가장 마지막에 붙인다. preview, approval, audit, capability, history가 먼저 안정되어야 한다.

해야 할 일:

- dry-run executor와 production executor contract 분리
- command runtime boundary 정의
- approval token/previewId 관계 결정
- 실패 시 audit event 정의

완료 기준:

- execute contract tests
- approval bypass regression tests
- harness dry-run invariant 유지

### 5. OS Adapters

actual macOS adapter는 위험 표면이 크다. adapter별로 최소 기능부터 작게 붙인다.

후보:

- actual macOS selected text adapter
- screenshot pixel capture adapter
- clipboard full adapter
- notification adapter
- external-write adapter

원칙:

- adapter는 policy를 판단하지 않는다.
- adapter는 context나 execution primitive만 제공한다.
- Policy Engine과 preview registry가 항상 최종 gate다.
