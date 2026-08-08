import {
  createModelAdapterTextResultProvider,
  type TextResultModelAdapter,
  type TextResultModelAdapterInput,
  type TextResultModelProviderKind,
} from "./text-result-provider";
import {
  prepareExternalModelCall,
  type ExternalModelCallPreflightRequest,
  type ExternalModelCallPreflightResult,
} from "./provider-credentials";

export type ExternalModelCallPreflight = (
  request: ExternalModelCallPreflightRequest,
) => Promise<ExternalModelCallPreflightResult>;

export function createOpenAiCompatibleTextResultProvider({
  runAdapter,
  prepareCall = prepareExternalModelCall,
}: {
  runAdapter: TextResultModelAdapter;
  prepareCall?: ExternalModelCallPreflight;
}) {
  return createCredentialGatedTextResultProvider({
    kind: "openai-compatible-planned",
    label: "External model",
    runAdapter,
    prepareCall,
  });
}

function createCredentialGatedTextResultProvider({
  kind,
  label,
  runAdapter,
  prepareCall,
}: {
  kind: Extract<TextResultModelProviderKind, "openai-compatible-planned">;
  label: string;
  runAdapter: TextResultModelAdapter;
  prepareCall: ExternalModelCallPreflight;
}) {
  return createModelAdapterTextResultProvider({
    kind,
    label,
    freeToRunLocally: false,
    async runAdapter(input) {
      const preflight = await prepareCall(createPreflightRequest(kind, input));

      if (
        !preflight.canCall ||
        !preflight.credentialRead ||
        preflight.networkCallStarted ||
        !preflight.networkTransfer
      ) {
        throw new Error(formatExternalModelPreflightError(preflight));
      }

      return runAdapter(input);
    },
  });
}

function createPreflightRequest(
  providerKind: Extract<TextResultModelProviderKind, "openai-compatible-planned">,
  input: TextResultModelAdapterInput,
): ExternalModelCallPreflightRequest {
  return {
    providerKind,
    credentialSlot: "default",
    previewId: input.previewId,
    networkConsentPreviewId: input.networkConsent?.previewId,
    networkConsentProviderKind:
      input.networkConsent?.providerKind === providerKind
        ? providerKind
        : undefined,
  };
}

function formatExternalModelPreflightError(
  preflight: ExternalModelCallPreflightResult,
) {
  switch (preflight.status) {
    case "consent-required":
      return "Network consent required before provider call.";
    case "credential-missing":
      return "Provider credential is not configured.";
    case "credential-unavailable":
      return "Provider credential store is unavailable.";
    case "credential-access-failed":
      return "Provider credential access failed.";
    case "invalid":
      return "Provider preflight failed.";
    case "ready":
      return "Provider preflight failed.";
  }

  const exhaustiveStatus: never = preflight.status;
  return exhaustiveStatus;
}
