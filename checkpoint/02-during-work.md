# 02 During Work

구현 중에는 안전 경계를 흐리지 않는지 계속 확인합니다.

## General

- [ ] 기존 패턴과 contract를 먼저 사용한다.
- [ ] 중복 policy map을 만들지 않고 shared/generated contract를 우선한다.
- [ ] command preview, policy, approval, execution 경계를 섞지 않는다.
- [ ] UI는 표시 전용인지, 실제 capability/approval/execution을 발생시키는지 구분한다.
- [ ] context attach는 명시적 사용자 액션을 통해서만 수행한다.

## Tests While Iterating

변경한 영역에 맞춰 좁은 테스트를 먼저 돌립니다.

```bash
bun run --cwd packages/shared check
bun run --cwd packages/shared test
bun run --cwd packages/command-preview test
bun run --cwd apps/desktop test
cargo test -p orune-desktop
```

하네스 시나리오와 관련되면 바로 확인합니다.

```bash
bun run harness
```

## Generated Contracts

- [ ] `packages/shared/src/contracts.ts`를 바꾸면 schema를 재생성한다.
- [ ] generated schema 변경은 의도된 값 변경인지 diff로 확인한다.
- [ ] Rust mirror와 TS policy가 같은 generated/shared source를 보고 있는지 확인한다.

```bash
bun run --cwd packages/shared generate:schema
bun run --cwd packages/shared schema:check
```
