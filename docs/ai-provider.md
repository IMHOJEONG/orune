# AI Provider Strategy

현재 Orune의 기본 text result는 실제 모델이 아니라 `local-draft` provider로 생성합니다.

이 provider는 무료이며 API key가 필요 없고, 테스트가 항상 같은 결과를 내도록 만든 deterministic fallback입니다. 목적은 모델 품질 검증이 아니라 제품 흐름 검증입니다.

초기 무료 모델 방향은 `Local Model Beta`입니다. 이 provider는 외부 무료 API가 아니라 사용자의 컴퓨터에서 실행 중인 Ollama 서버(`127.0.0.1:11434`)에만 요청하는 로컬 모델 경계입니다. API key와 외부 provider consent는 필요 없지만, Ollama 앱 설치, 모델 다운로드, 로컬 컴퓨트 비용은 사용자 환경에 의존합니다.

```text
Preview Act
-> Run Preview
-> generateTextResult
-> Result surface
-> Copy / Notify action
```

## Why Local Draft First

- API key 없이 누구나 개발 흐름을 확인할 수 있다.
- 테스트가 외부 네트워크, rate limit, 무료 tier 정책 변화에 흔들리지 않는다.
- prompt, raw response, selected text, clipboard text가 audit/history/harness에 섞이는지 먼저 막을 수 있다.
- 실제 provider를 붙일 때도 UI와 policy boundary를 다시 만들 필요가 없다.

## Provider Contract

초기 contract는 다음 원칙을 지킵니다.

- provider input은 runtime 내부에서만 사용한다.
- raw prompt와 raw model response는 audit, harness trace, persistent history에 저장하지 않는다.
- result surface에는 사용자가 볼 최종 result만 둔다.
- Copy action은 source context를 재사용하지 않고 `clipboardPayloadPreview`를 통해서만 실행한다.
- Provider failure는 result panel의 `failed` 상태로 보여주되, provider가 던진 raw error를 그대로 노출하지 않는다.
- 예상하지 못한 provider error는 generic sanitized message로 바꾼 뒤 UI에 표시한다.

실제 모델 adapter는 `createModelAdapterTextResultProvider` contract를 통해 붙입니다. 이 contract는 adapter 내부에서 prompt와 source text를 사용할 수 있게 하되, 반환되는 `TextTransformResult`에는 다음 필드만 남깁니다.

- `id`
- `previewId`
- `command`
- `title`
- `body`
- `sourceKind`
- `providerKind`
- `createdAt`

adapter가 runtime에서 raw prompt, raw response, source text 같은 extra field를 가지고 있더라도 wrapper는 result metadata로 복사하지 않아야 합니다. Adapter가 title을 반환하더라도 result title은 `Model transform draft` 또는 `Model summary draft`로 고정합니다. 제목은 audit/history에서 metadata처럼 재사용될 수 있으므로 provider raw output을 그대로 신뢰하지 않습니다.

외부 provider kind는 이 wrapper를 쓰더라도 matching `networkConsent` token 없이는 adapter 함수가 호출되지 않아야 합니다. Preview id가 다른 consent token도 무효이며, 이 경우 adapter function 자체가 실행되지 않아야 합니다.

OpenAI-compatible external provider는 `createOpenAiCompatibleTextResultProvider`를 통해 붙입니다. 이 helper는 실제 adapter를 호출하기 전에 native `prepare_external_model_call` preflight를 호출합니다. preflight가 `canCall`을 반환하지 않으면 실제 adapter는 실행되지 않습니다.

Frontend default adapter는 native `run_openai_compatible_text_model` command를 호출합니다. API key는 frontend adapter에 전달하지 않고 native command가 OS secure storage에서 직접 읽습니다. Production HTTP client는 `reqwest` 기반으로 연결되어 있지만, Settings UI의 external provider는 아직 planned 상태라 일반 사용자 흐름에서는 선택되지 않습니다. Fake HTTP client test는 request/body/redaction/timeout/retry contract를 계속 고정합니다.

