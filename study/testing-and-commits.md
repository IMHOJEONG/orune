# Testing And Commits

## What We Learned

Orune에서는 테스트가 구현 뒤에 붙는 장식이 아니라, 안전 모델을 고정하는 장치다.

작은 변경도 아래 중 하나를 가져야 한다.

- unit test
- shared fixture case
- harness scenario
- native parity test
- explicit documented deferral

## Useful Test Layers

### Shared

- contract enum이 schema에 반영되는지 확인
- shared fixture JSON이 schema shape과 맞는지 확인

### Command Preview

- fixture 전체가 expected command/risk/allowed/approval과 맞는지 확인
- capability missing case를 직접 테스트

### Harness

- scenarios가 shared fixture에서 온 것인지 확인
- agent message queue, pending message, retry, dry-run invariant 검증

### Desktop

- preview registry gate 검증
- CommandPalette context helper 검증
- audit log가 민감정보를 저장하지 않는지 검증
- HistoryPanel 렌더링 검증

### Rust Native

- shared fixture parity
- previewId approval/execute gate
- native context policy
- camelCase UI contract serialization

## Commands To Run

기본:

```bash
bun run check
```

policy, command preview, agent flow 변경:

```bash
bun run harness
```

desktop UI 변경:

```bash
bun run --cwd apps/desktop build
```

schema 변경:

```bash
bun run --cwd packages/shared generate:schema
bun run --cwd packages/shared schema:check
```

## Commit Pattern

좋은 커밋 단위:

- `feat: add clipboard preview context`
- `fix: keep dropped file previews read-only`
- `test: share command preview policy fixtures`
- `feat: generate command preview schema`
- `feat: connect audit history panel`

한 커밋에 섞지 말 것:

- schema generator와 UI panel
- native policy와 docs-only cleanup
- harness runtime과 unrelated CSS

## Pre-commit Sanity Check

커밋 전 확인:

```bash
git status --short
git diff --check
git diff --stat
```

그리고 필요한 검증이 끝난 뒤에만 stage/commit 한다.

## Important Lesson

generated file은 formatter와 충돌할 수 있다. 이번 schema 작업에서 Prettier가 generated JSON을 바꿔 `schema:check`가 실패했다.

교훈:

- generated output은 generator 출력이 기준이다.
- generated file을 format한 뒤에는 generator를 다시 실행한다.
- root check에 freshness check를 넣어 drift를 자동으로 잡는다.
