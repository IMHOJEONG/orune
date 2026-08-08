# Orune Checkpoints

이 폴더는 Orune에서 매 작업마다 반복해서 확인할 검증 체크포인트를 모아둡니다.

목표는 작업 속도를 늦추는 것이 아니라, 하네스/정책/멀티 에이전트 검증을 빠뜨리지 않게 만드는 것입니다.

## 사용 순서

1. [01-before-work.md](./01-before-work.md)를 보고 기준선을 확인한다.
2. [02-during-work.md](./02-during-work.md)를 보며 구현 중 안전 경계를 점검한다.
3. [03-after-work.md](./03-after-work.md)를 완료 기준으로 사용한다.
4. [04-safety-sensitive-work.md](./04-safety-sensitive-work.md)는 policy, capability, approval, execution, OS adapter 변경 시 반드시 추가로 확인한다.
5. [05-sub-agent-review.md](./05-sub-agent-review.md)는 하위 에이전트 검토를 요청하고 판정할 때 사용한다.
6. [06-next-work-candidates.md](./06-next-work-candidates.md)는 다음 작업 후보를 고를 때 사용한다.
7. [07-provider-credential-storage.md](./07-provider-credential-storage.md)는 API key와 provider credential 저장 경계를 바꿀 때 사용한다.
8. [08-os-keyring-adapter.md](./08-os-keyring-adapter.md)는 OS native keyring adapter를 추가하거나 수정할 때 사용한다.
9. [09-model-provider-preflight.md](./09-model-provider-preflight.md)는 external model provider call 전 credential/consent preflight를 바꿀 때 사용한다.
10. [10-model-provider-http-adapter.md](./10-model-provider-http-adapter.md)는 model provider HTTP adapter, timeout, retry, sanitization을 바꿀 때 사용한다.
11. [11-local-model-ollama-beta.md](./11-local-model-ollama-beta.md)는 Local Model Beta와 Ollama localhost adapter를 바꿀 때 사용한다.

## 최소 완료 기준

의미 있는 변경은 최소한 아래를 만족해야 합니다.

```bash
git status --short
bun run check
```

하네스/정책/command preview/approval/execution/agent routing 변경은 추가로 실행합니다.

```bash
bun run harness
```

desktop UI 변경은 추가로 실행합니다.

```bash
bun run --cwd apps/desktop build
```
