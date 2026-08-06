# Glossary

## Product Terms

| Term | Meaning |
|---|---|
| Moment | 사용자가 Orune을 호출한 현재 작업 순간 |
| Current | 여러 단계로 이어지는 작업 흐름 |
| Echo | 사용자가 허용한 기억이나 기록 |
| Thread | 외부 앱, 파일, 브라우저, 서비스와의 연결 |
| Scope | 사용자가 허용한 권한 범위 |
| Act | Orune이 실행하는 행동 |
| Insight | AI가 생성한 제안, 해석, 변환 결과 |

## Internal Terms

| Term | Meaning |
|---|---|
| Context | 실행에 필요한 현재 입력과 환경 정보 |
| ContextSnapshot | 사용자 호출 시점에 수집한 최소 컨텍스트 |
| Capability | 특정 기능이나 경로에 대한 내부 권한 토큰 |
| Command | 검증 가능한 실행 단위 |
| Command Runtime | 허용된 명령만 실행하는 로컬 런타임 |
| Policy Engine | 권한, 위험도, 승인 필요 여부를 판단하는 계층 |
| AI Planner | 사용자 요청을 구조화된 명령 제안으로 바꾸는 AI 계층 |
| Executor | Policy Engine을 통과한 명령을 실제 실행하는 계층 |
| Audit Log | 권한 사용과 명령 실행 기록 |

## Mapping

| Product language | Engineering language |
|---|---|
| Moment | ContextSnapshot |
| Current | Workflow |
| Echo | Memory / History |
| Thread | Integration / Plugin |
| Scope | Capability / Permission |
| Act | Command / Execution |
| Insight | AI Response / Suggestion |

## Naming Rule

사용자 UI에서는 Product Terms를 우선합니다.

코드, 타입, 내부 문서에서는 Internal Terms를 우선합니다.

예:

- UI: `Scope`
- Code: `Capability`
- UI: `Moment`
- Code: `ContextSnapshot`
