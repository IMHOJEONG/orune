import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type RefObject,
} from "react";
import {
  getTextResultProviderBoundary,
  type TextResultProviderFallbackReason,
  type TextResultProviderKind,
} from "../../lib/text-result-provider";
import {
  createUnavailableProviderCredentialResult,
  deleteProviderCredential,
  getProviderCredentialStatus,
  saveProviderCredential,
  type ProviderCredentialCommandResult,
} from "../../lib/provider-credentials";
import {
  getOllamaModelStatus,
  OLLAMA_DEFAULT_MODEL,
  type NativeOllamaModelStatusResult,
} from "../../lib/ollama-model-provider";

type ProviderOption = {
  kind: TextResultProviderKind;
  name: string;
  detail: string;
  networkLabel: string;
  credentialLabel: string;
  consentLabel: string;
  availabilityLabel: "Ready" | "Beta" | "Planned";
  available: boolean;
};

type SettingsPanelProps = {
  activeProviderKind?: TextResultProviderKind;
  requestedProviderKind?: TextResultProviderKind;
  fallbackReason?: TextResultProviderFallbackReason;
  initialCredentialStatus?: ProviderCredentialCommandResult;
  onProviderSelect?: (providerKind: TextResultProviderKind) => void;
};

type OllamaStatusView =
  | NativeOllamaModelStatusResult
  | {
      status: "unchecked";
      detailCode: "not-checked";
      model: string;
      installed: false;
    };

const providerOptions: ProviderOption[] = [
  {
    kind: "local-draft",
    name: "Local draft",
    detail: "Free deterministic fallback, no API key",
    networkLabel: "Not sent",
    credentialLabel: "Not needed",
    consentLabel: "Not required",
    availabilityLabel: "Ready",
    available: true,
  },
  {
    kind: "ollama-planned",
    name: "Local Model Beta",
    detail: "Uses your local Ollama app and the llama3.2 model. No API key.",
    networkLabel: "Local Ollama at 127.0.0.1",
    credentialLabel: "Not needed",
    consentLabel: "No external provider consent",
    availabilityLabel: "Beta",
    available: true,
  },
  {
    kind: "openai-compatible-planned",
    name: "External model",
    detail: "Planned OpenAI-compatible provider",
    networkLabel: "Requires consent",
    credentialLabel: "Not configured",
    consentLabel: "Required before call",
    availabilityLabel: "Planned",
    available: false,
  },
];

