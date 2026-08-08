# 08 OS Keyring Adapter

Rust direct keyring adapter를 production credential store로 연결할 때 확인합니다.

## Required Questions

- [x] dependency는 desktop native crate에만 추가되었는가?
- [x] Tauri capability/plugin permission이 불필요하게 넓어지지 않았는가?
- [x] `keyring`은 `v1` feature만 사용하고 `cli`/sample/db store feature를 추가하지 않았는가?
- [x] OS store unavailable과 access failed가 plaintext fallback으로 이어지지 않는가?
- [x] platform error string, API key suffix, hash가 command result에 포함되지 않는가?
- [x] save/status/delete/read가 같은 provider entry에 대해 직렬화되는가?
- [x] provider read는 matching preview id와 network consent 후에만 가능한가?
- [x] macOS Keychain test-only service entry 생성/조회/삭제를 확인했는가?
- [ ] Linux Secret Service가 없는 환경에서 crash 없이 degrade하는가?

## Required Tests

- [x] `cargo test -p orune-desktop credentials`
- [x] keyring error mapping sanitization test
- [x] no command returns raw key test
- [x] provider read requires matching network consent test
- [x] Settings configured credential still keeps external provider planned/disabled
- [x] ignored manual OS native store roundtrip test

## Required Commands

```bash
cargo test -p orune-desktop credentials
bun test apps/desktop/src/features/settings/SettingsPanel.test.tsx apps/desktop/src/lib/provider-credentials.test.ts
bun run check
bun run harness
bun run --cwd apps/desktop build
```

## Manual Checks

- 2026-08-08 macOS: `cargo test -p orune-desktop credentials::tests::manual_os_native_store_roundtrip_uses_test_only_service -- --ignored --exact` 통과.
- manual smoke test는 `app.orune.desktop.provider-credentials.manual-check` service를 사용하며 production `openai-compatible:default` credential은 건드리지 않는다.
