import { describe, expect, test } from "bun:test";
import { commandPreviewFixtures } from "@orune/shared";
import { previewCommand, reviewPolicy } from ".";

describe("production command preview", () => {
  test("matches shared command preview fixtures", () => {
    for (const fixture of commandPreviewFixtures) {
      const result = previewCommand({
        instruction: fixture.instruction,
        context: fixture.context,
      });

      expect(result.proposal.command).toBe(fixture.expected.command);
      expect(result.preview.risk).toBe(fixture.expected.risk);
      expect(result.preview.allowed).toBe(fixture.expected.allowed);
      expect(result.preview.requiresApproval).toBe(
        fixture.expected.requiresApproval,
      );
    }
  });

  test("creates a structured preview for write commands", () => {
    const result = previewCommand({
      instruction: "Rename this downloaded PDF",
      context: {
        selectedFiles: ["~/Downloads/report.pdf"],
        capabilities: ["file.write"],
        allowedFileScopes: ["~/Downloads/**"],
      },
    });

    expect(result.proposal.command).toBe("rename_file");
    expect(result.preview.risk).toBe("file-write");
    expect(result.preview.allowed).toBe(true);
    expect(result.preview.requiresApproval).toBe(true);
    expect(result.trace).toHaveLength(2);
  });

  test("blocks same-prefix sibling paths outside wildcard scopes", () => {
    const reviewed = reviewPolicy({
      instruction: "Summarize this file",
      command: "read_dragged_file",
      target: "~/Downloads-private/private.pdf",
      context: {
        selectedFiles: ["~/Downloads-private/private.pdf"],
        capabilities: ["file.read"],
        allowedFileScopes: ["~/Downloads/**"],
      },
    });

    expect(reviewed.preview.allowed).toBe(false);
    expect(reviewed.preview.reason).toContain("outside allowed file scopes");
  });

  test("does not grant write permission from a dropped file read reference", () => {
    const result = previewCommand({
      instruction: "Rename this dropped file",
      context: {
        selectedFiles: ["~/Downloads/report.pdf"],
        capabilities: ["file.read"],
        allowedFileScopes: ["~/Downloads/**"],
      },
    });

    expect(result.proposal.command).toBe("rename_file");
    expect(result.preview.risk).toBe("file-write");
    expect(result.preview.allowed).toBe(false);
    expect(result.preview.reason).toContain("missing file.write capability");
  });

  test("requires a visible payload preview before clipboard write", () => {
    const result = previewCommand({
      instruction: "Copy result to clipboard",
      context: {
        capabilities: ["clipboard.write"],
      },
    });

    expect(result.proposal.command).toBe("copy_to_clipboard");
    expect(result.preview.allowed).toBe(false);
    expect(result.preview.reason).toContain("missing clipboard payload preview");
  });

  test("allows clipboard write only with explicit clipboard payload preview", () => {
    const result = previewCommand({
      instruction: "Copy result to clipboard",
      context: {
        clipboardPayloadPreview: "final summary",
        capabilities: ["clipboard.write"],
      },
    });

    expect(result.proposal.command).toBe("copy_to_clipboard");
    expect(result.preview.allowed).toBe(true);
  });

  test("does not treat source context as clipboard write payload", () => {
    for (const context of [
      {
        selectedText: "source selection",
        capabilities: ["clipboard.write" as const],
      },
      {
        clipboardPreview: "source clipboard preview",
        capabilities: ["clipboard.write" as const],
      },
    ]) {
      const result = previewCommand({
        instruction: "Copy result to clipboard",
        context,
      });

      expect(result.preview.allowed).toBe(false);
      expect(result.preview.reason).toContain(
        "missing clipboard payload preview",
      );
    }
  });

  test("requires provider-specific external write scope", () => {
    const result = previewCommand({
      instruction: "Send this to Slack",
      context: {
        selectedText: "standup notes",
        capabilities: ["external.write"],
      },
    });

    expect(result.proposal.command).toBe("send_external_message");
    expect(result.proposal.externalTarget).toEqual({
      provider: "slack",
      action: "send-message",
    });
    expect(result.preview.allowed).toBe(false);
    expect(result.preview.requiresApproval).toBe(true);
    expect(result.preview.reason).toContain(
      "missing external scope for slack:send-message",
    );
  });

  test("allows scoped external writes only as approval-required previews", () => {
    const result = previewCommand({
      instruction: "Send this to Slack",
      context: {
        selectedText: "standup notes",
        capabilities: ["external.write"],
        externalScopes: [{ provider: "slack", action: "send-message" }],
      },
    });

    expect(result.preview.allowed).toBe(true);
    expect(result.preview.requiresApproval).toBe(true);
    expect(result.preview.risk).toBe("external-write");
  });

  test("blocks external writes with mismatched provider scope", () => {
    const result = previewCommand({
      instruction: "Send this to Slack",
      context: {
        selectedText: "standup notes",
        capabilities: ["external.write"],
        externalScopes: [{ provider: "discord", action: "send-message" }],
      },
    });

    expect(result.proposal.externalTarget).toEqual({
      provider: "slack",
      action: "send-message",
    });
    expect(result.preview.allowed).toBe(false);
    expect(result.preview.reason).toContain(
      "missing external scope for slack:send-message",
    );
  });

  test("blocks external writes without a visible payload preview", () => {
    const reviewed = reviewPolicy({
      instruction: "Send this to Slack",
      command: "send_external_message",
      externalTarget: { provider: "slack", action: "send-message" },
      context: {
        capabilities: ["external.write"],
        externalScopes: [{ provider: "slack", action: "send-message" }],
      },
    });

    expect(reviewed.preview.allowed).toBe(false);
    expect(reviewed.preview.reason).toContain(
      "missing external payload preview",
    );
  });
});
