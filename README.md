# Orune

Orune is a personal operating layer that understands the current work context and acts within the user's permission.

The first product target is a `Context Command Palette`: a desktop overlay invoked by a global shortcut that can transform selected text, clipboard content, user-selected screenshots, and dragged files.

## Docs

Start with [docs/README.md](./docs/README.md).

Key references:

- [Product](./docs/product.md)
- [Architecture](./docs/architecture.md)
- [Security](./docs/security.md)
- [Roadmap](./docs/roadmap.md)

## Workspace

```text
apps/
  desktop/        Tauri + React desktop app
crates/
  orune-core/     Future shared Rust core
  orune-policy/   Future shared policy engine
  orune-ai/       Future shared AI provider abstraction
  orune-harness/  Future Rust execution/evaluation harness
  orune-agents/   Future Rust multi-agent runtime
packages/
  shared/         Future shared TypeScript types
  harness/        Bun-powered scenario harness
  agents/         TypeScript agent contracts and orchestration helpers
docs/
```

## Development

Dependencies are not installed by this scaffold.

```bash
bun install
bun run dev
```

For the native desktop shell:

```bash
bun run tauri:dev
```

## Current Scope

MVP 1 focuses on:

- Global hotkey and overlay shell
- Command palette UI
- Just-in-time context capture
- AI suggestion flow
- Command preview
- Policy check before execution
- Audit log foundation
- Harness scenarios before real OS execution
- Multi-agent planning contracts
