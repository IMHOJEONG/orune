# Orune TODO

이 문서는 현재까지 완료한 작업과 이어서 진행할 작업을 관리하는 작업판입니다.

작업 원칙:

- 안전 민감 작업은 `bun run check`를 통과해야 한다.
- command preview, policy, approval, execution, agent routing 변경은 `bun run harness`를 통과해야 한다.
- 하위 에이전트 검토는 필수 검토 절차로 사용하되, 최종 판단은 실제 파일과 테스트 결과를 기준으로 한다.
- 생성 로그와 로컬 산출물은 커밋하지 않는다.

## Done

- [x] Bun workspace 기반 프로젝트 구조 정리
- [x] Tauri + React desktop scaffold 구성
- [x] Rust crates scaffold 구성
- [x] `@orune/shared` command/risk contract 구성
- [x] `@orune/agents` agent role/message/runner contract 구성
- [x] `@orune/command-preview` production TypeScript preview path 분리
- [x] `@orune/harness` Bun scenario harness 구성
- [x] Planner, Policy Reviewer, Executor, Observer agent-runner 분리
- [x] MessageQueue 기반 inbox/outbox 흐름 구성
- [x] pending message failure detection 구성
- [x] runtime command proposal validation 구성
- [x] dry-run executor invariant 구성
- [x] capability, file Scope, path traversal, same-prefix path 방어 추가
- [x] 하네스 시나리오 19개 구성
- [x] command-preview 단위 테스트 추가
- [x] harness 단위 테스트 추가
- [x] native Tauri `preview_command` structured `CommandPreview` 반환
- [x] native command/risk parity unit test 추가
- [x] desktop UI structured preview card 추가
- [x] desktop UI previewId mock 및 approval mock flow 추가
- [x] global shortcut entry flow 초안 추가
- [x] AI text transform result surface 초안 추가
- [x] text result trust strip 추가: source/history/network/copy 상태를 result 옆에서 확인
- [x] browser fallback result copy가 실제 Clipboard API 성공 후에만 completed 되도록 수정
- [x] 제품 가치 preset 추가: polite reply, Slack draft, customer reply, action items local draft
- [x] local-draft 결과가 실제 모델 응답이 아님을 result UI와 문서에 명시
- [x] 하네스 엔지니어링 문서 정리
- [x] 멀티 에이전트 문서 정리
- [x] development workflow 문서 추가
- [x] 하위 에이전트 교차 검증 절차 문서화
- [x] `bun run check`에 TypeScript check/test, harness check/test, Cargo check/test 포함
- [x] `packages/harness/harness-runs/` git ignore 처리
- [x] 초기 변경사항을 기능 단위 커밋으로 분리
- [x] desktop preview registry 도입 및 approval/execution gate 테스트 추가
- [x] native preview registry 도입 및 `previewId` 기반 execute gate 추가
- [x] native context snapshot contract 및 preview policy 연결 추가
- [x] desktop dropped file reference context UI 추가

## Current Verification

최근 확인:

- [x] `bun run check`
- [x] `bun run harness`
- [x] `bun run --cwd apps/desktop build`
- [x] 하위 에이전트 native context capture 검토 완료, 지적 사항 반영
- [x] OS adapter command definition read-only 검토 프롬프트 반영
- [x] active 하위 에이전트 0개, imported review checklist 1개로 작업 범위 관리
- [x] clipboard adapter checklist 반영: read는 명시 context-capture, write는 payload preview metadata 이후 conservative production adapter로 승격

## Next

### P0

- [x] 현재 preview registry 변경사항을 단일 커밋으로 정리한다.
- [x] 커밋 전 `git diff --stat`와 `git status --short`로 범위를 확인한다.
- [x] 커밋 전 `bun run check`와 `bun run harness`를 다시 실행한다.

### P1

- [x] previewId를 mock에서 desktop runtime contract로 승격한다.
- [x] in-memory preview registry를 설계하고 desktop UI에 연결한다.
  - [x] preview 생성
  - [x] preview 승인
  - [x] preview 만료
  - [x] preview와 execute 요청의 mismatch 차단
- [x] approval 없이 `file-write` 또는 `external-write` 실행 시도를 차단하는 registry 테스트를 추가한다.
- [x] blocked preview가 approve/execute gate를 통과하지 못하는 registry 테스트를 추가한다.
- [x] native `execute_command`를 instruction 기반에서 `previewId` 기반 registry 검증으로 전환한다.
- [x] blocked preview가 approve/execute action을 절대 노출하지 않는 UI 테스트를 추가한다.