Local Model Beta는 `createOllamaTextResultProvider`와 native `run_ollama_text_model` command로 분리합니다. 이 command는 external preflight, network consent, OS credential store를 사용하지 않습니다. 대신 endpoint kind를 `ollama-local`로 고정하고, native 내부 endpoint를 `http://127.0.0.1:11434/api/chat`로 제한합니다. Frontend가 임의 endpoint를 넘겨 외부 host로 prompt를 보내는 구조를 만들지 않습니다.

Settings의 `Check Ollama`는 native `get_ollama_model_status` command를 호출합니다. 이 command도 endpoint URL을 frontend에서 받지 않고 native 내부 `http://127.0.0.1:11434/api/tags`로 고정합니다. 목적은 모델 실행 전에 Ollama 서버가 켜져 있고 `llama3.2`가 설치되어 있는지 metadata만 확인하는 것입니다. 설치된 모델 이름 목록은 readiness 판단에만 쓰고 audit/history/result에는 저장하지 않습니다.

Adapter가 `partial`을 반환하면 실패로 취급하지 않습니다. Result surface는 사용 가능한 초안으로 보여주되, UI는 계속 partial 상태와 검토 필요성을 표시해야 합니다. Adapter failure는 raw error를 직접 노출하지 않고 sanitized failed state로만 올라옵니다.

## Diagnostic Provider

실제 무료/로컬 모델을 붙이기 전에는 `simulated-diagnostic` provider로 UI와 policy를 먼저 흔들어 봅니다.

이 provider는 운영 기본값이 아니라 테스트 주입용입니다.

- `partial` mode: 모델 응답이 일부만 도착했을 때도 result surface가 무너지지 않는지 확인한다.
- `failure` mode: provider 실패가 result panel의 `failed` 상태로만 표시되고 Copy/Notify action이 열리지 않는지 확인한다.
- 두 mode 모두 네트워크, API key, 외부 모델 호출 없이 동작해야 한다.
- 실패 메시지는 sanitized error만 사용하고, raw instruction/source text를 에러 payload로 섞지 않는다.
- Partial result의 Copy action도 `clipboardPayloadPreview` preview/execute 경로를 그대로 타야 한다.

## Free Model Direction

현재 무료 모델 방향은 Local Model Beta를 먼저 열고, 외부 API는 planned 상태로 유지하는 것입니다.

도입 후보는 특정 모델명보다 provider category로 관리합니다.

- `local-draft`: 현재 기본값. 무료, 오프라인, deterministic.
- `ollama-planned`: UI에서 선택 가능한 Local Model Beta. 사용자의 Ollama 설치, 모델 pull, 기기 성능에 의존한다.
- `openai-compatible-planned`: OpenAI-compatible endpoint 후보. 무료 tier나 무료 모델 정책은 변동 가능성이 높다.

초기 기본 모델 후보는 `llama3.2`입니다. 더 OpenAI open-weight 방향을 실험하고 싶다면 `gpt-oss:20b`를 별도 allowlist 후보로 유지합니다. 다만 이 선택은 “무료 API”가 아니라 “로컬 실행 가능한 모델”이라는 의미입니다. 모델명, 다운로드 용량, 하드웨어 요구, API 변화는 도입 직전에 공식 문서를 다시 확인합니다.

공식 확인 링크:

