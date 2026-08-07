# Multi-agent Workflow

## What We Learned

멀티 에이전트는 병렬로 많은 일을 시키는 기술이기 전에, 책임을 분리하고 검증 관점을 늘리는 방법이다.

Orune에서 중요한 점:

- Planner는 의도를 command proposal로 바꾼다.
- Policy Reviewer는 risk, capability, scope, approval을 검증한다.
- Executor는 approval gate 뒤에서만 실행 가능해야 한다.
- Observer는 결과와 audit metadata를 남긴다.

agent가 많아져도 Policy Engine을 우회하면 안 된다.

## Development Pattern

실제 개발에서도 같은 방식을 쓴다.

```text
Main agent owns implementation
-> Sub-agent reviews narrow safety boundary
-> Main agent verifies findings locally
-> Tests and harness run
-> Commit
```

하위 에이전트는 판단 보조자다. 최종 판단은 현재 파일과 테스트 결과를 기준으로 한다.

## Good Delegation

좋은 하위 에이전트 요청:

- 이 변경이 capability를 과하게 열지 않는지 확인해줘.
- dropped file read-only 정책이 깨졌는지 확인해줘.
- docs/todo와 구현이 어긋나는 부분만 찾아줘.
- shared fixture, Rust mirror, harness가 같은 케이스를 보는지 확인해줘.

나쁜 요청:

- 전체를 알아서 고쳐줘.
- 같은 파일을 동시에 수정해줘.
- 테스트 없이 느낌으로 안전하다고 판단해줘.

## Findings We Benefited From

하위 에이전트 검토로 실제로 잡은 것:

- dropped file context가 browser fallback의 `file.write`를 상속하던 문제
- clipboard preview context가 `clipboard.write`를 얻을 수 있던 문제
- selected text only context가 기본 write capability를 얻을 수 있던 문제
- screenshot reference UI가 실제 pixel capture처럼 오해될 수 있던 문구
- generated schema 파일과 root check 연결 누락
- audit attach 실패 이벤트 누락

## Rule

하위 에이전트 검토는 필수지만 충분조건은 아니다.

완료 기준은 항상:

```text
Sub-agent finding handled
-> Local file inspection
-> Focused tests
-> bun run check
-> bun run harness when safety/policy affected
```
