# Release

This document is the release runbook for Orune desktop builds.

## Release Preconditions

Before creating a tag:

```bash
bun ci
bun run version:check
cargo fmt --all --check
bun run check
bun run harness
```

The harness must pass before any release.

## Bump Version

Use a SemVer version without the `v` prefix:

```bash
bun run version:bump 0.1.0-alpha.1
bun run version:check
```

Commit the version bump before tagging.

## Create a Release Tag

```bash
git tag v0.1.0-alpha.1
git push origin v0.1.0-alpha.1
```

Pushing a `v*` tag triggers:

```text
.github/workflows/release.yml
```

The workflow builds:

- macOS Apple Silicon
- macOS Intel
- Windows

## Manual Release

The release workflow can also be run manually from GitHub Actions with:

- `version`
- `prerelease`
- `draft`

The manual flow is useful for testing release packaging before branch protection is enabled.

## Release Draft

The workflow creates a GitHub Release.

By default, releases should stay as drafts until:

- artifacts are present for macOS and Windows
- generated release notes look reasonable
- the tag version matches app version files
- `bun run harness` passed in the release workflow

## Current Limitations

macOS signing and notarization are not configured yet.

Windows signing is not configured yet.

The first GitHub Releases may therefore be useful for internal testing, but not yet polished public distribution.
