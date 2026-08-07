import { beforeEach, describe, expect, test } from "bun:test";
import { Window } from "happy-dom";
import { renderToStaticMarkup } from "react-dom/server";
import { recordAuditEvent, resetAuditLog } from "../../lib/audit-log";
import { HistoryPanel } from "./HistoryPanel";

describe("HistoryPanel", () => {
  beforeEach(() => {
    resetAuditLog();
  });

  test("renders an empty audit state", () => {
    const markup = renderToStaticMarkup(<HistoryPanel />);

    expect(markup).toContain("Audit");
    expect(markup).toContain("No audit events yet.");
    expect(markup).toContain("Local History");
    expect(markup).toContain("Metadata only");
    expect(markup).toContain("Raw result text");
    expect(markup).toContain("30 days");
    expect(markup).toContain("Sanitized allowlist");
    expect(markup).toContain("Hard delete, counts only");
    expect(markup).toContain("Exported");
    expect(markup).toContain("Excluded");
    expect(markup).toContain("Occurred At Ms");
    expect(markup).toContain("Raw Result");
    expect(markup).toContain("Result Body");
  });

  test("renders recent audit events", () => {
    recordAuditEvent({
      name: "command.preview",
      status: "previewed",
      command: "transform_text",
      risk: "read-free",
      detail: "ready",
    });

    const markup = renderToStaticMarkup(<HistoryPanel />);

    expect(markup).toContain("transform_text");
    expect(markup).toContain("previewed");
    expect(markup).toContain("read-free");
  });

  test("does not present raw result persistence as enabled", () => {
    const markup = renderToStaticMarkup(<HistoryPanel />);
    const window = new Window();
    window.document.body.innerHTML = markup;
    const metadataOnlyInput =
      window.document.querySelector<HTMLInputElement>(
        'input[value="metadata-only"]',
      );
    const rawResultInput = window.document.querySelector<HTMLInputElement>(
      'input[value="raw-result"]',
    );

    expect(metadataOnlyInput?.checked).toBe(true);
    expect(metadataOnlyInput?.disabled).toBe(false);
    expect(rawResultInput?.checked).toBe(false);
    expect(rawResultInput?.disabled).toBe(true);
    expect(markup).toContain(
      "Unavailable until encrypted opt-in storage is designed.",
    );
  });
});
