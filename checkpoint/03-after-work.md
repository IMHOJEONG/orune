# 03 After Work

작업 완료 전 최종 확인 목록입니다.

## Required Checks

- [ ] `git diff --check`
- [ ] `git diff --stat`
- [ ] `git status --short`
- [ ] `bun run check`

하네스, policy, command preview, approval, execution, agent routing, native adapter 변경이면:

- [ ] `bun run harness`

desktop UI 변경이면:

- [ ] `bun run --cwd apps/desktop build`

## Review

- [ ] 변경 파일이 작업 목적에 맞게 좁게 묶여 있다.
- [ ] 테스트가 새 동작 또는 회귀 위험을 직접 검증한다.
- [ ] docs/study/todo가 실제 구현과 어긋나지 않는다.
- [ ] generated logs 또는 local artifacts가 커밋 대상에 들어가지 않았다.
- [ ] 하위 에이전트 findings가 있으면 실제 파일 기준으로 검증했다.

## Commit Readiness

커밋 전:

```bash
git diff --check
git status --short
git diff --stat
```

커밋 후:

```bash
git status --short
git log --oneline -6
```
