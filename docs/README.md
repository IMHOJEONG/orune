# Orune Docs

Orune은 컴퓨터의 현재 맥락을 이해하고, 사용자가 허용한 범위 안에서 명령을 실행하는 개인용 운영 레이어입니다.

## Canonical Documents

- [product.md](./product.md): 제품 정의, 사용자, 문제, MVP 범위
- [brand.md](./brand.md): 브랜드 철학, 언어, 메시지
- [architecture.md](./architecture.md): 시스템 구조와 기술 설계
- [security.md](./security.md): 권한, 보안, 승인 정책
- [local-history.md](./local-history.md): SQLite local history schema, retention, export/delete 정책
- [execute-runtime.md](./execute-runtime.md): preview approval 이후 production execution runtime 경계
- [real-world-value.md](./real-world-value.md): 현실 사용 가치를 키우는 제품 우선순위와 result surface 경계
- [ai-provider.md](./ai-provider.md): AI provider abstraction, local draft fallback, 무료 모델 검토 기준
- [secure-storage.md](./secure-storage.md): API key와 provider credential의 OS secure storage 결정
- [manual-scenario-checklist.md](./manual-scenario-checklist.md): 공개 가능한 manual scenario 검증 기준
- [roadmap.md](./roadmap.md): 단계별 개발 범위
- [glossary.md](./glossary.md): 사용자 용어와 내부 구현 용어
- [harness.md](./harness.md): 하네스 엔지니어링과 시나리오 검증
- [harness-first-adoption.md](./harness-first-adoption.md): 첫 하네스 도입 기준과 단계
- [multi-agent.md](./multi-agent.md): 멀티 에이전트 역할과 실행 흐름
- [shortcuts.md](./shortcuts.md): macOS/Windows 전역 단축키와 Command Palette 진입 흐름
- [github-strategy.md](./github-strategy.md): GitHub 브랜치, PR, CI, 버전 전략
- [release.md](./release.md): GitHub Release와 Tauri desktop 배포 runbook
- [development-workflow.md](./development-workflow.md): 하네스, 테스트, 하위 에이전트 검증을 포함한 개발 운영 규칙

## Legacy Entry Points

- [idea.md](./idea.md): 초기 아이디어 진입점
- [story.md](./story.md): 브랜드 스토리 진입점
- [structure.md](./structure.md): 구조 설계 진입점

## Current Decision

첫 제품은 `Context Command Palette`로 시작합니다.

```text
Global hotkey
-> Just-in-time context
-> AI suggestion
-> Policy check
-> User preview or approval
-> Command execution
-> Audit log
```

Orune은 처음부터 모든 권한을 요구하지 않습니다. 사용자가 기능을 켤 때 필요한 권한만 요청하고, 읽기 권한과 쓰기 권한을 분리합니다.
