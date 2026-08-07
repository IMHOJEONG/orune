# GitHub Strategy

Orune uses GitHub as the release safety gate.

The core rule is:

> If the harness does not pass, Orune does not ship.

## Branches

Initial branch protection can be added later, but the intended model is:

| Branch | Purpose |
|---|---|
| `main` | Always releasable baseline |
| `feature/*` | Product or runtime feature work |
| `fix/*` | Bug fixes |
| `chore/*` | Tooling, dependency, documentation, CI changes |
| `release/v0.1.x` | Temporary release stabilization branch only when needed |

Avoid a long-lived `develop` branch for now.

Orune is still moving quickly, so short PRs into `main` are easier to reason about.

## PR Gate

Every PR should answer:

- Did this change command risk classification?
- Did this change capability or Scope behavior?
- Did this change Planner, Policy Reviewer, Executor, Observer, or MessageQueue behavior?
- Does the change need a harness scenario?

The PR template lives at:

```text
.github/pull_request_template.md
```

## CI Gate

CI runs on pull requests and pushes to `main`.

Required local equivalent:

```bash
bun ci
bun run version:check
cargo fmt --all --check
bun run check
bun run harness
```

`bun run check` covers TypeScript checks, Bun tests, Rust checks, and Rust tests.

`bun run harness` is intentionally separate and visible because it is Orune's product safety gate.

## Versioning

Use SemVer while Orune is pre-1.0:

```text
v0.1.0-alpha.1
v0.1.0-alpha.2
v0.1.0-beta.1
v0.1.0
```

Version files must stay synchronized:

```text
package.json
apps/desktop/package.json
packages/*/package.json
apps/desktop/src-tauri/Cargo.toml
crates/*/Cargo.toml
apps/desktop/src-tauri/tauri.conf.json
Cargo.lock
```

Use:

```bash
bun run version:bump 0.1.0-alpha.1
bun run version:check
```

## Release Channels

| Channel | Tag Shape | GitHub Release |
|---|---|---|
| alpha | `v0.1.0-alpha.N` | prerelease |
| beta | `v0.1.0-beta.N` | prerelease |
| stable | `v0.1.0` | release |

Nightly builds can be added later from `main`.

For now, release builds are tag-driven.
