# Orune TODO

이 문서는 현재 제품 맥락에 맞춘 새 작업판입니다.

이전 scaffold, harness, runtime, capability, audit 구축 과정은 [todo.archive.md](./todo.archive.md)에 보존합니다.

## Current Product Thesis

Orune은 단순한 AI command palette가 아니라, 사용자가 붙인 맥락을 안전하게 결과로 바꾸고 직접 검토한 뒤 옮겨 쓰는 개인 작업 버퍼입니다.

현재 가장 중요한 질문은 다음입니다.

```text
사용자가 Orune을 켰을 때, 바로 자기 일에 가져갈 수 있는 결과를 얻는가?
그 과정에서 내 맥락이 어디까지 쓰였는지 이해할 수 있는가?
```

## Operating Rules

- 모든 기능 변경은 `bun run check`를 통과해야 한다.
- command preview, policy, approval, execution, agent routing 변경은 `bun run harness`를 통과해야 한다.
- 앱에서 직접 확인할 수 있는 UI 변경은 가능하면 `bun run --cwd apps/desktop build`까지 확인한다.
- 하위 에이전트 검토는 제품/안전 경계가 흔들릴 때 사용하고, 최종 판단은 실제 diff와 테스트 결과를 기준으로 한다.
- `scenario/`, harness run log, build output, dependency directory는 커밋하지 않는다.

## Recently Completed

- [x] `local-draft` result surface를 command palette에 연결했다.
- [x] result trust strip으로 source/history/network/copy 상태를 보여준다.
- [x] result copy는 실제 Clipboard API 성공 후에만 completed로 표시한다.
- [x] `Polite`, `Slack`, `Customer`, `Actions` 프리셋을 추가했다.
- [x] `local-draft`가 실제 model output이 아님을 UI와 문서에 명시했다.
- [x] 콤마로 나열한 action items도 여러 항목으로 분리되도록 보정했다.
- [x] result surface에 provider/network boundary 표시를 추가했다.
- [x] external model provider가 `Network: Not sent`로 표시되지 않도록 테스트로 고정했다.
- [x] provider settings panel을 추가해 active/planned provider boundary를 표시했다.
- [x] 초기 무료 모델 방향을 Local Model Beta(Ollama)로 정하고 Settings 선택 흐름을 열었다.

## P0: Provider Integration Boundary

- [ ] 첫 실제 provider의 목표를 “AI 품질 과시”가 아니라 “바로 쓸 수 있는 초안 품질 개선”으로 정의한다.
- [x] provider 후보를 `local-draft`, `ollama-planned`, `openai-compatible` category로 비교한다.
- [x] 무료/로컬 모델 후보는 도입 직전에 공식 문서 기준으로 다시 확인한다.
- [ ] provider call 전에 사용자가 볼 수 있는 전송 범위를 정의한다.
  - [x] source kind
  - [x] provider kind
  - [x] network state
  - [x] pre-call consent state
  - [x] raw prompt 저장 여부
  - [x] result 저장 여부
- [x] provider response raw 저장 금지 테스트를 유지하면서 실제 provider adapter 테스트 전략을 추가한다.
- [x] Ollama localhost provider를 external credential/network consent 경계와 분리한다.

## P1: Real Model Result UX

- [x] result panel에 provider identity를 더 명확히 표시한다.
  - [x] `Local rule draft`
  - [x] `Local Model Beta`
  - [x] `External model`
  - [x] `Not sent` / `Local only` / `Sent to provider`
- [x] model result와 local draft fallback의 차이를 사용자가 이해할 수 있게 한다.
- [x] partial/retry 상태를 실제 provider adapter contract에서도 확인한다.
- [x] provider call 실패 후 자동 fallback을 할지, 사용자가 선택하는 fallback으로 둘지 결정한다.
- [x] 결과가 좋아졌는지 판단할 수 있는 manual scenario checklist를 만든다.

## P2: Safe Provider Settings

- [x] Settings 또는 Inspector에 active provider 상태 UI를 추가한다.
- [x] external provider adapter가 제품 beta로 열리기 전까지 planned provider 선택은 비활성 상태로 유지한다.
- [x] API key가 필요한 provider는 저장, masking, 삭제 원칙을 먼저 문서화한다.
- [x] provider settings에 credential과 network consent 상태를 표시한다.
- [x] 실제 API key 저장 위치와 OS secure storage 방식을 결정한다.
  - 기본: OS native credential store
  - macOS: Keychain Services
  - Windows: Credential Manager
  - Linux: Secret Service
