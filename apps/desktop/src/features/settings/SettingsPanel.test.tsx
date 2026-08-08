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

  test("renders local model beta as a selectable Ollama option", () => {
    const markup = renderToStaticMarkup(<SettingsPanel />);
    const localModelCard = getProviderCardMarkup(markup, "Local Model Beta");

    expect(localModelCard).toContain("Local Ollama at 127.0.0.1");
    expect(localModelCard).toContain("Uses your local Ollama app");
    expect(localModelCard).toContain("llama3.2 model");
    expect(localModelCard).toContain("No API key");
    expect(localModelCard).toContain("No external provider consent");
    expect(localModelCard).toContain('aria-label="Ollama local status"');
    expect(localModelCard).toContain("Check Ollama");
    expect(localModelCard).toContain(
      "Check Ollama to verify llama3.2 on this computer.",
    );
    expect(localModelCard).toContain(
      "Check local setup before running Local Model Beta.",
    );
    expect(localModelCard).toContain("Beta");
    expect(localModelCard).toContain("Use provider");
    expect(localModelCard).not.toContain('disabled=""');
  });

  test("keeps external model provider as a disabled planned option", () => {
    const markup = renderToStaticMarkup(<SettingsPanel />);
    const externalModelCard = getProviderCardMarkup(markup, "External model");

    expect(externalModelCard).toContain("Requires consent");
    expect(externalModelCard).toContain("Secure store unavailable");
    expect(externalModelCard).toContain("Required before call");
    expect(externalModelCard).toContain("Planned OpenAI-compatible provider");
    expect(externalModelCard).toContain("Planned");
    expect(externalModelCard).toContain('disabled=""');
    expect(externalModelCard).not.toContain("Sent to provider");
  });

  test("renders external credential controls without claiming provider readiness", () => {
    const markup = renderToStaticMarkup(<SettingsPanel />);
    const externalModelCard = getProviderCardMarkup(markup, "External model");

    expect(externalModelCard).toContain(
      'aria-label="External provider credential"',
    );
    expect(externalModelCard).toContain('type="password"');
    expect(externalModelCard).toContain("Check");
    expect(externalModelCard).toContain("Save");
    expect(externalModelCard).toContain("Delete");
    expect(externalModelCard).toContain(
      "Secure store unavailable. Plaintext fallback disabled.",
    );
    expect(externalModelCard).toContain("External calls still require approval");
    expect(externalModelCard).not.toContain("Saved in OS secure storage");
    expect(externalModelCard).not.toContain("Use provider");
  });

  test("keeps external provider planned even when a credential is configured", () => {
    const markup = renderToStaticMarkup(
      <SettingsPanel
        initialCredentialStatus={{
          providerKind: "openai-compatible",
          slot: "default",
          service: "app.orune.desktop.provider-credentials",
          storageKind: "os-native",
          configured: true,
          status: "configured",
          detailCode: "credential-configured",
        }}
      />,
    );
    const externalModelCard = getProviderCardMarkup(markup, "External model");

    expect(externalModelCard).toContain("Saved");
    expect(externalModelCard).toContain("Saved in OS secure storage");
    expect(externalModelCard).toContain("Provider calls still require preview consent");
    expect(externalModelCard).toContain("Planned");
    expect(externalModelCard).toContain('disabled=""');
    expect(externalModelCard).not.toContain("Ready");
    expect(externalModelCard).not.toContain("Use provider");
  });

  test("renders network-disabled local draft fallback state", () => {
    const markup = renderToStaticMarkup(
      <SettingsPanel
        activeProviderKind="local-draft"
        requestedProviderKind="openai-compatible-planned"
        fallbackReason="network-disabled"
      />,
    );
    const localDraftCard = getProviderCardMarkup(markup, "Local draft");
    const externalModelCard = getProviderCardMarkup(markup, "External model");

    expect(markup).toContain(
      "Network disabled. Preselected Local draft instead of External model.",
    );
    expect(localDraftCard).toContain("Active");
    expect(externalModelCard).toContain("Fallback");
    expect(externalModelCard).toContain("Requires consent");
  });
});

function getProviderCardMarkup(markup: string, providerName: string) {
  const marker = `aria-label="${providerName} provider"`;
  const start = markup.indexOf(marker);

  if (start < 0) {
    throw new Error(`Missing provider card for ${providerName}.`);
  }

  const next = markup.indexOf('<article aria-label="', start + marker.length);
  return next < 0 ? markup.slice(start) : markup.slice(start, next);
}
