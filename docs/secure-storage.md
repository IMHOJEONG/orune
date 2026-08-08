# Secure Storage Decision

조사일: 2026-08-08

이 문서는 Orune이 external model provider의 API key를 어디에 저장할지 결정하고, 현재 구현 경계를 기록합니다. 결론은 간단합니다.

```text
API key 기본 저장소는 OS native credential store로 한다.
SQLite, Tauri Store, audit/history, app config 파일에는 API key 원문을 저장하지 않는다.
```

## Decision

Orune desktop의 API key 저장은 Rust native layer에서 `keyring` 계열 adapter를 통해 OS credential store에 위임합니다.

첫 구현 경로는 direct Rust adapter입니다. `tauri-plugin-keyring-store` 같은 community plugin은 API shape가 맞더라도 dependency review, permission review, command surface review 이후에만 도입 후보로 봅니다. Store plugin이나 Stronghold plugin을 API key 저장소처럼 바로 연결하지 않습니다.

대상 mapping:

| OS | Primary storage | Orune role |
| --- | --- | --- |
| macOS | Keychain Services | provider key 저장, 조회, 삭제 |
| Windows | Credential Manager | provider key 저장, 조회, 삭제 |
| Linux | zbus Secret Service | provider key 저장, 조회, 삭제 |

`keyring` crate의 v1 interface는 macOS에서는 Keychain Services, Windows에서는 Windows Credential Manager, Unix 계열에서는 Secret Service를 자동 선택한다고 설명합니다. Orune은 `keyring = "4"`의 `v1` feature를 desktop crate에만 추가해 이 경로를 사용합니다. `cli` feature와 app-managed store feature는 추가하지 않습니다.

검토 결과:

- `keyring` 4.1.6은 Rust 1.88.0 이상을 요구한다. 현재 개발 환경은 이를 만족하지만 CI/배포 builder도 같은 기준을 만족해야 한다.
- `v1` feature는 macOS Keychain, Windows Credential Manager, zbus Secret Service를 포함한다.
- Linux는 Secret Service session이 없는 환경에서 unavailable 또는 access-failed로 degrade할 수 있으므로 manual check가 필요하다.
- Tauri capability JSON에는 별도 plugin permission을 추가하지 않는다. OS credential access는 Rust native command 내부에서만 수행한다.

## Why OS Native Store

API key는 사용자가 직접 관리해야 하는 짧은 secret입니다.

OS native credential store를 선택하는 이유:

- 사용자가 이미 신뢰하고 관리하는 OS 계정 경계 안에 저장된다.
- macOS Keychain Access, Windows Credential Manager 같은 OS UI에서 사용자가 key를 확인하거나 삭제할 수 있다.
- 앱이 자체 암호화 파일, master password, recovery flow를 직접 설계하지 않아도 된다.
- SQLite local history와 명확히 분리되어 export/delete/history 정책이 단순해진다.
- provider adapter가 Rust native layer에서 key를 읽고, webview state에는 원문 key를 넘기지 않는 구조를 만들기 쉽다.

## Why Not Tauri Store

Tauri Store plugin은 persistent key-value state를 파일로 저장하는 용도입니다.

Orune에서는 다음만 저장할 수 있습니다.

- selected provider kind
- credential configured 여부
- credential id
- optional user label
- last validation metadata
- network consent preference, 단 이 값은 model call consent를 자동 승인하지 않는다

Tauri Store에는 다음을 저장하지 않습니다.

- API key 원문
- refresh token
- provider prompt
- raw model response
- selected text 또는 clipboard text

## Why Not Stronghold By Default

Tauri Stronghold plugin은 secret/key 저장용 plugin입니다. 하지만 Orune의 첫 external provider API key에는 기본값으로 쓰지 않습니다.

이유:

- Stronghold는 app-managed vault입니다. vault password, reset, recovery, migration UX를 Orune이 직접 책임져야 합니다.
- API key처럼 OS credential manager에 자연스럽게 맞는 secret은 OS native store가 사용자 기대와 더 잘 맞습니다.
- Orune의 현재 제품 방향은 “내 OS 안에서 확인 가능한 개인 작업 버퍼”이므로, 사용자가 OS 도구로 credential을 관리할 수 있는 편이 좋습니다.

Stronghold는 다음 경우에만 다시 검토합니다.

- OS credential store가 없는 환경을 공식 지원해야 할 때
- app-local encrypted vault가 제품적으로 필요한 때
- key material을 단순 API key보다 복잡한 vault primitive로 관리해야 할 때
- mobile target을 본격 지원하면서 OS별 native path와 plugin path를 다시 비교해야 할 때

## Storage Key Shape

Credential store에는 provider별로 분리된 entry를 둡니다.

```text
service: app.orune.desktop.provider-credentials
account: openai-compatible:default
secret: API key bytes
```

