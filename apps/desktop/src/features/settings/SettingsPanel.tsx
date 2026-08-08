import {
  getTextResultProviderBoundary,
  type TextResultProviderFallbackReason,
  type TextResultProviderKind,
} from "../../lib/text-result-provider";

type ProviderOption = {
  kind: TextResultProviderKind;
  name: string;
  detail: string;
  networkLabel: string;
  credentialLabel: string;
  consentLabel: string;
  available: boolean;
};

type SettingsPanelProps = {
  activeProviderKind?: TextResultProviderKind;
  requestedProviderKind?: TextResultProviderKind;
  fallbackReason?: TextResultProviderFallbackReason;
  onProviderSelect?: (providerKind: TextResultProviderKind) => void;
};

const providerOptions: ProviderOption[] = [
  {
    kind: "local-draft",
    name: "Local draft",
    detail: "Free deterministic fallback, no API key",
    networkLabel: "Not sent",
    credentialLabel: "Not needed",
    consentLabel: "Not required",
    available: true,
  },
  {
    kind: "ollama-planned",
    name: "Local model",
    detail: "Planned local server provider",
    networkLabel: "Local only after setup",
    credentialLabel: "Not needed",
    consentLabel: "Local only",
    available: false,
  },
  {
    kind: "openai-compatible-planned",
    name: "External model",
    detail: "Planned OpenAI-compatible provider",
    networkLabel: "Requires consent",
    credentialLabel: "Not configured",
    consentLabel: "Required before call",
    available: false,
  },
];

export function SettingsPanel({
  activeProviderKind = "local-draft",
  requestedProviderKind = activeProviderKind,
  fallbackReason,
  onProviderSelect,
}: SettingsPanelProps) {
  const hasFallback = Boolean(
    fallbackReason && requestedProviderKind !== activeProviderKind,
  );
  const activeProviderName = getProviderOptionName(activeProviderKind);
  const requestedProviderName = getProviderOptionName(requestedProviderKind);

  return (
    <section className="panel">
      <h2>Settings</h2>
      <p className="muted">Provider settings</p>
      {hasFallback ? (
        <p className="provider-fallback-notice" role="status">
          {formatProviderFallbackNotice(
            fallbackReason!,
            activeProviderName,
            requestedProviderName,
          )}
        </p>
      ) : null}
      <div className="provider-settings" aria-label="Text provider settings">
        {providerOptions.map((option) => {
          const boundary = getTextResultProviderBoundary(option.kind);
          const isActive = option.kind === activeProviderKind;
          const isFallbackSource =
            hasFallback && option.kind === requestedProviderKind;
          const isSelectable = option.available && !isActive;

          return (
            <article
              key={option.kind}
              aria-label={`${option.name} provider`}
              className={`provider-option ${isActive ? "is-active" : ""}`}
            >
              <div className="provider-option-heading">
                <span>{option.name}</span>
                <strong>
                  {isActive
                    ? "Active"
                    : isFallbackSource
                      ? "Fallback"
                      : option.available
                        ? "Ready"
                        : "Planned"}
                </strong>
              </div>
              <dl className="provider-option-grid">
                <div>
                  <dt>Provider</dt>
                  <dd>{boundary.providerLabel}</dd>
                </div>
                <div>
                  <dt>Network</dt>
                  <dd>{option.networkLabel}</dd>
                </div>
                <div>
                  <dt>History</dt>
                  <dd>Metadata only</dd>
                </div>
                <div>
                  <dt>Credential</dt>
                  <dd>{option.credentialLabel}</dd>
                </div>
                <div>
                  <dt>Consent</dt>
                  <dd>{option.consentLabel}</dd>
                </div>
              </dl>
              <p>{option.detail}</p>
              <button
                type="button"
                disabled={!isSelectable}
                aria-pressed={isActive}
                onClick={() => onProviderSelect?.(option.kind)}
              >
                {isActive
                  ? "Active"
                  : option.available
                    ? "Use provider"
                    : "Planned"}
              </button>
            </article>
          );
        })}
      </div>
    </section>
  );
}

function getProviderOptionName(providerKind: TextResultProviderKind) {
  return (
    providerOptions.find((option) => option.kind === providerKind)?.name ??
    providerKind
  );
}

function formatProviderFallbackNotice(
  reason: TextResultProviderFallbackReason,
  activeProviderName: string,
  requestedProviderName: string,
) {
  if (reason === "network-disabled") {
    return `Network disabled. Using ${activeProviderName} instead of ${requestedProviderName}.`;
  }

  const exhaustiveReason: never = reason;
  return exhaustiveReason;
}
