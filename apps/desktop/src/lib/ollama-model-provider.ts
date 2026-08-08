import {
  createModelAdapterTextResultProvider,
  type TextResultModelAdapterInput,
} from "./text-result-provider";
import { invokeOrune, isTauriRuntime } from "./tauri";

export const OLLAMA_DEFAULT_MODEL = "llama3.2";

export type NativeOllamaTextModelStatus =
  | "ready"
  | "partial"
  | "failed"
  | "invalid";

export type NativeOllamaTextModelResult = {
  providerKind: "ollama-planned" | "unsupported";
  status: NativeOllamaTextModelStatus;
  detailCode: string;
  localModel: boolean;
  networkTransfer: boolean;
  localCallStarted: boolean;
  credentialRead: boolean;
  attempts: number;
  retryable: boolean;
  body?: string;
};

export function createOllamaTextResultProvider({
  runAdapter = runOllamaTextModel,
}: {
  runAdapter?: (
    input: TextResultModelAdapterInput,
  ) => Promise<{ status?: "ready" | "partial"; body: string }>;
} = {}) {
  return createModelAdapterTextResultProvider({
    kind: "ollama-planned",
    label: "Local Model Beta",
    freeToRunLocally: true,
    runAdapter,
  });
}

export async function runOllamaTextModel(
  input: TextResultModelAdapterInput,
): Promise<{ status?: "ready" | "partial"; body: string }> {
  if (!isTauriRuntime()) {
    throw new Error("Local model runtime is unavailable.");
  }

  const result = await invokeOrune<NativeOllamaTextModelResult>(
    "run_ollama_text_model",
    {
      request: {
        providerKind: "ollama-planned",
        endpointKind: "ollama-local",
        previewId: input.previewId,
        command: input.command,
        model: OLLAMA_DEFAULT_MODEL,
        prompt: input.prompt,
      },
    },
  );

  return nativeOllamaTextModelOutputFromResult(result);
}

export function nativeOllamaTextModelOutputFromResult(
  result: NativeOllamaTextModelResult,
): { status?: "ready" | "partial"; body: string } {
  if (isValidNativeOllamaTextModelSuccess(result)) {
    return {
      status: result.status,
      body: result.body,
    };
  }

  throw new Error(formatNativeOllamaTextModelError(result));
}

function isValidNativeOllamaTextModelSuccess(
  result: NativeOllamaTextModelResult,
): result is NativeOllamaTextModelResult & {
  status: "ready" | "partial";
  body: string;
} {
  return (
    (result.status === "ready" || result.status === "partial") &&
    result.providerKind === "ollama-planned" &&
    result.localModel === true &&
    result.networkTransfer === false &&
    result.localCallStarted === true &&
    result.credentialRead === false &&
    typeof result.body === "string" &&
    result.body.trim().length > 0
  );
}

function formatNativeOllamaTextModelError(result: NativeOllamaTextModelResult) {
  switch (result.status) {
    case "invalid":
      return "Local model request failed.";
    case "failed":
      return formatOllamaFailureDetail(result.detailCode);
    case "ready":
    case "partial":
      return "Local model returned an invalid text result.";
  }

  const exhaustiveStatus: never = result.status;
  return exhaustiveStatus;
}

function formatOllamaFailureDetail(detailCode: string) {
  switch (detailCode) {
    case "ollama-http-unavailable":
    case "ollama-unavailable":
      return "Ollama is not running on this computer.";
    case "ollama-model-missing":
      return "Ollama model is not installed.";
    case "ollama-timeout":
      return "Local model request timed out.";
    case "ollama-network-failed":
      return "Local model request failed.";
    case "ollama-request-rejected":
      return "Local model rejected the request.";
    case "ollama-response-invalid":
      return "Local model returned an invalid text result.";
    default:
      return "Local model request failed.";
  }
}
