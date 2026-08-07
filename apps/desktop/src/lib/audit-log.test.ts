import { beforeEach, describe, expect, test } from "bun:test";
import {
  getAuditLogSnapshot,
  recordAuditEvent,
  recordPreviewAuditEvent,
  resetAuditLog,
} from "./audit-log";

describe("audit log", () => {
  beforeEach(() => {
    resetAuditLog();
  });

  test("records newest events first", () => {
    recordAuditEvent({
      name: "context.attach",
      status: "attached",
      detail: "selection preview",
    });
    recordAuditEvent({
      name: "command.execute",
      status: "staged",
      command: "transform_text",
      risk: "read-free",
      previewId: "preview-1",
    });

    const snapshot = getAuditLogSnapshot();

    expect(snapshot).toHaveLength(2);
    expect(snapshot[0].name).toBe("command.execute");
    expect(snapshot[1].name).toBe("context.attach");
  });

  test("records preview metadata without storing preview reason text", () => {
    recordPreviewAuditEvent({
      instruction: "Summarize clipboard",
      command: "read_clipboard",
      risk: "clipboard-read",
      allowed: false,
      requiresApproval: true,
      reason: "contains sensitive clipboard contents",
      previewId: "preview-sensitive",
      createdAt: "2026-08-07T00:00:00Z",
      expiresAt: "2026-08-07T00:05:00Z",
      executionStatus: "blocked",
    });

    const [event] = getAuditLogSnapshot();

    expect(event.name).toBe("command.blocked");
    expect(event.status).toBe("blocked");
    expect(event.command).toBe("read_clipboard");
    expect(JSON.stringify(event)).not.toContain("sensitive clipboard");
  });

  test("records shortcut metadata without source context", () => {
    recordAuditEvent({
      name: "shortcut.open",
      status: "opened",
      detail: "Command+Shift+Space",
    });

    const [event] = getAuditLogSnapshot();

    expect(event.name).toBe("shortcut.open");
    expect(event.status).toBe("opened");
    expect(event.detail).toBe("Command+Shift+Space");
    expect(event.command).toBeUndefined();
    expect(event.risk).toBeUndefined();
    expect(event.previewId).toBeUndefined();
    expect(JSON.stringify(event)).not.toContain("clipboard");
    expect(JSON.stringify(event)).not.toContain("selectedText");
    expect(JSON.stringify(event)).not.toContain("screenshot");
  });
});