초기에는 single external provider slot만 지원하므로 account는 `openai-compatible:default`입니다.

추후 여러 endpoint를 지원할 때는 다음 중 하나로 확장합니다.

```text
openai-compatible:<local-random-id>
openai-compatible:<endpoint-stable-hash>
```

endpoint URL 원문, 조직명, API key suffix는 account 이름에 넣지 않습니다. endpoint 기반 구분이 필요해지면 endpoint URL 원문 대신 stable hash를 account suffix로 사용합니다.

## Runtime Boundary

API key 사용 흐름:

```text
User saves key
-> Native credential adapter writes OS credential store
-> Settings stores metadata-only configured state
-> User runs preview
-> Provider consent required if network is used
-> Native/provider adapter reads key just-in-time
-> Adapter sends request over TLS
-> Key is dropped from local variable after use
-> Audit records provider kind and key-present status only
```

Webview/React state에는 key 원문을 넣지 않습니다. Settings UI가 알아야 하는 것은 다음뿐입니다.

- `Credential: Not configured`
- `Credential: Saved`
- `Credential: Saved in OS secure storage`
- `Credential access failed`
- `Credential: Validation failed`

`Saved in OS secure storage`는 native credential probe가 성공한 뒤에만 표시합니다. 아직 구현되지 않은 상태나 mock 상태에서 이 문구를 제품 UI에 노출하면 안 됩니다.

## Audit And History

Audit/history에는 다음 metadata만 허용합니다.

- provider kind
- credential configured 여부
- credential id 또는 provider slot
- validation status
- write/delete success/failure code

Audit/history에는 다음을 저장하지 않습니다.

- API key 원문
- key suffix
- key 전체 hash
- provider request Authorization header
- prompt
- raw model response
- source text

전체 key hash도 기본 저장하지 않습니다. key hash는 같은 key를 장기 추적하는 identifier가 될 수 있으므로, 진짜 필요해질 때 별도 privacy review 이후 추가합니다.

## Delete Policy

Key 삭제는 provider 비활성화와 분리합니다.

필수 동작:

- `Delete key`는 OS credential store entry를 삭제한다.
- 삭제 후 Settings는 `Credential: Not configured`로 돌아간다.
- 삭제 audit은 key 원문 없이 `provider kind`, `provider slot`, `status`만 남긴다.
- key 삭제는 local history delete와 별개다.
- local history export는 key metadata를 포함하지 않는다. 필요하면 별도 export allowlist review가 필요하다.

## Failure Policy

Credential adapter 실패는 provider call 실패와 구분합니다.

| Failure | UI state | Provider call |
| --- | --- | --- |
| key missing | `Credential: Not configured` | 시작하지 않음 |
| key read denied | `Credential access failed` | 시작하지 않음 |
| key save failed | Settings error | 시작하지 않음 |
| keyring unavailable | `Secure store unavailable` | 시작하지 않음 |
| provider network failed | Result failed | 이미 consent 후 provider call 시도 |

credential read가 실패했는데 `Use Local Draft`를 누르면 외부 network를 열지 않고 local draft로 진행할 수 있어야 합니다.

## Implementation Plan

1. Rust native `credentials` module을 추가한다.
2. 내부 trait를 먼저 만든다. 아래 코드는 방향을 보여주는 pseudo-code이며, 실제 type은 구현 시점에 확정한다.

```rust
trait CredentialStore {
    fn save_provider_key(&self, provider: ProviderCredentialRef, secret: SecretString) -> Result<()>;
    fn read_provider_key(&self, provider: ProviderCredentialRef) -> Result<SecretString>;
    fn delete_provider_key(&self, provider: ProviderCredentialRef) -> Result<()>;
    fn credential_status(&self, provider: ProviderCredentialRef) -> Result<CredentialStatus>;
}
```

3. test fake store로 metadata-only contract를 고정한다.
4. `keyring` 기반 real adapter를 macOS/Windows/Linux에 붙인다.
5. Settings UI는 save/delete/status command만 호출한다.
6. provider adapter는 model call 직전에 native layer에서 key를 읽는다.
7. audit/history forbidden field test에 credential raw fields를 추가한다.

현재 구현 상태:

