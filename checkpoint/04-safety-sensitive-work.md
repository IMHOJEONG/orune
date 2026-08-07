# 04 Safety Sensitive Work

다음 영역은 항상 safety-sensitive로 취급합니다.

- command preview와 command classification
- policy, risk, approval, capability, file scope
- shortcut entry flow
- clipboard, file, screenshot, notification, external write
- preview registry, approval state, execution state
- audit/history
- harness agent routing, message queue, retry, pending messages
- native Tauri command와 OS adapter

## Required Safety Questions

- [ ] blocked command가 approve/execute affordance를 노출하지 않는가?
- [ ] approval-required command가 approval 없이 execute-ready가 되지 않는가?
- [ ] previewId와 instruction mismatch가 차단되는가?
- [ ] missing capability가 blocked 또는 missing 상태로 표시되는가?
- [ ] capability가 있다고 file scope가 우회되지 않는가?
- [ ] path traversal이 차단되는가?
- [ ] same-prefix sibling path가 wildcard scope를 우회하지 않는가?
- [ ] screenshot은 `screenshotSelected` 또는 user-selected reference 없이 허용되지 않는가?
- [ ] shortcut이 capability/context acquisition으로 승격되지 않는가?
- [ ] UI panel이 표시 전용인지, 권한 발급/승인/실행 버튼인지 명확한가?
- [ ] audit log에 민감한 원문 context가 저장되지 않는가?

## Required Commands

```bash
bun run check
bun run harness
```

UI나 native가 포함되면 추가합니다.

```bash
bun run --cwd apps/desktop build
cargo test -p orune-desktop
```
