# 09 Model Provider Preflight

External model adapter가 실제 network request를 만들기 전에 확인합니다.

## Required Questions

- [x] preflight command가 raw API key를 반환하지 않는가?
- [x] preflight command가 실제 provider HTTP/network call을 시작하지 않는가?
- [x] network consent preview id가 없으면 credential store read를 하지 않는가?
- [x] network consent preview id가 현재 preview와 다르면 credential store read를 하지 않는가?
- [x] network consent provider kind가 현재 model provider와 다르면 credential store read를 하지 않는가?
- [x] matching consent 이후에만 `read_provider_credential_for_model_call` helper를 호출하는가?
- [x] credential missing, unavailable, access failed를 구분하되 platform detail/raw key를 숨기는가?
- [x] browser preview wrapper가 Tauri fallback 문자열을 preflight result로 믿지 않는가?
- [x] frontend provider wrapper가 malformed preflight success를 신뢰하지 않는가?
- [x] preflight success가 Settings/provider UI를 `Ready`로 승격하지 않는가?

## Required Tests

- [x] `cargo test -p orune-desktop credentials`
- [x] missing consent -> `consent-required`, store read count 0
- [x] mismatched consent -> `network-consent-mismatch`, store read count 0
- [x] matching consent -> credential read count 1, raw key absent from serialized result
- [x] missing credential -> `credential-not-configured`, no provider call enabled
- [x] unavailable store -> `secure-store-unavailable`, no plaintext fallback
- [x] frontend wrapper outside Tauri -> unavailable metadata object, not `Preview only: ...`
- [x] provider wrapper -> adapter runs only when `canCall`, `credentialRead`, `networkTransfer`, and `networkCallStarted: false` all hold

## Required Commands

```bash
cargo test -p orune-desktop credentials
bun test apps/desktop/src/lib/external-model-provider.test.ts apps/desktop/src/lib/provider-credentials.test.ts
bun run check
bun run harness
bun run --cwd apps/desktop build
```

## Notes

`prepare_external_model_call` is not a model adapter. It is the native boundary that proves a model adapter may read provider credential metadata after per-preview network consent. It must return `networkCallStarted: false` until a separate provider HTTP adapter is implemented and tested.
