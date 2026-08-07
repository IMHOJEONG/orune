# 05 Sub-agent Review

하위 에이전트는 구현 책임자가 아니라 검토자입니다.

## When To Use

- [ ] safety-sensitive 변경 전 리스크 체크리스트 생성
- [ ] 구현 후 read-only 교차 검증
- [ ] docs와 실제 구현의 불일치 확인
- [ ] harness/policy/capability/approval/native mirror drift 확인

## Agent Assignment Ledger

작업 시작 시 하위 에이전트 상태를 짧게 기록합니다.

```text
active reviewers: 0
assigned reviewers: 1
imported review prompts: 6
blocked reviewer attempts: 2
scope: external-write provider/action scope policy, read-only
latest result: external-write scope review completed; stale Rust import finding was already fixed, residual provider/action mismatch test was added in TS and native mirror
```

## Current Closure

- [x] 최신 하위 에이전트 finding을 실제 워크스페이스 기준으로 재확인했다.
- [x] stale finding은 이미 수정된 Rust import 문제였음을 확인했다.
- [x] 유효한 residual risk인 provider/action mismatch test를 TS와 native mirror에 추가했다.
- [x] `bun run check`와 `bun run harness` 통과 후 커밋했다.
- [x] 후속 정리 parent TODO를 완료 처리했다.

원칙:

- [ ] 동시에 열어 두는 하위 에이전트는 1-2개를 기본값으로 한다.
- [ ] safety-sensitive 변경은 read-only reviewer 1개 이상을 배정한다.
- [ ] spawn 도구가 없거나 이미 종료된 결과만 있으면 `imported review prompt/result`로 표시한다.
- [ ] 하위 에이전트가 수정한 파일과 메인 에이전트가 수정한 파일은 커밋에서 가능한 한 분리한다.
- [ ] 같은 파일을 양쪽이 건드렸다면 final summary에 mixed file을 명시한다.

## Review Prompt Shape

```text
읽기 전용으로 검토해줘.
프로젝트: /Users/coder/Desktop/project/orune
변경 요약: ...
초점: ...
코드 수정 없이 findings 또는 No Findings와 잔여 리스크를 알려줘.
```

## How To Judge Findings

- [ ] 하위 에이전트 결과를 그대로 믿지 않는다.
- [ ] 현재 로컬 파일을 다시 읽는다.
- [ ] finding이 stale인지 실제인지 확인한다.
- [ ] 유효한 finding은 수정하고 테스트를 다시 돌린다.
- [ ] stale finding은 이유를 기록하고 재검토를 요청한다.

## Completion Standard

- [ ] unresolved blocker가 없다.
- [ ] stale finding은 최신 파일 기준으로 반박했다.
- [ ] 수정 후 `bun run check`와 필요한 harness/build를 다시 통과했다.