- [Ollama API introduction](https://docs.ollama.com/api/introduction)
- [Ollama chat API](https://docs.ollama.com/api/chat)
- [Ollama list local models API](https://github.com/ollama/ollama/blob/main/docs/api.md#list-local-models)
- [OpenAI open-weight models, gpt-oss](https://help.openai.com/en/articles/11870455-openai-open-weight-models-gpt-oss)

## First Real Provider Boundary

다음 단계는 `local-draft`를 제거하는 것이 아니라, 실제 모델 provider를 하나 붙여서 결과 품질을 비교할 수 있게 만드는 것입니다.

첫 provider의 목표는 “AI를 붙였다”가 아니라 다음 질문에 답하는 것입니다.

```text
같은 context를 넣었을 때 사용자가 바로 가져다 쓸 수 있는 초안 품질이 좋아졌는가?
그 과정에서 사용자는 원문이 로컬에만 있었는지, 모델 provider로 전송됐는지 이해했는가?
```

따라서 첫 실제 provider는 다음 contract를 만족해야 합니다.

- provider identity를 result surface에 표시한다.
- network 전송이 있으면 `Network: Not sent`가 아니라 명확한 전송 상태를 표시한다.
- external provider는 실행 전에 `requiresNetworkConsent` gate를 통과해야 한다.
- consent 전에는 preview execution과 provider call을 시작하지 않는다.
- provider helper도 matching `networkConsent` token 없이는 external provider의 `generate`를 호출하지 않는다.
- source text, prompt, raw model response는 audit/history/harness trace에 저장하지 않는다.
- result body는 command palette의 ephemeral UI state로 먼저 유지한다.
- Copy, Notify, File Write, External Write는 result 생성과 별도 사용자 action으로만 이어진다.
- provider 실패는 sanitized error만 UI에 보여준다.
- `local-draft` fallback은 network-disabled, API key 없음처럼 provider call 전 경계가 닫힌 상황에서도 유지한다.
- provider call이 시작된 뒤 실패한 경우에는 자동 fallback하지 않고 `failed` 상태를 먼저 보여준다. 사용자는 `Retry Provider` 또는 `Use Local Draft`를 직접 선택한다.

현재 result surface는 provider boundary helper에서 `Provider`, `Network`, result note를 파생합니다. 새 `TextResultProviderKind`를 추가할 때 boundary mapping을 빠뜨리면 TypeScript check가 실패해야 합니다. 이 경계는 외부 모델 provider가 실수로 `Network: Not sent`처럼 표시되는 일을 막기 위한 첫 안전장치입니다.

`networkDisabled` 상태에서 external provider가 요청되면 provider resolution은 active provider를 `local-draft`로 바꿉니다. 이때 requested provider kind와 fallback reason은 Settings에 남겨 사용자가 왜 외부 모델이 아니라 local draft가 실행되는지 확인할 수 있어야 합니다. fallback 결과는 `Network: Not sent`로 표시되고, external provider의 `generate`는 호출되지 않아야 합니다.

이 fallback은 provider call 전 resolution 단계에서만 적용됩니다. provider call 이후 실패는 raw error를 숨긴 `failed` 상태로 유지하고, 사용자가 원할 때 retry 또는 local draft fallback을 선택하게 합니다.

실패 후 recovery 정책:

- `Retry Provider`: 같은 provider와 같은 preview context로 result generation만 다시 시도한다. preview execution을 다시 실행하지 않는다.
- `Use Local Draft`: 같은 preview context를 `local-draft` provider로 보내 deterministic fallback result를 만든다.
- 자동 fallback은 하지 않는다. provider 실패 직후 사용자가 네트워크/model 경계를 다시 열지 판단해야 한다.

Provider Settings는 이 boundary를 사용자가 확인하는 Inspector 표면입니다. 현재 `local-draft`는 기본 active이고, `Local Model Beta`는 사용자가 선택할 수 있습니다. External model은 planned 상태로 표시하되 선택은 비활성화합니다. Native adapter, key storage, network consent, HTTPS client는 준비되고 있지만, endpoint/model settings와 opt-in beta 정책이 정해지기 전에는 external provider 호출을 열면 안 됩니다.

Settings의 network 상태는 실행 결과가 아니라 준비 상태입니다. 따라서 planned external model은 `Sent to provider`가 아니라 `Requires consent`로 표시합니다. `Sent to provider`는 실제 external model result가 생성된 뒤 result surface에서만 사용할 수 있습니다.

Settings는 provider별 credential과 consent 상태도 같이 보여줍니다.

- `local-draft`: credential이 필요 없고 network consent도 필요 없습니다.
- `ollama-planned`: credential과 external provider consent는 필요 없지만, 로컬 Ollama 앱과 모델 설치가 필요합니다.
- `openai-compatible`: API key 저장 정책과 network consent가 준비되기 전까지 선택할 수 없습니다.

## Provider Categories

후보는 모델명보다 실행 경계로 먼저 분류합니다.

| Category | Example | Value | Risk |
| --- | --- | --- | --- |
| `local-draft` | deterministic rules | 무료, 빠름, 테스트 안정성 | 실제 AI 품질 없음 |
| `ollama-planned` | Ollama local endpoint | API key 없이 로컬 모델 초안 생성 | 설치/성능/모델 품질 편차, localhost 프로세스 의존 |
| `openai-compatible` | OpenAI-compatible API | 품질과 속도 기대치가 높음 | 네트워크 전송, key 저장, 요금/limit |

초기 제품 관점에서는 `local-draft`와 실제 provider 결과를 나란히 비교할 수 있어야 합니다. 사용자는 “더 좋은 문장”만 보는 것이 아니라, 그 결과를 만들기 위해 어떤 경계가 열렸는지도 함께 봐야 합니다.

Result surface는 모델 provider가 성공했을 때 `Draft comparison`을 보여줍니다. 이 비교는 같은 preview id, instruction, context snapshot으로 만든 `Local draft baseline`을 모델 결과 옆에 놓는 ephemeral UI입니다.

비교 UI의 원칙:

- 모델 provider가 성공한 뒤에만 baseline을 만든다.
- provider 실패 후에는 자동 baseline으로 전환하지 않는다. 실패 복구는 사용자가 `Use Local Draft`를 직접 눌러야 한다.
- 비교 baseline은 copy 대상이 아니다. 기본 copy target은 현재 result body이며, 비교 UI에는 `Model draft is current copy target.`을 표시한다.
- 사용자가 `Use Baseline`을 누른 뒤에만 local draft baseline이 현재 result와 copy target이 된다.
- model result와 local draft baseline body는 audit/history에 저장하지 않는다.
- baseline 생성 실패는 모델 result를 실패로 바꾸지 않는다.

## Model Call Policy

모델 호출은 read-free command처럼 보일 수 있지만, 외부 provider로 원문을 보내는 순간 privacy boundary가 바뀝니다.

그래서 policy 용어상 파일 쓰기나 메시지 전송과 같은 `external-write`는 아니더라도, UI에서는 별도 network/provider consent가 필요합니다.

현재 command palette는 external provider가 active인 경우 `Run Preview`를 바로 실행하지 않고 `Provider consent required` 상태를 먼저 보여줍니다. 이 상태에서는 다음이 보장되어야 합니다.

- source text는 아직 provider로 전송되지 않았다.
- preview execution도 아직 완료 상태로 바뀌지 않는다.
- provider generate 함수는 호출되지 않는다.
- 사용자가 `Grant Provider Consent`를 누른 뒤 같은 preview를 다시 실행해야 한다.
- consent는 현재 preview 실행에 대한 동의이며, provider settings의 영구 설정을 의미하지 않는다.
- consent token은 provider kind와 preview id가 일치해야 하며, 실제 adapter가 붙기 전까지 이 contract를 유지한다.
- provider call 전/후 UI에서 prompt 저장 여부와 result 저장 여부를 명시한다.

최소 표시 항목:

- `Provider`: `Local draft`, `Local Model Beta`, `External model`
- `Output`: `Rule draft`, `Model draft`, `Diagnostic`
- `Network`: `Not sent`, `Local only`, `Sent to provider`
- `Source`: `Instruction only`, `Selection preview`, `Clipboard preview`
- `Prompt storage`: `Not stored`
- `History`: `Metadata only`
- `Result storage`: `Ephemeral`, 이후 명시 opt-in 전까지 raw 저장 없음

첫 구현에서는 provider call이 자동으로 Copy, File Write, Slack/Email 전송으로 이어지면 안 됩니다. 모델은 초안을 만들고, 실행은 preview/runtime policy가 다시 판단합니다.

Result surface는 model output 여부도 별도 경계로 표시합니다.

- `Rule draft`: local deterministic fallback입니다. 빠르고 무료이지만 실제 AI 판단이나 고급 추론 결과로 보이면 안 됩니다.
- `Model draft`: local/external model이 만든 초안입니다. 더 자연스러운 문장 품질을 기대할 수 있지만 사실성과 톤 검토가 필요합니다.
- `Diagnostic`: 테스트와 하네스 검증용 provider입니다.

## API Key Policy

API key가 필요한 provider는 기능보다 저장/삭제 경계를 먼저 정해야 합니다.

초기 정책:

- API key는 source text, prompt, model response와 같은 데이터와 함께 저장하지 않는다.
- UI에는 key 원문을 다시 표시하지 않고 masked 상태만 보여준다.
- key 삭제는 provider 비활성화와 별개로 독립 action이어야 한다.
- key가 없으면 external model provider는 `Planned` 또는 `Not configured` 상태에 머문다.
- key가 있어도 network consent 없이 model call을 시작하지 않는다.
- audit/history에는 key 존재 여부, provider kind, network consent 상태 같은 metadata만 남긴다.
- key 저장 위치는 [Secure Storage Decision](./secure-storage.md)을 따른다.

Settings UI는 이를 반영해 external model provider의 credential 상태를 `Not configured`, `Saved`, `Secure store unavailable`, `Access failed` 중 하나로 표시하고, `Consent: Required before call`을 별도로 유지합니다. 이것은 provider 호출 가능 상태가 아니라 준비해야 할 경계 목록입니다.

현재 결정은 OS native credential store를 기본 저장소로 쓰는 것입니다.

- macOS: Keychain Services
- Windows: Credential Manager
- Linux: zbus Secret Service

Tauri Store, SQLite, audit/history, app config 파일에는 API key 원문을 저장하지 않습니다. Tauri Stronghold는 기본값이 아니라 app-managed vault가 필요한 특수 상황에서만 다시 검토합니다.

Native credential command는 먼저 metadata-only contract로 추가합니다.

- `save_provider_credential`
- `get_provider_credential_status`
- `delete_provider_credential`
- `prepare_external_model_call`

이 command들은 raw API key를 frontend로 반환하지 않습니다. production store는 `keyring = "4"`의 `v1` feature로 OS native keyring에 저장합니다. OS store가 없으면 `secure-store-unavailable`, OS store 접근이 거부되거나 잠긴 경우에는 `credential-access-failed`로 응답합니다. plaintext file이나 app config fallback은 만들지 않습니다. test fake store는 save/status/delete contract 검증용으로만 사용합니다.

Settings UI는 이 command surface에 연결되어 있습니다.

- `Check`는 native status command를 호출한다.
- `Save`는 입력된 API key를 native command로 전달하지만, React controlled state에 저장하지 않고 시도 후 입력 필드를 비운다.
- `Delete`는 provider 비활성화와 독립된 credential 삭제 action이다.
- OS store가 unavailable이면 UI는 `Secure store unavailable. Plaintext fallback disabled.`를 표시한다.
- OS store 접근에 실패하면 UI는 `Credential access failed. Provider calls stay disabled.`를 표시한다.
- unavailable 상태에서는 `Saved in OS secure storage`나 `Use provider`를 표시하지 않는다.
- configured 상태에서도 provider adapter와 network consent가 별도로 준비되기 전에는 `Use provider`를 표시하지 않는다.

## Native Model Preflight

첫 external model adapter는 실제 네트워크 호출 전에 Rust native preflight를 통과해야 합니다.

`prepare_external_model_call`은 모델 호출 자체가 아니라 호출 가능 여부를 확인하는 metadata-only command입니다.

입력 경계:

- model provider kind: 현재 `openai-compatible-planned`
- credential slot: 현재 `default`
- preview id
- network consent preview id
- network consent provider kind

동작 경계:

- consent preview id와 provider kind가 맞지 않으면 OS credential store를 읽지 않는다.
- consent가 없거나 mismatch이면 `consent-required`를 반환한다.
- matching consent 이후에만 `read_provider_credential_for_model_call` helper를 통해 key read를 시도한다.
- key가 있어도 raw key는 반환하지 않고 `canCall: true`, `credentialRead: true`, `networkCallStarted: false` 같은 metadata만 반환한다.
- key가 없으면 `credential-not-configured`, OS store가 없으면 `secure-store-unavailable`, OS 접근 실패는 `credential-access-failed`로 반환한다.
- command 자체는 실제 provider HTTP 요청을 시작하지 않는다.
- frontend provider helper는 browser preview fallback을 call-ready로 믿지 않는다.
- credential missing/unavailable/access-failed는 사용자 조치가 가능한 고정 메시지로만 UI에 전달하고, 예상하지 못한 provider error는 generic message로 sanitization한다.

이 preflight의 역할은 “external provider가 준비됐다”를 Settings UI에 표시하는 것이 아니라, 실제 adapter가 붙을 때 model call 직전의 native credential boundary를 고정하는 것입니다.

Frontend provider wrapper는 `createOpenAiCompatibleTextResultProvider`로 분리했습니다. 이 wrapper는 기존 `generateTextResult`의 network consent gate를 먼저 통과한 뒤 native preflight를 호출합니다. Native preflight가 다음 조건을 모두 만족할 때만 실제 model adapter function을 실행합니다.

- `canCall: true`
- `credentialRead: true`
- `networkTransfer: true`
- `networkCallStarted: false`

따라서 preflight가 success처럼 보이더라도 이미 network call을 시작했다고 표시하거나 credential read metadata가 닫혀 있으면 adapter는 실행되지 않습니다.

## Native HTTP Adapter Contract

`run_openai_compatible_text_model`은 OpenAI-compatible text model call의 native execution boundary입니다.

현재 상태:

- command는 Tauri invoke handler에 등록되어 있다.
- frontend default OpenAI-compatible adapter는 이 command를 호출한다.
- production HTTP client는 `reqwest` blocking client와 Rustls TLS feature로 연결되어 있다.
- Settings UI에서는 external provider가 아직 planned 상태라 기본 사용자 흐름에서 선택되지 않는다.
- production HTTP client를 사용할 수 없으면 native model command는 consent를 확인한 뒤에도 OS credential store를 읽지 않는다.
- fake HTTP client test로 request construction, retry, partial, error redaction만 검증한다.

이 command가 preflight와 별도로 다시 검증하는 이유는 frontend preflight success를 신뢰하지 않기 위해서입니다. 실제 model call command는 항상 자체적으로 다음을 다시 확인합니다.

- model provider kind가 `openai-compatible-planned`인지
- endpoint kind가 현재 허용된 `openai-api`인지
- command가 text result command인지
- model name이 reviewed allowlist에 있고 prompt가 비어 있거나 과도하게 크지 않은지
- credential slot이 허용된 `default`인지
- network consent preview id와 provider kind가 현재 preview/provider와 일치하는지
- credential read grant가 credential provider kind와 model provider consent provenance를 모두 보존하는지
- matching consent 이후에만 OS credential store를 읽는지
- production HTTP client가 unavailable이면 OS credential store read 전에 닫히는지

HTTP request contract:

- endpoint는 현재 `https://api.openai.com/v1/chat/completions` placeholder로 고정한다.
- endpoint kind는 `openai-api`만 허용한다. 다른 OpenAI-compatible endpoint는 endpoint policy와 credential scope가 생기기 전까지 invalid로 닫는다.
- frontend default model은 임시로 `gpt-5-mini`를 사용한다. 이 값은 무료 보장을 의미하지 않으며 provider settings가 생기면 사용자 설정으로 옮긴다.
- native model allowlist는 `gpt-5-mini`, `gpt-5-nano`, `gpt-4.1-mini`, `gpt-4.1-nano`만 허용한다.
- timeout metadata는 20초로 고정한다.
- max attempts는 2회로 고정한다.
- transient error는 timeout, rate limit, network failure만 retry한다.
- auth failure, bad request, invalid response, unavailable adapter는 retry하지 않는다.
- credential은 `Authorization: Bearer ...` header 구성에만 사용하고 response/result로 serialize하지 않는다.
- request body에는 model과 messages만 넣고, native result에는 request body/prompt/source/raw response를 넣지 않는다.
- request/response debug output도 authorization, prompt, provider response body를 redaction한다.

Native result contract:

- success는 `ready` 또는 `partial`과 사용자에게 보여줄 `body`만 반환한다.
- non-stop finish reason은 `partial`로 취급한다.
- failure는 `detailCode`, `attempts`, `retryable` metadata만 반환한다.
- raw provider error string, HTTP body, prompt, source text, API key는 반환하지 않는다.
- frontend sanitizer는 고정된 사용자 조치 메시지만 통과시키고 그 외 provider error는 generic message로 바꾼다.

이 단계는 실제 provider 품질 검증이 아니라 provider 연결의 안전한 모양을 고정하는 작업입니다. 실제 provider 품질 평가는 provider settings에서 endpoint/model을 명시적으로 보여주고, 사용자가 key와 per-preview network consent를 설정한 뒤 별도 manual smoke test로 진행해야 합니다.

## Native Ollama Adapter Contract

`run_ollama_text_model`은 Local Model Beta의 native execution boundary입니다.

현재 상태:

- command는 Tauri invoke handler에 등록되어 있다.
- Settings UI에서 `Local Model Beta`를 선택하면 frontend provider가 이 command를 호출한다.
- Settings UI에서 `Check Ollama`를 누르면 native `get_ollama_model_status` command가 `/api/tags`로 readiness를 확인한다.
- production HTTP client는 `reqwest` blocking client를 사용하지만 endpoint는 native 내부 `127.0.0.1:11434/api/chat`로 고정한다.
- frontend는 endpoint URL을 넘기지 않고 `endpointKind: "ollama-local"` metadata만 넘긴다.
- external network consent, OS credential store, API key preflight를 사용하지 않는다.
- fake HTTP client test로 status check, request construction, unavailable, missing model, partial, error redaction을 검증한다.
- result comparison test로 모델 결과와 local draft baseline이 같은 request snapshot에서 생성되고, raw body가 audit에 저장되지 않는지 검증한다.

이 command가 external provider와 분리되어야 하는 이유는 “로컬 서버 요청”과 “외부 provider 전송”의 사용자 의미가 다르기 때문입니다. Ollama 호출은 앱 프로세스 밖의 로컬 프로세스로 prompt를 보내지만, 외부 provider로 보내지는 않습니다. UI 문구는 이 둘을 섞지 않아야 합니다.

Ollama request contract:

- provider kind는 `ollama-planned`만 허용한다.
- endpoint kind는 `ollama-local`만 허용한다.
- 실제 endpoint는 native 내부 `http://127.0.0.1:11434/api/chat`로 고정한다.
- command는 text result command만 허용한다.
- model name은 reviewed allowlist만 허용한다. 현재 후보는 `llama3.2`, `gemma3`, `gpt-oss:20b`다.
- prompt는 비어 있거나 과도하게 길면 invalid로 닫는다.
- request body에는 model, messages, `stream: false`, bounded options만 넣는다.
- native result에는 request body, prompt, source text, raw Ollama JSON, raw provider error body를 넣지 않는다.
- request/response Debug output은 prompt와 assistant body를 redaction한다.

Ollama readiness contract:

- provider kind는 `ollama-planned`만 허용한다.
- endpoint kind는 `ollama-local`만 허용한다.
- 실제 status endpoint는 native 내부 `http://127.0.0.1:11434/api/tags`로 고정한다.
- model name은 chat request와 같은 reviewed allowlist를 사용한다.
- `llama3.2`와 `llama3.2:latest`는 같은 설치 모델로 판단한다.
- success는 `ready`, missing model은 `model-missing`, 서버 미실행/timeout/invalid response는 `unavailable`로 표시한다.
- native result에는 설치된 모델 이름 목록, raw tags response, raw error body를 넣지 않는다.
- frontend는 malformed status metadata를 readiness로 받아들이지 않는다.

Ollama result contract:

- success는 `ready` 또는 `partial`과 사용자에게 보여줄 `body`만 반환한다.
- failure는 `detailCode`, `attempts`, `retryable` metadata만 반환한다.
- `ollama-unavailable`과 `ollama-http-unavailable`은 “Ollama is not running on this computer.”로 표시한다.
- `ollama-model-missing`은 “Ollama model is not installed.”로 표시한다.
- 예상하지 못한 local model error는 generic sanitized message로 바꾼다.
- 실패 후 자동 `local-draft` fallback은 하지 않는다. 사용자가 `Use Local Draft`를 직접 선택한다.

## Next Checks

- provider result comparison UI를 `local-draft`와 실제 adapter provider 결과에 맞춰 설계한다.
- Local Model Beta manual smoke test를 추가한다: Ollama 실행 안 됨, 모델 없음, `llama3.2` 설치 후 transform 성공.
- Linux Secret Service unavailable case를 manual check한다.
- provider endpoint/model settings를 OS secure storage policy와 분리해서 저장할지 결정한다.
- OpenAI-compatible provider를 Settings UI에서 planned에서 opt-in beta로 여는 조건을 정한다.
- rate limit retry에서 `Retry-After`를 존중할지 결정한다. 현재는 2회 bounded retry만 수행한다.