### P2

- [x] native context capture contract 설계
  - [x] selected text preview field
  - [x] clipboard preview field
  - [x] dragged file reference field
  - [x] user-selected screenshot flag
- [x] native preview policy에 context capability/scope/user-selection 검증 연결
- [ ] native OS adapter 구현
  - [x] selected text preview UI
  - [x] clipboard preview UI
  - [x] dragged file reference UI
  - [x] user-selected screenshot reference UI
  - [x] actual macOS selected text adapter
  - [x] actual macOS clipboard read adapter
  - [x] actual screenshot pixel capture adapter
- [x] Rust/TypeScript command-preview policy unification 방향 결정
  - [x] generated schema
  - [x] shared fixtures
  - [x] Rust native mirror contract
- [x] History/Audit panel을 preview, approval, blocked event와 연결한다.
- [x] shortcut flow를 하네스/보안 모델 문서와 더 촘촘히 연결한다.
  - [x] shortcut 진입 시 자동 context capture 금지/허용 범위를 명시한다.
  - [x] shortcut 직후 preview 생성 전 사용자 명시 context attach 흐름을 테스트한다.
  - [x] shortcut-triggered audit event를 session audit log에 연결한다.

### P3

- [x] settings/capability UI와 실제 capability state 연결
  - [x] capability state source를 shared contract와 연결한다.
  - [x] PermissionPanel을 최신 preview 상태 표시 UI로 전환한다.
  - [x] capability off 상태에서 preview policy 차단/표시 테스트를 추가한다.
  - [x] Capability UI가 권한 발급기가 아니라 policy 판정 표시기임을 문서화한다.
- [x] Capability UI integration polish
  - [x] 실제 DOM keydown/preview 생성 후 PermissionPanel 업데이트 통합 테스트를 추가한다.
  - [x] blocked reason에서 missing capability 외 file scope/user-selection 차단을 더 구체적으로 표시한다.
  - [x] command type -> required capability 매핑을 shared/generated contract로 승격해 policy와 UI drift를 줄인다.
  - [x] Rust mirror가 generated `CommandPolicyContract`를 더 직접적으로 검증하도록 확장한다.
  - [x] 데스크톱 status 영역을 `Capabilities`, `Audit`, `Threads` 탭형 Inspector로 전환한다.
- [x] SQLite 기반 local history schema 설계
  - [x] session audit log와 persistent history 경계를 정의한다.
  - [x] 민감정보 미저장, retention, export/delete 정책을 문서화한다.
  - [x] local history migration/test 전략을 잡는다.
- [x] 실제 execute command runtime 설계
  - [x] previewId approval gate 이후 command runtime boundary를 정의한다.
  - [x] dry-run executor와 production executor의 공통 contract를 분리한다.
- [x] production runtime fake adapter 도입
  - [x] native execution runtime module을 추가한다.
  - [x] fake production adapter가 approval-gate 이후에만 호출되는지 테스트한다.
  - [x] consumed preview가 같은 `previewId`로 재실행되지 않는지 테스트한다.
  - [x] 같은 idempotency key 재시도가 adapter effect를 반복하지 않는지 테스트한다.
  - [x] 같은 idempotency key가 다른 preview에 재사용될 때 adapter 실행 전 차단한다.
  - [x] production adapter allowlist와 `adapter-unavailable` 결과를 정의한다.
  - [x] adapter failure audit metadata가 민감 원문을 저장하지 않는지 테스트한다.
- [x] OS adapter별 최소 실행 command 정의
  - [x] adapter catalog를 `planned`, `fake`, `unavailable` 상태로 분리한다.
  - [x] context-capture adapter와 runtime-adapter effect를 분리한다.
  - [x] external-write는 provider-specific scope 전까지 unavailable로 둔다.
  - [x] notification adapter 구현
  - [x] 설치 테스트용 local app bundle 복사 스크립트를 추가한다.
  - [x] clipboard full adapter 안전 조건을 contract로 고정한다.
    - [x] `copy_to_clipboard`는 payload preview 없이는 policy에서 차단한다.
    - [x] `read_clipboard`는 production runtime effect가 아니라 explicit context-capture로 둔다.
    - [x] shared/native adapter contract에 payload preview requirement를 반영한다.
    - [x] production request/audit에 raw text 없는 payload hash/length metadata를 반영한다.
    - [x] native ephemeral payload store와 handle/hash/byte length 검증을 추가한다.
  - [x] actual macOS selected text adapter 구현
  - [x] actual macOS clipboard read adapter 구현
  - [x] actual screenshot pixel capture adapter 구현
  - [x] clipboard payload preview contract 구현
  - [x] clipboard write real adapter 구현
  - [x] dynamic clipboard payload write contract 구현
  - [x] external-write adapter 정책/스코프 설계
