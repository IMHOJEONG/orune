# 11 Local Model Ollama Beta

Local Model Beta, Ollama adapter, local model UI, localhost provider policy를 바꿀 때 확인합니다.

## Required Questions

- [x] Ollama command가 external provider preflight나 OS credential store를 사용하지 않는가?
- [x] external network consent와 local model execution consent 의미가 UI에서 섞이지 않는가?
- [x] frontend가 임의 endpoint URL을 넘기지 않고 native가 localhost endpoint를 고정하는가?
- [x] endpoint kind가 `ollama-local`인지 native에서 검증하는가?
- [x] model name이 reviewed allowlist에 있는지 native에서 검증하는가?
- [x] prompt가 비어 있거나 과도하게 길면 native에서 invalid로 닫는가?
- [x] request body, prompt, source text, raw Ollama response, raw error body가 result/audit/history에 저장되지 않는가?
- [x] Debug output에서 request body와 assistant body가 redaction되는가?
- [x] Settings가 Local Model Beta를 무료 외부 API처럼 표현하지 않는가?
- [x] Settings가 Ollama 앱과 모델 설치가 필요하다는 점을 보여주는가?
- [x] browser preview에서 local model runtime unavailable 상태를 고정 메시지로 보여주는가?
- [x] Settings status check가 `/api/tags`를 native localhost 고정 endpoint로만 호출하는가?
- [x] readiness result가 설치 모델 목록이나 raw tags response를 저장/노출하지 않는가?
- [x] malformed readiness metadata를 frontend가 ready 상태로 받아들이지 않는가?
- [x] 모델 성공 후 comparison baseline이 같은 preview/request snapshot으로 생성되는가?
- [x] provider 실패 후 comparison baseline이 자동 fallback처럼 표시되지 않는가?
- [x] comparison baseline 선택이 `Use Baseline` 사용자 action으로만 현재 copy target을 바꾸는가?
- [x] model draft와 local draft baseline body가 audit/history에 저장되지 않는가?

## Required Tests

- [x] native Ollama success -> localhost request constructed, no credential read, no external network transfer
- [x] unsupported endpoint/model -> local call count 0
- [x] Ollama unavailable -> fixed sanitized detail code, call not started
- [x] Ollama model missing -> fixed sanitized detail code, no raw error
- [x] native result Debug excludes assistant body
- [x] native request Debug excludes prompt/source text
- [x] frontend default adapter outside Tauri -> fixed unavailable error
- [x] frontend rejects malformed native success metadata
- [x] frontend sanitizer allows only fixed local model error messages
- [x] Settings renders Local Model Beta as selectable beta, not planned external provider
- [x] Settings renders `Check Ollama` setup status without claiming readiness before check
- [x] App lets the user select Local Model Beta from Settings
- [x] native Ollama status check -> `/api/tags`, no credential read, no external network transfer
- [x] native Ollama status check maps model missing without starting a chat request
- [x] native Ollama status check rejects unsupported endpoint/model before local call
- [x] frontend rejects malformed native readiness metadata
- [x] Local Model Beta success renders `Draft comparison`
- [x] Local Model Beta comparison provider receives the same preview id, instruction, and context snapshot as the model provider
- [x] Local Model Beta failure does not create or display comparison baseline before explicit fallback
- [x] `Use Baseline` switches current result to local draft without storing draft bodies in audit before or after selection

## Manual Smoke Tests

- [ ] Click `Check Ollama` without Ollama running and confirm `Ollama is not running on this computer.`
- [ ] Click `Check Ollama` with Ollama running but without `llama3.2` installed and confirm `Install the model with: ollama pull llama3.2`
- [ ] Run `ollama pull llama3.2`, select Local Model Beta, transform text, and confirm a real model draft appears.
- [ ] Confirm result surface says `Local model draft. Sent only to local Ollama.`
- [ ] Confirm `Draft comparison` shows model draft beside `Local draft baseline`.
- [ ] Confirm copy target text says `Model draft is current copy target.`
- [ ] Click `Use Baseline` and confirm the main result changes to `Local rule draft`.
- [ ] Confirm audit/history do not store prompt, source text, raw model response, or local error body.

## Required Commands

```bash
cargo test -p orune-desktop ai
bun test apps/desktop/src/lib/ollama-model-provider.test.ts apps/desktop/src/features/settings/SettingsPanel.test.tsx apps/desktop/src/app/App.test.ts
cargo fmt --all --check
bun run check
bun run harness
bun run --cwd apps/desktop build
```

## Notes

Local Model Beta means no API key and no external provider call. It does not mean the work is fully in-process or cloud-free by magic: Orune sends the prompt to the local Ollama HTTP server on the user's computer. Keep UI language precise: external provider is not used, but the local Ollama process receives the prompt.