export function SettingsPanel({
  activeProviderKind = "local-draft",
  requestedProviderKind = activeProviderKind,
  fallbackReason,
  initialCredentialStatus,
  onProviderSelect,
}: SettingsPanelProps) {
  const apiKeyInputRef = useRef<HTMLInputElement>(null);
  const [credentialStatus, setCredentialStatus] =
    useState<ProviderCredentialCommandResult>(() =>
      initialCredentialStatus ?? createUnavailableProviderCredentialResult(),
    );
  const [credentialBusy, setCredentialBusy] = useState(false);
  const [credentialNotice, setCredentialNotice] = useState(
    "External calls still require approval.",
  );
  const [ollamaStatus, setOllamaStatus] = useState<OllamaStatusView>({
    status: "unchecked",
    detailCode: "not-checked",
    model: OLLAMA_DEFAULT_MODEL,
    installed: false,
  });
  const [ollamaBusy, setOllamaBusy] = useState(false);
  const [ollamaNotice, setOllamaNotice] = useState(
    "Check local setup before running Local Model Beta.",
  );
  const hasFallback = Boolean(
    fallbackReason && requestedProviderKind !== activeProviderKind,
  );
  const activeProviderName = getProviderOptionName(activeProviderKind);
  const requestedProviderName = getProviderOptionName(requestedProviderKind);

  useEffect(() => {
    let cancelled = false;

    getProviderCredentialStatus()
      .then((result) => {
        if (cancelled) {
          return;
        }

        setCredentialStatus(result);
        setCredentialNotice(formatCredentialCommandNotice("check", result));
      })
      .catch(() => {
        if (cancelled) {
          return;
        }

        const result = createUnavailableProviderCredentialResult();
        setCredentialStatus(result);
        setCredentialNotice(formatCredentialCommandNotice("check", result));
      });

    return () => {
      cancelled = true;
    };
  }, []);

  async function handleCredentialStatusCheck() {
    await runCredentialCommand("check", () => getProviderCredentialStatus());
  }

  async function handleCredentialSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const apiKey = apiKeyInputRef.current?.value.trim() ?? "";

    if (!apiKey) {
      setCredentialNotice("Enter an API key before saving.");
      return;
    }

    await runCredentialCommand("save", () => saveProviderCredential(apiKey));

    if (apiKeyInputRef.current) {
      apiKeyInputRef.current.value = "";
    }
  }

  async function handleCredentialDelete() {
    await runCredentialCommand("delete", () => deleteProviderCredential());
  }

  async function handleOllamaStatusCheck() {
    setOllamaBusy(true);

    try {
      const result = await getOllamaModelStatus();
      setOllamaStatus(result);
      setOllamaNotice(formatOllamaStatusNotice(result));
    } catch {
      const result = createUnavailableOllamaStatus();
      setOllamaStatus(result);
      setOllamaNotice(formatOllamaStatusNotice(result));
    } finally {
      setOllamaBusy(false);
    }
  }

  async function runCredentialCommand(
    action: CredentialCommandAction,
    command: () => Promise<ProviderCredentialCommandResult>,
  ) {
    setCredentialBusy(true);

    try {
      const result = await command();
      setCredentialStatus(result);
      setCredentialNotice(formatCredentialCommandNotice(action, result));
    } catch {
      const result = createUnavailableProviderCredentialResult();
      setCredentialStatus(result);
      setCredentialNotice(formatCredentialCommandNotice(action, result));
    } finally {
      setCredentialBusy(false);
    }
  }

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
                      : option.availabilityLabel}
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
                  <dd>{getCredentialLabel(option, credentialStatus)}</dd>
                </div>
                <div>
                  <dt>Consent</dt>
                  <dd>{option.consentLabel}</dd>
                </div>
              </dl>
              <p>{option.detail}</p>
              {option.kind === "openai-compatible-planned" ? (
                <ExternalProviderCredentialControls
                  apiKeyInputRef={apiKeyInputRef}
                  busy={credentialBusy}
                  notice={credentialNotice}
                  status={credentialStatus}
                  onCheck={handleCredentialStatusCheck}
                  onDelete={handleCredentialDelete}
                  onSave={handleCredentialSave}
                />
              ) : null}
              {option.kind === "ollama-planned" ? (
                <OllamaProviderStatusControls
                  busy={ollamaBusy}
                  notice={ollamaNotice}
                  status={ollamaStatus}
                  onCheck={handleOllamaStatusCheck}
                />
              ) : null}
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

type CredentialCommandAction = "check" | "save" | "delete";

type OllamaProviderStatusControlsProps = {
  busy: boolean;
  notice: string;
  status: OllamaStatusView;
  onCheck: () => void;
};

function OllamaProviderStatusControls({
  busy,
  notice,
  status,
  onCheck,
}: OllamaProviderStatusControlsProps) {
  return (
    <div className="provider-credential-form" aria-label="Ollama local status">
      <div className="provider-credential-actions">
        <button type="button" disabled={busy} onClick={onCheck}>
          Check Ollama
        </button>
      </div>
      <p className="provider-credential-note" role="status">
        {formatOllamaStatusNote(status)}
      </p>
      <p className="provider-credential-notice" aria-live="polite">
        {notice}
      </p>
    </div>
  );
}

type ExternalProviderCredentialControlsProps = {
  apiKeyInputRef: RefObject<HTMLInputElement | null>;
  busy: boolean;
  notice: string;
  status: ProviderCredentialCommandResult;
  onCheck: () => void;
  onDelete: () => void;
  onSave: (event: FormEvent<HTMLFormElement>) => void;
};

function ExternalProviderCredentialControls({
  apiKeyInputRef,
  busy,
  notice,
  status,
  onCheck,
  onDelete,
  onSave,
}: ExternalProviderCredentialControlsProps) {
  return (
    <form
      className="provider-credential-form"
      aria-label="External provider credential"
      onSubmit={onSave}
    >
      <label>
        <span>API key</span>
        <input
          ref={apiKeyInputRef}
          type="password"
          autoComplete="off"
          spellCheck={false}
          placeholder="Paste API key"
          disabled={busy}
        />
      </label>
      <div className="provider-credential-actions">
        <button type="button" disabled={busy} onClick={onCheck}>
          Check
        </button>
        <button type="submit" disabled={busy}>
          Save
        </button>
        <button type="button" disabled={busy} onClick={onDelete}>
          Delete
        </button>
      </div>
      <p className="provider-credential-note" role="status">
        {formatCredentialStatusNote(status)}
      </p>
      <p className="provider-credential-notice" aria-live="polite">
        {notice}
      </p>
    </form>
  );
}

