import { invokeOrune, isTauriRuntime } from "./tauri";

export type ProviderCredentialProviderKind =
  | "openai-compatible"
  | "unsupported";

export type ProviderCredentialSlot = "default" | "unsupported";

export type ProviderCredentialStorageKind = "os-native" | "none";

export type ProviderCredentialStatus =
  | "configured"
  | "not-configured"
  | "access-failed"
  | "unavailable"
  | "invalid";

export type ProviderCredentialCommandResult = {
  providerKind: ProviderCredentialProviderKind;
  slot: ProviderCredentialSlot;
  service: string;
  storageKind: ProviderCredentialStorageKind;
  configured: boolean;
  status: ProviderCredentialStatus;
  detailCode: string;
};

export type ProviderCredentialTarget = {
  providerKind: Extract<ProviderCredentialProviderKind, "openai-compatible">;
  slot: Extract<ProviderCredentialSlot, "default">;
};

export const externalProviderCredentialTarget = {
  providerKind: "openai-compatible",
  slot: "default",
} satisfies ProviderCredentialTarget;

export const providerCredentialService =
  "app.orune.desktop.provider-credentials";

export function createUnavailableProviderCredentialResult(
  detailCode = "secure-store-unavailable",
): ProviderCredentialCommandResult {
  return {
    providerKind: externalProviderCredentialTarget.providerKind,
    slot: externalProviderCredentialTarget.slot,
    service: providerCredentialService,
    storageKind: "os-native",
    configured: false,
    status: "unavailable",
    detailCode,
  };
}

export async function getProviderCredentialStatus(
  target: ProviderCredentialTarget = externalProviderCredentialTarget,
) {
  if (!isTauriRuntime()) {
    return createUnavailableProviderCredentialResult();
  }

  return invokeOrune<ProviderCredentialCommandResult>(
    "get_provider_credential_status",
    {
      request: target,
    },
  );
}

export async function saveProviderCredential(
  apiKey: string,
  target: ProviderCredentialTarget = externalProviderCredentialTarget,
) {
  if (!isTauriRuntime()) {
    return createUnavailableProviderCredentialResult();
  }

  return invokeOrune<ProviderCredentialCommandResult>(
    "save_provider_credential",
    {
      request: {
        ...target,
        apiKey,
      },
    },
  );
}

export async function deleteProviderCredential(
  target: ProviderCredentialTarget = externalProviderCredentialTarget,
) {
  if (!isTauriRuntime()) {
    return createUnavailableProviderCredentialResult();
  }

  return invokeOrune<ProviderCredentialCommandResult>(
    "delete_provider_credential",
    {
      request: target,
    },
  );
}
