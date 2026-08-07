# 05 Sub-agent Review

하위 에이전트는 구현 책임자가 아니라 검토자입니다.

## When To Use

- [ ] safety-sensitive 변경 전 리스크 체크리스트 생성
- [ ] 구현 후 read-only 교차 검증
- [ ] docs와 실제 구현의 불일치 확인
- [ ] harness/policy/capability/approval/native mirror drift 확인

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
