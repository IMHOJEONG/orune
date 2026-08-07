# Shortcuts

Orune starts from a global shortcut.

The first desktop shortcut opens the Command Palette and focuses the instruction input.

## Default Shortcut

| Platform | Shortcut              | Action               |
| -------- | --------------------- | -------------------- |
| macOS    | `Command+Shift+Space` | Open Command Palette |
| Windows  | `Control+Shift+Space` | Open Command Palette |
| Linux    | `Control+Shift+Space` | Open Command Palette |

The Rust desktop shell registers the global shortcut with Tauri's global shortcut plugin.

The frontend listens for:

```text
orune:shortcut:open-command-palette
```

When the event is received, React focuses the Command Palette input.

## Runtime Principle

The shortcut should only open Orune.

It must not execute a command directly.
It must not grant capability or capture clipboard, file, selected text, or screenshot context by itself.

```text
Global shortcut
-> Bring Orune window forward
-> Focus Command Palette
-> Record shortcut.open audit metadata
-> User explicitly attaches context when needed
-> User previews action
-> Policy check
-> User approval when required
-> Execution
```

This keeps the global shortcut aligned with the harness and security model.

## Context Boundary

Shortcut entry is not permission entry.

After the palette opens, context is attached only through explicit user actions:

- `Selection`
- `Clipboard`
- dropped file reference
- `Screenshot` reference

The shortcut event may record metadata such as `Command+Shift+Space`, but it must not store selected text, clipboard text, file content, screenshot pixels, or provider payloads.

## Failure Behavior

If the OS refuses to register the shortcut, Orune logs a warning and continues running.

This can happen when another app already owns the same shortcut.

Future settings should let the user choose a different shortcut.