- [x] external provider 사용 시 raw source text가 네트워크로 나간다는 사실을 preview 전에 드러낸다.
- [x] network-disabled 상태에서도 `local-draft` fallback은 계속 동작하게 한다.
- [x] credential save/delete/status command를 raw key 금지 테스트와 함께 구현한다.
- [x] provider credential read가 network consent 이전에 발생하지 않는지 테스트로 고정한다.
- [x] keychain unavailable 상태에서 plaintext fallback 없이 external provider를 비활성화한다.
- [x] credential command를 Settings UI에 연결하고, secure store unavailable 상태를 명확히 보여준다.
- [x] 실제 OS keyring adapter dependency를 추가하기 전 crate/API/권한 review를 진행한다.
- [x] Rust direct keyring adapter를 production credential store로 연결한다.
- [x] keyring unavailable과 access failed를 분리하고 platform error string을 숨긴다.
- [x] macOS Keychain test-only service entry 생성/조회/삭제 manual smoke test를 진행한다.
- [x] external model native preflight command가 consent 이후에만 credential read를 시도하도록 고정한다.
- [x] OpenAI-compatible provider wrapper가 native preflight success 이후에만 adapter를 실행하도록 고정한다.
- [x] OpenAI-compatible native HTTP adapter contract, timeout/retry, sanitized result boundary를 추가한다.
- [x] frontend default OpenAI-compatible adapter를 native command invoke 경계에 연결한다.
- [x] production HTTPS client를 reqwest 기반으로 native model command contract 밑에 연결한다.
- [x] endpoint kind와 reviewed model allowlist를 credential read 전 검증한다.
- [x] Local Model Beta를 native `run_ollama_text_model` command와 frontend provider에 연결한다.
- [x] Ollama endpoint를 native localhost 고정으로 제한하고 frontend 임의 URL 입력을 막는다.
- [x] Ollama failure/status sanitizer와 malformed native success 거부 테스트를 추가한다.
- [x] Settings에 `Check Ollama` readiness check를 추가한다.
- [x] readiness check가 `/api/tags`를 native localhost 고정 endpoint로만 호출하도록 고정한다.
- [x] malformed readiness metadata를 frontend가 ready 상태로 받아들이지 않게 테스트한다.
- [ ] Local Model Beta manual smoke test를 진행한다.
  - [ ] `Check Ollama` 미실행 상태: `Ollama is not running on this computer.`
  - [ ] `Check Ollama` 모델 미설치 상태: `Install the model with: ollama pull llama3.2`
  - [ ] `ollama pull llama3.2` 후 transform 성공
- [ ] Linux Secret Service unavailable/access-failed manual check를 진행한다.

## P3: Product Value Loops

- [x] 사용자에게 가장 가치 있는 첫 흐름을 1개로 좁힌다.
  - 후보: 선택 텍스트 정중화, Slack 업데이트 압축, 고객 답장 초안, 회의 메모 action items.
  - 현재 주력 흐름: 선택 텍스트 또는 붙인 문장 -> 초안 생성 -> 검토 -> 복사
- [ ] 직접 사용 시나리오별 before/after 결과를 비교한다.
- [x] Local Model Beta 성공 결과를 `Local draft baseline`과 나란히 비교한다.
- [x] baseline 선택은 자동 fallback이 아니라 `Use Baseline` 사용자 action으로만 전환한다.
- [x] comparison card에 model/local baseline Network label을 표시한다.
- [x] gitignore된 `scenario/` 개인 기록 템플릿과 sanitized fixture 테스트를 준비한다.
- [x] `scenario/`에 sanitized local-draft first-pass before/after 기록을 생성한다.
- [ ] 비교 UI를 보며 직접 사용 시나리오별 before/after 결과를 기록한다.
- [x] `local-draft` baseline의 polite/customer/slack copy-ready 형식을 1차 개선한다.
- [ ] Copy 이후 사용자가 실제로 붙여넣을 수 있는 문장 품질을 실제 시나리오 기록으로 검증한다.
- [ ] Notify는 결과 전달보다 lifecycle 알림으로 유지한다.

## P4: History And Audit Productization

- [ ] local history UI에서 metadata-only 저장 정책을 사용자가 이해할 수 있게 한다.
- [ ] raw result 저장 기능은 명시 opt-in 정책이 생기기 전까지 열지 않는다.
- [ ] export/delete policy가 provider result, prompt, source text를 새로 저장하지 않는지 확인한다.
- [ ] audit panel은 “불안 감소”에 도움이 되는 언어로 정리한다.

## Decisions

- 첫 UI-enabled provider beta는 Local Model Beta(Ollama)부터 연다.
- 무료 모델은 기본값이 아니라 선택 가능한 beta로 둔다. latency/privacy notice는 Settings와 result surface에 표시한다.

## Open Questions

- provider prompt는 runtime 내부에서만 만들지, preview에 sanitized prompt summary를 보여줄지?
- 사용자가 model call을 승인해야 하는 기준은 network 전송 여부인지, provider 종류인지?
- provider endpoint/model settings는 secure storage와 분리한 일반 설정으로 둘지?
- `openai-api` 외 OpenAI-compatible endpoint를 언제/어떤 policy로 열지?

## Current Verification

최근 기준:

- [x] `bun run check`
- [x] `bun run harness`
- [x] `bun run --cwd apps/desktop build`
- [x] model adapter helper raw leak, consent gate, partial/retry contract 테스트 통과
- [x] OS secure storage 방식 조사 및 문서화
- [x] native credential save/status/delete command metadata-only contract 추가
- [x] Settings UI credential check/save/delete 연결 및 unavailable UX 테스트 추가
- [x] Rust keyring v4/v1 dependency review 및 production adapter 연결
- [x] macOS OS native credential store manual smoke test 통과
- [x] native external model preflight consent/key-read boundary 추가
- [x] external model provider wrapper preflight gate 테스트 추가
- [x] native OpenAI-compatible HTTP adapter contract 테스트 추가
- [x] provider timeout/retry/error sanitization 테스트 추가
- [x] native Ollama local adapter contract 테스트 추가
- [x] Local Model Beta Settings/App 선택 흐름 테스트 추가
- [x] Local Model Beta readiness check 테스트 추가
- [x] Local Model Beta vs Local draft comparison UI 테스트 추가
- [x] 하위 에이전트 교차 검토 후 comparison snapshot/audit/failure fallback 테스트 보강
