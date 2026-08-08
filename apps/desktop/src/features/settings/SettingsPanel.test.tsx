import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { SettingsPanel } from "./SettingsPanel";

describe("SettingsPanel", () => {
  test("renders local draft as the only active provider by default", () => {
    const markup = renderToStaticMarkup(<SettingsPanel />);
    const localDraftCard = getProviderCardMarkup(markup, "Local draft");

    expect(markup).toContain("Provider settings");
    expect(localDraftCard).toContain("Local rule draft");
    expect(localDraftCard).toContain("Not sent");
    expect(localDraftCard).toContain("Not needed");
    expect(localDraftCard).toContain("Not required");
    expect(localDraftCard).toContain("Active");
  });

  test("renders planned model providers as disabled options", () => {
    const markup = renderToStaticMarkup(<SettingsPanel />);
    const localModelCard = getProviderCardMarkup(markup, "Local model");
    const externalModelCard = getProviderCardMarkup(markup, "External model");

    expect(localModelCard).toContain("Local only after setup");
    expect(localModelCard).toContain("Planned local server provider");
    expect(localModelCard).toContain("Planned");
    expect(localModelCard).toContain('disabled=""');

    expect(externalModelCard).toContain("Requires consent");
    expect(externalModelCard).toContain("Not configured");
    expect(externalModelCard).toContain("Required before call");
    expect(externalModelCard).toContain("Planned OpenAI-compatible provider");
    expect(externalModelCard).toContain("Planned");
    expect(externalModelCard).toContain('disabled=""');
    expect(externalModelCard).not.toContain("Sent to provider");
  });
});

function getProviderCardMarkup(markup: string, providerName: string) {
  const marker = `aria-label="${providerName} provider"`;
  const start = markup.indexOf(marker);

  if (start < 0) {
    throw new Error(`Missing provider card for ${providerName}.`);
  }

  const next = markup.indexOf('aria-label="', start + marker.length);
  return next < 0 ? markup.slice(start) : markup.slice(start, next);
}
