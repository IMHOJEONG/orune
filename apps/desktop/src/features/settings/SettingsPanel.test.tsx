import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { SettingsPanel } from "./SettingsPanel";

describe("SettingsPanel", () => {
  test("renders local draft as the only active provider by default", () => {
    const markup = renderToStaticMarkup(<SettingsPanel />);

    expect(markup).toContain("Provider settings");
    expect(markup).toContain("Local draft");
    expect(markup).toContain("Local rule draft");
    expect(markup).toContain("Not sent");
    expect(markup).toContain("Active");
  });

  test("renders planned model providers as disabled options", () => {
    const markup = renderToStaticMarkup(<SettingsPanel />);

    expect(markup).toContain("Local model");
    expect(markup).toContain("Local only");
    expect(markup).toContain("External model");
    expect(markup).toContain("Sent to provider");
    expect(markup).toContain("Planned local server provider");
    expect(markup).toContain("Planned OpenAI-compatible provider");
    expect(markup).toContain('disabled=""');
  });
});
