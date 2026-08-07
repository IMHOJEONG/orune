import { describe, expect, test } from "bun:test";
import { createShortcutAuditEvent, isCommandPaletteShortcut } from "./App";

describe("App shortcut flow", () => {
  test("accepts the command palette shortcut", () => {
    expect(
      isCommandPaletteShortcut({
        code: "Space",
        ctrlKey: false,
        metaKey: true,
        shiftKey: true,
      }),
    ).toBe(true);

    expect(
      isCommandPaletteShortcut({
        code: "Space",
        ctrlKey: true,
        metaKey: false,
        shiftKey: true,
      }),
    ).toBe(true);
  });

  test("rejects non-command-palette shortcuts", () => {
    expect(
      isCommandPaletteShortcut({
        code: "Space",
        ctrlKey: false,
        metaKey: true,
        shiftKey: false,
      }),
    ).toBe(false);
    expect(
      isCommandPaletteShortcut({
        code: "KeyK",
        ctrlKey: true,
        metaKey: false,
        shiftKey: true,
      }),
    ).toBe(false);
  });

  test("creates shortcut audit metadata without context capture data", () => {
    const event = createShortcutAuditEvent("Command+Shift+Space");

    expect(event).toEqual({
      name: "shortcut.open",
      status: "opened",
      detail: "Command+Shift+Space",
    });
    expect(JSON.stringify(event)).not.toContain("clipboard");
    expect(JSON.stringify(event)).not.toContain("screenshot");
    expect(JSON.stringify(event)).not.toContain("selectedText");
  });
});