- `save_provider_credential`, `get_provider_credential_status`, `delete_provider_credential` Tauri command가 추가되었다.
- `prepare_external_model_call` Tauri command가 추가되었다. 이 command는 실제 provider network call을 만들지 않고, matching network consent 이후에만 credential read 가능 여부를 metadata로 확인한다.
- command response는 `providerKind`, `slot`, `service`, `storageKind`, `configured`, `status`, `detailCode`만 반환한다.
- API key request type은 deserialize-only이며 command response로 serialize되지 않는다.
- `keyring = "4"`의 `v1` feature를 desktop crate에만 추가했다.
- production 기본 store는 OS native keyring을 사용한다.
- OS store가 없거나 지원되지 않으면 `secure-store-unavailable`로 degrade하며 plaintext fallback을 만들지 않는다.
- OS store가 잠겼거나 접근 거부/플랫폼 오류가 발생하면 `credential-access-failed`로 degrade하며 platform error string을 UI result에 포함하지 않는다.
- test fake store는 save/status/delete contract 검증용으로만 사용한다.
- provider credential read helper는 preview id와 provider kind가 network consent token과 맞을 때만 store read를 수행한다.
- model preflight command는 consent가 없거나 mismatch이면 store read를 하지 않는다.
- model preflight command는 key를 읽을 수 있어도 raw key 대신 `canCall`, `credentialRead`, `networkCallStarted: false`, `detailCode` 같은 metadata만 반환한다.
- frontend external model provider helper는 preflight `canCall` 이후에만 실제 adapter 함수를 호출한다.
- `run_openai_compatible_text_model` native command는 frontend로 API key를 반환하지 않는다.
- production HTTP client는 `reqwest` 기반으로 연결되어 있다.
- HTTP client가 unavailable로 주입된 테스트/장애 경로에서는 matching consent가 있어도 credential read 전에 `provider-http-unavailable`로 종료한다.
- available HTTP client가 있을 때만 matching consent 이후 native 내부에서 credential을 읽어 HTTP authorization 구성에 사용한다.
- fake HTTP client test가 request construction, retry, partial result, sanitized failure result를 검증한다.
- Settings UI는 status/check/save/delete command를 호출한다.
- Settings UI의 API key 입력은 controlled React state에 넣지 않고, save 시도 후 입력 필드를 비운다. command result에는 key 원문이 포함되지 않는다.
- macOS에서는 test-only service를 사용한 manual smoke test로 save/read/delete roundtrip을 확인했다. production credential account는 건드리지 않았다.

## Tests Required Before Enabling Save

- save/delete/status result에 key 원문이 없다.
- key 원문은 SQLite schema, local history export allowlist, audit event detail에 들어가지 않는다.
- Settings UI는 key 입력 후 key 원문을 다시 렌더링하지 않는다.
- provider call은 key missing이면 시작하지 않는다.
- provider call은 key가 있어도 network consent 없이는 시작하지 않는다.
- key delete 후 provider status가 `Not configured`로 돌아간다.
- Linux Secret Service unavailable case는 crash가 아니라 `Secure store unavailable` 또는 `Credential access failed`로 degrade한다.

완료된 native contract test:

- fake store save/status/delete가 metadata-only result만 반환한다.
- unavailable store가 plaintext fallback 없이 `secure-store-unavailable`을 반환한다.
- keyring error mapping은 `NoEntry`를 not-configured로, `NoDefaultStore`를 unavailable로, locked/denied/platform failures를 access-failed로 매핑한다.
- keyring platform error string은 command result에 포함하지 않는다.
- invalid request가 사용자 입력을 echo하지 않는다.
- credential read는 matching network consent 전에는 store read를 수행하지 않는다.
- matching network consent 이후에만 provider adapter가 credential read helper를 사용할 수 있다.
- external model preflight는 consent 전에는 credential read를 수행하지 않고, success/error result에도 raw key를 포함하지 않는다.
- external model provider factory는 native preflight가 `canCall`을 반환할 때만 adapter를 호출한다.
- native model HTTP command는 consent 전 credential read와 network call을 모두 수행하지 않는다.
- native model HTTP command result는 prompt/source/API key/raw provider error를 serialize하지 않는다.
- Settings UI는 unavailable 상태에서 `Saved in OS secure storage`나 `Use provider`를 렌더링하지 않는다.
- Settings UI는 configured 상태에서도 external provider를 `Ready`로 승격하지 않는다.
- frontend credential command wrapper는 browser preview에서도 raw key를 result로 반환하지 않는다.
- ignored manual OS native store roundtrip test는 test-only service로 실제 OS credential store save/read/delete를 검증한다.

## Sources

- [Rust keyring crate v1 docs](https://docs.rs/keyring/latest/keyring/v1/index.html)
- [Apple: Using the keychain to manage user secrets](https://developer.apple.com/documentation/Security/using-the-keychain-to-manage-user-secrets)
- [Microsoft: Handling Passwords](https://learn.microsoft.com/en-us/windows/win32/secbp/handling-passwords)
- [freedesktop.org Secret Service API](https://specifications.freedesktop.org/secret-service/latest-single/)
- [Tauri Stronghold plugin](https://v2.tauri.app/plugin/stronghold/)
- [Tauri Store JavaScript API](https://v2.tauri.app/reference/javascript/store/)
