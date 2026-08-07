# 01 Before Work

작업을 시작하기 전 기준선을 고정합니다.

## Repository State

- [ ] `git status --short`로 기존 변경사항을 확인한다.
- [ ] 현재 변경사항이 사용자 작업인지, 이전 작업 잔여물인지 구분한다.
- [ ] 기존 사용자 변경을 되돌리지 않는다.
- [ ] 작업 대상 파일과 관련 문서를 먼저 읽는다.
- [ ] `todo.md`에서 현재 작업의 위치를 확인한다.

## Scope

- [ ] 이번 작업의 목적을 한 문장으로 적을 수 있다.
- [ ] 변경 범위가 feature, policy, UI, native, docs 중 어디인지 구분했다.
- [ ] unrelated refactor를 섞지 않는다.
- [ ] generated file을 바꾸는 경우 generator도 함께 확인한다.

## Baseline Commands

작업 전 기준선이 필요할 때 실행합니다.

```bash
git status --short
git log --oneline -6
```

위험도가 큰 작업이면 시작 전에도 실행합니다.

```bash
bun run check
bun run harness
```
