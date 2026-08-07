# Harness Engineering

## What We Learned

하네스 엔지니어링은 테스트 하나를 추가하는 일이 아니다. AI나 agent가 실제 OS 상태를 바꾸기 전에, 그 행동을 예측 가능한 입력과 정책으로 검증하는 작업 방식이다.

Orune에서 하네스는 다음 질문에 답해야 한다.

- 어떤 command가 proposal 되었는가?
- risk 분류가 맞는가?
- capability가 없으면 차단되는가?
- file scope, path traversal, same-prefix path가 안전한가?
- approval-required command가 승인 없이 실행되지 않는가?
- blocked command가 approve/execute UI를 통과하지 않는가?

## Useful Pattern

처음부터 실제 OS adapter를 붙이지 않는다.

좋은 순서:

```text
Fixture
-> Planner
-> Policy Reviewer
-> Dry-run Executor
-> Observer
-> Report
```

실제 파일, 클립보드, 스크린샷은 나중이다. 먼저 command/risk/approval 모델이 흔들리지 않게 만든다.

## Current Orune Shape

- 대표 policy case는 `packages/shared/src/fixtures/command-preview-cases.json`에 둔다.
- `packages/command-preview`는 TypeScript source of truth다.
- `packages/harness`는 shared fixture를 scenario로 사용한다.
- Rust native preview는 shared fixture parity test로 drift를 잡는다.
- root `bun run check`는 schema, tests, harness-adjacent package checks, Cargo checks를 함께 실행한다.

## Design Rule

위험한 capability를 편의상 기본으로 주입하지 않는다.

이번 작업에서 실제로 잡은 회귀:

- dropped file context가 `file.write`를 얻으면 안 된다.
- clipboard preview context가 `clipboard.write`를 얻으면 안 된다.
- selected text context가 write capability를 열면 안 된다.
- screenshot reference context가 clipboard/file write capability를 열면 안 된다.
- `Analyze screenshot`이라는 문구만으로 `screenshotSelected=true`가 되면 안 된다.

## When To Add Harness Cases

다음 변경에는 harness 또는 shared fixture case를 추가한다.

- 새 command type
- 새 risk level
- capability 정책 변경
- file scope 정책 변경
- approval/execute 상태 변경
- native mirror behavior 변경
- shortcut이 context capture나 preview flow에 영향을 주는 변경

## Practical Definition Of Done

하네스 관련 변경은 아래를 통과해야 한다.

```bash
bun run check
bun run harness
```

UI가 같이 바뀌면 추가로:

```bash
bun run --cwd apps/desktop build
```
