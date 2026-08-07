# 06 Next Work Candidates

현재 다음 작업 후보와 시작 전 확인 포인트입니다.

## PermissionPanel Integration Test

- 실제 DOM shortcut/preview 생성 후 side panel 갱신 확인
- shortcut이 context/capability를 자동 attach하지 않는지 확인
- `PermissionPanel`이 표시 전용 상태를 유지하는지 확인

Required:

```bash
bun run --cwd apps/desktop test
bun run check
```

## Blocked Reason Detail

- missing capability, file scope, user-selected screenshot failure를 구분 표시
- reason detail이 민감 원문 context를 저장하지 않는지 확인
- blocked preview에 approve/execute action이 노출되지 않는지 확인

Required:

```bash
bun run --cwd apps/desktop test
bun run harness
bun run check
```

## SQLite Local History Schema

- session audit log와 persistent history 경계 정의
- 민감정보 미저장 기준 정의
- retention/delete/export 정책 정의
- migration test 전략 정의

Required:

```bash
bun run check
```

## Native OS Adapter

- adapter는 policy를 판단하지 않고 context/execution primitive만 제공
- shortcut 직후 자동 capture 금지
- clipboard/file/screenshot 권한은 명시 액션 또는 approval gate와 연결

Required:

```bash
cargo test -p orune-desktop
bun run check
bun run harness
```
