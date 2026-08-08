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
import { invokeOrune, isTauriRuntime } from "./tauri";

export const OPENAI_COMPATIBLE_DEFAULT_MODEL = "gpt-5-mini";

export type ExternalModelCallPreflight = (
  request: ExternalModelCallPreflightRequest,
) => Promise<ExternalModelCallPreflightResult>;

export function createOpenAiCompatibleTextResultProvider({
  runAdapter = runOpenAiCompatibleTextModel,
  prepareCall = prepareExternalModelCall,
}: {
  runAdapter?: TextResultModelAdapter;
  prepareCall?: ExternalModelCallPreflight;
}) {
  return createCredentialGatedTextResultProvider({
    kind: "openai-compatible-planned",
    label: "External model",
    runAdapter,
    prepareCall,
  });
}

export type NativeOpenAiCompatibleTextModelStatus =
  | "ready"
  | "partial"
  | "failed"
  | "consent-required"
  | "credential-missing"
  | "credential-unavailable"
  | "credential-access-failed"
  | "invalid";

export type NativeOpenAiCompatibleTextModelResult = {
  providerKind: "openai-compatible-planned" | "unsupported";
  status: NativeOpenAiCompatibleTextModelStatus;
  detailCode: string;
  networkTransfer: boolean;
  networkCallStarted: boolean;
  credentialRead: boolean;
  attempts: number;
  retryable: boolean;
  body?: string;
};

export async function runOpenAiCompatibleTextModel(
  input: TextResultModelAdapterInput,
): Promise<{ status?: "ready" | "partial"; body: string }> {
  if (!isTauriRuntime()) {
    throw new Error("Provider HTTP adapter is unavailable.");
  }

  const result = await invokeOrune<NativeOpenAiCompatibleTextModelResult>(
    "run_openai_compatible_text_model",
    {
      request: {
        providerKind: "openai-compatible-planned",
        endpointKind: "openai-api",
        credentialSlot: "default",
        previewId: input.previewId,
        networkConsentPreviewId: input.networkConsent?.previewId,
        networkConsentProviderKind:
          input.networkConsent?.providerKind === "openai-compatible-planned"
            ? "openai-compatible-planned"
            : undefined,
        command: input.command,
        model: OPENAI_COMPATIBLE_DEFAULT_MODEL,
        prompt: input.prompt,
      },
    },
  );

  return nativeOpenAiCompatibleTextModelOutputFromResult(result);
}

export function nativeOpenAiCompatibleTextModelOutputFromResult(
  result: NativeOpenAiCompatibleTextModelResult,
): { status?: "ready" | "partial"; body: string } {
  if (isValidNativeTextModelSuccess(result)) {
    return {
      status: result.status,
      body: result.body,
    };
  }

  throw new Error(formatNativeOpenAiCompatibleTextModelError(result));
}

function isValidNativeTextModelSuccess(
  result: NativeOpenAiCompatibleTextModelResult,
): result is NativeOpenAiCompatibleTextModelResult & {
  status: "ready" | "partial";
  body: string;
} {
  return (
    (result.status === "ready" || result.status === "partial") &&
    result.providerKind === "openai-compatible-planned" &&
    result.networkTransfer === true &&
    result.networkCallStarted === true &&
    result.credentialRead === true &&
    typeof result.body === "string" &&
    result.body.trim().length > 0
  );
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

function formatNativeOpenAiCompatibleTextModelError(
  result: NativeOpenAiCompatibleTextModelResult,
) {
  switch (result.status) {
    case "consent-required":
      return "Network consent required before provider call.";
    case "credential-missing":
      return "Provider credential is not configured.";
    case "credential-unavailable":
      return "Provider credential store is unavailable.";
    case "credential-access-failed":
      return "Provider credential access failed.";
    case "invalid":
      return "Provider request failed.";
    case "failed":
      return formatProviderFailureDetail(result.detailCode);
    case "ready":
    case "partial":
      return "Provider returned an invalid text result.";
  }

  const exhaustiveStatus: never = result.status;
  return exhaustiveStatus;
}

function formatProviderFailureDetail(detailCode: string) {
  switch (detailCode) {
    case "provider-http-unavailable":
      return "Provider HTTP adapter is unavailable.";
    case "provider-auth-failed":
      return "Provider credential was rejected.";
    case "provider-rate-limited":
      return "Provider rate limit reached.";
    case "provider-timeout":
      return "Provider request timed out.";
    case "provider-network-failed":
      return "Provider network request failed.";
    case "provider-request-rejected":
      return "Provider request was rejected.";
    case "provider-response-invalid":
      return "Provider returned an invalid text result.";
    default:
      return "Provider request failed.";
  }
}
