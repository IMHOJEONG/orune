import {
  getTextResultProviderBoundary,
  type TextResultProviderKind,
} from "../../lib/text-result-provider";

type ProviderOption = {
  kind: TextResultProviderKind;
  name: string;
  detail: string;
  available: boolean;
};

type SettingsPanelProps = {
  activeProviderKind?: TextResultProviderKind;
  onProviderSelect?: (providerKind: TextResultProviderKind) => void;
};

const providerOptions: ProviderOption[] = [
  {
    kind: "local-draft",
    name: "Local draft",
    detail: "Free deterministic fallback, no API key",
    available: true,
  },
  {
    kind: "ollama-planned",
    name: "Local model",
    detail: "Planned local server provider",
    available: false,
  },
  {
    kind: "openai-compatible-planned",
    name: "External model",
    detail: "Planned OpenAI-compatible provider",
    available: false,
  },
];

export function SettingsPanel({
  activeProviderKind = "local-draft",
  onProviderSelect,
}: SettingsPanelProps) {
  return (
    <section className="panel">
      <h2>Settings</h2>
      <p className="muted">Provider settings</p>
      <div className="provider-settings" aria-label="Text provider settings">
        {providerOptions.map((option) => {
          const boundary = getTextResultProviderBoundary(option.kind);
          const isActive = option.kind === activeProviderKind;
          const isSelectable = option.available && !isActive;

          return (
            <article
              key={option.kind}
              className={`provider-option ${isActive ? "is-active" : ""}`}
            >
              <div className="provider-option-heading">
                <span>{option.name}</span>
                <strong>
                  {isActive ? "Active" : option.available ? "Ready" : "Planned"}
                </strong>
              </div>
              <dl className="provider-option-grid">
                <div>
                  <dt>Provider</dt>
                  <dd>{boundary.providerLabel}</dd>
                </div>
                <div>
                  <dt>Network</dt>
                  <dd>{boundary.networkLabel}</dd>
                </div>
                <div>
                  <dt>History</dt>
                  <dd>Metadata only</dd>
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
