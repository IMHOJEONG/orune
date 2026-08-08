# 07 Provider Credential Storage

Provider API key 저장과 external model provider 연결은 safety-sensitive 작업입니다.

## Required Questions

- [x] API key가 OS credential store 밖으로 저장되지 않는가?
- [x] Tauri Store, SQLite, audit, harness trace, console log에 API key가 남지 않는가?
- [x] frontend로 raw API key를 반환하는 Tauri command가 없는가?
- [x] provider credential read가 matching preview id와 network consent 이후에만 발생하는가?
- [x] keychain unavailable 상태가 plaintext fallback으로 이어지지 않는가?
- [x] OS keyring 접근 실패가 raw platform error string을 UI result로 노출하지 않는가?
- [x] credential configured 상태가 provider ready 상태로 자동 승격되지 않는가?
- [x] Settings UI가 "저장됨"과 "provider call 가능"을 혼동시키지 않는가?
- [x] key 삭제가 provider 비활성화와 독립 action으로 제공되는가?
- [x] Stronghold 또는 Store 표현이 OS secure storage처럼 과장되지 않는가?
- [x] docs가 아직 구현되지 않은 저장 기능을 이미 동작하는 것처럼 말하지 않는가?

## Required Tests

- [x] Rust credential adapter mock test
- [x] no command returns raw key test
- [x] no API key serialization in app settings/history/audit test
- [x] provider call requires network consent before credential read test
- [x] keychain unavailable disables external provider test
- [x] keyring error mapping sanitization test
- [x] Settings masking/delete UI test
- [x] configured credential does not enable provider UI test

## Required Commands

```bash
bun run check
bun run harness
```

Provider credential native code가 추가되면 OS별 manual check도 기록합니다.

```bash
bun run --cwd apps/desktop build
cargo test -p orune-desktop
```
