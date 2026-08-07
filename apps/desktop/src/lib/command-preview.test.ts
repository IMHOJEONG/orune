import { describe, expect, test } from "bun:test";
import { requestCommandPreview } from "./command-preview";

describe("desktop command preview adapter", () => {
  test("does not grant file-write from dropped file read context in browser fallback", async () => {
    const preview = await requestCommandPreview("Rename this dropped file", {
      selectedFiles: ["~/Downloads/report.pdf"],
      capabilities: ["file.read"],
      allowedFileScopes: ["~/Downloads/**"],
      captureNotes: ["User-dropped file references only."],
    });

    expect(preview.command).toBe("rename_file");
    expect(preview.risk).toBe("file-write");
    expect(preview.allowed).toBe(false);
    expect(preview.reason).toContain("missing file.write capability");
  });
});
