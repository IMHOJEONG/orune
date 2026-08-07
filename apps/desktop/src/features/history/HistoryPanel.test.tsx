import { beforeEach, describe, expect, test } from "bun:test";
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
});
