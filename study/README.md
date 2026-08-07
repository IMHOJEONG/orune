# Orune Study Notes

이 폴더는 Orune을 만들며 얻은 작업 원칙과 판단 기준을 모아 둔다.

`docs/`가 제품과 아키텍처의 현재 기준이라면, `study/`는 왜 그런 기준을 택했는지와 다음 작업에서 반복해야 할 습관을 정리하는 공간이다.

## Notes

- [Harness Engineering](./harness-engineering.md)
- [Multi-agent Workflow](./multi-agent-workflow.md)
- [Security Contracts](./security-contracts.md)
- [Testing and Commits](./testing-and-commits.md)
- [Next Steps](./next-steps.md)

## Core Lesson

Orune은 OS, 파일, 클립보드, 스크린샷, 외부 앱 같은 위험 표면을 다룬다. 그래서 좋은 UX보다 먼저 필요한 것은 안전한 실행 경계다.

반복할 기본 흐름:

```text
Small slice
-> Contract
-> Test
-> Harness
-> Sub-agent review
-> Docs/TODO
-> Commit
```

큰 기능을 한 번에 붙이지 말고, 권한과 위험이 드러나는 단위로 잘라서 검증 가능한 상태로 쌓는다.