function getProviderOptionName(providerKind: TextResultProviderKind) {
  return (
    providerOptions.find((option) => option.kind === providerKind)?.name ??
    providerKind
  );
}

function getCredentialLabel(
  option: ProviderOption,
  status: ProviderCredentialCommandResult,
) {
  if (option.kind !== "openai-compatible-planned") {
    return option.credentialLabel;
  }

  switch (status.status) {
    case "configured":
      return "Saved";
    case "not-configured":
      return "Not configured";
    case "access-failed":
      return "Access failed";
    case "unavailable":
      return "Secure store unavailable";
    case "invalid":
      return "Invalid request";
  }

  return "Local model status unavailable.";
}

function formatCredentialStatusNote(status: ProviderCredentialCommandResult) {
  switch (status.status) {
    case "configured":
      return "Saved in OS secure storage. Provider calls still require preview consent.";
    case "not-configured":
      return "No key saved. Provider calls stay disabled until consent and adapter readiness.";
    case "access-failed":
      return "Credential access failed. Provider calls stay disabled.";
    case "unavailable":
      return "Secure store unavailable. Plaintext fallback disabled.";
    case "invalid":
      return "Credential target invalid. Provider calls stay disabled.";
  }

  return "Local model status check could not complete.";
}

function formatCredentialCommandNotice(
  action: CredentialCommandAction,
  status: ProviderCredentialCommandResult,
) {
  if (status.status === "unavailable") {
    return "OS secure storage is not available yet. No plaintext fallback was used.";
  }

  if (status.status === "access-failed") {
    return "OS secure storage could not be accessed. No key detail was exposed.";
  }

  if (status.status === "invalid") {
    return "Credential command rejected the provider target.";
  }

  if (action === "save" && status.status === "configured") {
    return "Credential saved. External calls still require approval.";
  }

  if (action === "delete") {
    return status.detailCode === "credential-deleted"
      ? "Credential deleted."
      : "No credential was configured.";
  }

  return status.status === "configured"
    ? "Credential is configured."
    : "Credential is not configured.";
}

function createUnavailableOllamaStatus(): OllamaStatusView {
  return {
    status: "unavailable",
    detailCode: "desktop-runtime-unavailable",
    model: OLLAMA_DEFAULT_MODEL,
    installed: false,
    providerKind: "ollama-planned",
    localModel: true,
    networkTransfer: false,
    localCallStarted: false,
    credentialRead: false,
  };
}

function formatOllamaStatusNote(status: OllamaStatusView) {
  switch (status.status) {
    case "unchecked":
      return `Check Ollama to verify ${status.model} on this computer.`;
    case "ready":
      return `${status.model} is installed. Local model calls use local Ollama only.`;
    case "model-missing":
      return `Install the model with: ollama pull ${status.model}`;
    case "unavailable":
      return status.detailCode === "desktop-runtime-unavailable"
        ? "Desktop runtime is required to check local Ollama."
        : "Ollama is not running on this computer.";
    case "invalid":
      return "Local model status request was rejected.";
  }

  return "Local model status unavailable.";
}

function formatOllamaStatusNotice(status: OllamaStatusView) {
  switch (status.status) {
    case "unchecked":
      return "Check local setup before running Local Model Beta.";
    case "ready":
      return "Local Model Beta is ready for the selected model.";
    case "model-missing":
      return "Ollama is reachable, but the selected model must be pulled first.";
    case "unavailable":
      return status.detailCode === "desktop-runtime-unavailable"
        ? "Open the desktop app to check local Ollama."
        : "Start Ollama, then check again.";
    case "invalid":
      return "Local model settings need review before use.";
  }

  return "Local model status check could not complete.";
}

function formatProviderFallbackNotice(
  reason: TextResultProviderFallbackReason,
  activeProviderName: string,
  requestedProviderName: string,
) {
  if (reason === "network-disabled") {
    return `Network disabled. Preselected ${activeProviderName} instead of ${requestedProviderName}.`;
  }

  const exhaustiveReason: never = reason;
  return exhaustiveReason;
}
