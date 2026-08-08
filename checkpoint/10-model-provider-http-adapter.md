# 10 Model Provider HTTP Adapter

OpenAI-compatible provider HTTP adapter, request/response sanitization, timeout, retry policy를 바꿀 때 확인합니다.

## Required Questions

- [x] frontend adapter가 API key를 직접 받지 않는가?
- [x] native command가 preflight success를 신뢰하지 않고 consent/provider/preview를 다시 검증하는가?
- [x] consent가 없거나 mismatch이면 credential read와 HTTP call을 모두 하지 않는가?
- [x] matching consent와 available HTTP client가 모두 준비된 뒤에만 OS credential store read를 수행하는가?
- [x] credential은 native 내부 authorization 구성에만 쓰이고 result로 serialize되지 않는가?
- [x] request body, prompt, source text, raw provider response, raw provider error가 result/audit/history로 전달되지 않는가?
- [x] timeout, rate limit, network failure만 retryable로 분류하는가?
- [x] auth failure, bad request, invalid response, unavailable adapter는 retry하지 않는가?
- [x] partial provider output은 사용 가능한 `partial` result로 남기는가?
- [x] production HTTP client가 붙기 전에는 unavailable로 닫혀 있는가?
- [x] production HTTP client unavailable 상태에서는 credential read 전에 닫히는가?

## Required Tests

- [x] no consent -> credential read count 0, HTTP request count 0
- [x] unavailable HTTP client -> credential read count 0, HTTP request count 0
- [x] matching consent -> credential read count 1, sanitized HTTP request is constructed
- [x] transient timeout -> retry once without rereading credential
- [x] auth failure -> no retry, fixed sanitized detail code only
- [x] non-stop finish reason -> partial result
- [x] serialized native result excludes API key and prompt/source text
- [x] frontend default adapter outside Tauri -> fixed unavailable error
- [x] frontend sanitizer allows only fixed provider HTTP error messages

## Required Commands

```bash
cargo test -p orune-desktop ai
bun test apps/desktop/src/lib/external-model-provider.test.ts apps/desktop/src/lib/text-result-provider.test.ts
cargo fmt --all --check
bun run check
bun run harness
bun run --cwd apps/desktop build
```

## Notes

`run_openai_compatible_text_model` is the native model-call boundary, but the production HTTPS client is intentionally unavailable in the first contract slice. The next slice should connect a proven HTTPS client under this contract and add tests for parsing raw provider responses into sanitized `OpenAiCompatibleHttpResponse` values.