- [x] 하위 에이전트 검토 결과 후속 정리
  - [x] generated schema P1 지적은 현재 생성물/check/test가 반영된 상태임을 확인한다.
  - [x] harness queue invariant는 `pendingMessages`, message `type`, `correlationId` 테스트가 반영된 상태임을 확인한다.
  - [x] unsupported intent/delete/move/upload/send류 scenario coverage가 반영된 상태임을 확인한다.
  - [x] selected text adapter 검토는 thread limit로 신규 하위 에이전트 배정이 실패했으므로 checkpoint에 기록하고 로컬 check/harness/build로 대체 검증한다.
  - [x] screenshot adapter 검토도 thread limit로 신규 하위 에이전트 배정이 실패했으므로 checkpoint에 기록하고 로컬 check/harness/build로 대체 검증한다.
  - [x] clipboard read adapter 검토에서 shared contract가 context-capture production과 runtime production을 혼동할 수 있다는 지적을 반영해 `runtimePhase`를 generated contract에 추가한다.
  - [x] `docs/harness.md`, `docs/harness-first-adoption.md`, `docs/multi-agent.md`의 dry-run Executor wording을 현재 구현과 맞춘다.

### P4

- [x] 현실 사용 가치 우선순위를 [docs/real-world-value.md](./docs/real-world-value.md)에 문서화한다.
- [x] `transform_text` / `summarize_selected_text` 실행 후 command palette에 result surface를 표시한다.
- [x] text result를 `CommandContextSnapshot`, preview record, persistent history에 넣지 않고 UI ephemeral state로만 유지한다.
- [x] result audit event는 raw result 대신 source kind, preview id, length metadata만 기록한다.
- [x] result action bar를 설계한다.
  - [x] Copy action은 `clipboard.write` grant UI와 `clipboardPayloadPreview` 이후에만 연다.
  - [x] Notify action은 execution lifecycle notification과 연결한다.
  - [x] source context(`selectedText`, `clipboardPreview`)와 execution payload(`clipboardPayloadPreview`)를 분리한다.
- [x] AI provider abstraction과 result generation을 연결한다.
  - [x] `local-draft` provider를 무료/오프라인 deterministic fallback으로 둔다.
  - [x] provider response raw 저장 금지 규칙을 테스트로 고정한다.
  - [x] failed/partial result 상태를 UI contract로 추가한다.
  - [x] simulated diagnostic provider로 partial/failure 상태를 실제 preview 실행 UI 테스트에 연결한다.
  - [ ] 실제 무료/로컬 모델 후보는 도입 직전에 공식 문서 기준으로 재검토한다.
- [ ] local history persistence UI에서 result 저장 정책을 명시적으로 선택하게 한다.
  - [x] 기본값은 raw result 미저장이다.
  - [x] UI에 `metadata-only` active policy와 raw result unavailable 상태를 표시한다.
  - [x] export/delete allowlist에 result 전문이 포함되지 않는지 검증한다.

## Open Questions

- native preview registry를 장기적으로 TS contract와 generated schema로 어떻게 동기화할지?
- approval token은 previewId와 같은 값이어야 하는지, 별도 capability-like token이어야 하는지?
- command-preview의 source of truth를 TypeScript로 유지할지, Rust/TypeScript 공통 schema로 생성할지?
- blocked reason detail을 문자열 parsing에서 generated `blockedReasonCode` contract로 승격할지?
- native context capture는 shortcut trigger 직후에 할지, preview 버튼 클릭 시점에 할지?

## Decisions

- external-write capability는 `external.write` coarse gate를 유지하되, 실제 preview allow 여부는 provider/action/destinationHash 기반 `externalScopes`로 세분화한다. Provider adapter와 revoke 정책이 붙기 전까지 production runtime은 `adapter-unavailable`을 유지한다.

## Working Notes

- 하위 에이전트 검토는 구현 완료 후가 아니라 작업 중간에도 활용한다.
- sub-agent 결과가 기존 파일 상태와 어긋날 수 있으므로 항상 실제 워크스페이스 파일을 다시 읽고 판단한다.
- 하네스 로그는 생성물이며 커밋 대상이 아니다.
