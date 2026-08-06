# Orune Idea

이 문서는 Orune의 초기 아이디어를 빠르게 확인하기 위한 진입점입니다.

자세한 설계는 아래 문서를 기준으로 관리합니다.

- [product.md](./product.md): 제품 정의, 사용자, 문제, MVP 범위
- [brand.md](./brand.md): 브랜드 철학, 언어, 메시지
- [architecture.md](./architecture.md): 시스템 구조와 기술 설계
- [security.md](./security.md): 권한, 보안, 승인 정책
- [roadmap.md](./roadmap.md): 단계별 개발 범위
- [glossary.md](./glossary.md): 사용자 용어와 내부 구현 용어

## Core Idea

Orune은 AI 챗봇이 아니라 **사용자의 허용 범위 안에서 컴퓨터의 현재 맥락을 이해하고 행동으로 연결하는 개인용 운영 레이어**입니다.

초기 제품은 다음 범위로 시작합니다.

> 글로벌 단축키로 호출하여 선택한 텍스트, 클립보드, 파일, 스크린샷을 AI로 처리하고 결과를 사용자가 승인한 위치에 반환하는 로컬 우선 데스크톱 앱.

## Product Principle

- Context first, not prompt first.
- Permission before automation.
- AI suggests, Orune executes with policy.
- No silent background observation in the initial product.
- Useful before broad permissions are granted.
