# Orune Structure

이 문서는 Orune의 구조를 빠르게 확인하기 위한 진입점입니다.

상세 구조는 [architecture.md](./architecture.md)를 기준으로 관리합니다. 권한과 보안은 [security.md](./security.md), 단계별 범위는 [roadmap.md](./roadmap.md)를 기준으로 관리합니다.

## Recommended Stack

```text
Tauri 2
Rust
React
TypeScript
SQLite + SQLx
Tokio
OS Keychain / Credential Manager
Provider abstraction for OpenAI, OpenRouter, Ollama
JSON Schema based command validation
Bun workspace packages for shared TypeScript contracts
```

## Core Architecture

```text
Desktop UI
-> Orune Core
-> Context Engine
-> Command Runtime
-> Policy Engine
-> OS Adapter / Integration Hub
-> Local Storage / Secure Vault
```

## Initial Product Boundary

MVP 1은 `Context Command Palette`입니다.

- Global hotkey
- Overlay command palette
- Selected text and clipboard processing
- User-selected screenshot processing
- Dragged file processing
- AI summarize, translate, rewrite, explain
- Preview before write
- Local command history
- Cloud/local model selection

초기 버전에서는 지속 화면 관찰, 키 입력 기록, 무제한 파일 색인, 승인 없는 앱 조작을 제외합니다.

## Current Packages

```text
packages/
├── shared/            # shared command/risk contracts
├── agents/            # typed agent message and runner contracts
├── command-preview/   # production TypeScript command preview path
└── harness/           # scenario runner that validates command-preview behavior
```
