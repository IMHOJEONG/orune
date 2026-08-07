import { describe, expect, test } from "bun:test";
import { previewCommand, reviewPolicy } from ".";

describe("production command preview", () => {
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
});
