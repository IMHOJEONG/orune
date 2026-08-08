import { describe, expect, test } from "bun:test";
import {
  createUnavailableProviderCredentialResult,
  deleteProviderCredential,
  getProviderCredentialStatus,
  providerCredentialService,
  saveProviderCredential,
} from "./provider-credentials";

const rawApiKey = "sk-test-secret-should-not-render";

describe("provider credential command wrapper", () => {
  test("returns a typed unavailable result outside Tauri preview", async () => {
    const status = await getProviderCredentialStatus();

    expect(status).toEqual(createUnavailableProviderCredentialResult());
    expect(status.service).toBe(providerCredentialService);
    expect(status.storageKind).toBe("os-native");
    expect(status.configured).toBe(false);
    expect(status.status).toBe("unavailable");
  });

  test("does not expose the raw key through save/delete preview results", async () => {
    const saved = await saveProviderCredential(rawApiKey);
    const deleted = await deleteProviderCredential();
    const serialized = JSON.stringify({ saved, deleted });

    expect(saved.status).toBe("unavailable");
    expect(deleted.status).toBe("unavailable");
    expect(serialized).not.toContain(rawApiKey);
    expect(serialized).not.toContain("apiKey");
    expect(serialized).not.toContain("secret");
  });
});
