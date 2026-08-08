import { describe, expect, test } from "bun:test";
import type { CommandContextSnapshot } from "@orune/shared";
import {
  createOpenAiCompatibleTextResultProvider,
  nativeOpenAiCompatibleTextModelOutputFromResult,
  runOpenAiCompatibleTextModel,
} from "./external-model-provider";
import type { ExternalModelCallPreflightResult } from "./provider-credentials";
import {
  generateTextResult,
  sanitizeTextResultProviderError,
} from "./text-result-provider";

const context: CommandContextSnapshot = {
  kind: "command-context",
  label: "Selection",
  selectedText: "Need a crisp reply.",
  capabilities: ["text.selection"],
  createdAt: "2026-08-08T00:00:00.000Z",
};

describe("external model provider", () => {
  test("does not run preflight or adapter without matching network consent", async () => {
    let preflightCalls = 0;
    let adapterCalls = 0;
    const provider = createOpenAiCompatibleTextResultProvider({
      async prepareCall() {
        preflightCalls += 1;
        throw new Error("preflight should not run");
      },
      async runAdapter() {
        adapterCalls += 1;
        return { body: "should not run" };
      },
    });

    await expect(
      generateTextResult(
        {
          previewId: "preview-1",
          command: "transform_text",
          instruction: "Make this polite",
          context,
        },
        provider,
      ),
    ).rejects.toThrow("Network consent required before provider call.");

    expect(preflightCalls).toBe(0);
    expect(adapterCalls).toBe(0);
  });

  test("runs adapter only after native preflight allows the call", async () => {
    let adapterCalls = 0;
    const preflightRequests: unknown[] = [];
    const provider = createOpenAiCompatibleTextResultProvider({
      async prepareCall(request) {
        preflightRequests.push(request);
        return {
          providerKind: "openai-compatible-planned",
          credentialProviderKind: "openai-compatible",
          credentialSlot: "default",
          networkTransfer: true,
          networkCallStarted: false,
          credentialRead: true,
          canCall: true,
          status: "ready",
          detailCode: "model-call-ready",
        };
      },
      async runAdapter(input) {
        adapterCalls += 1;
        return {
          body: `Model draft for ${input.sourceText}`,
        };
      },
    });

    const output = await generateTextResult(
      {
        previewId: "preview-1",
        command: "transform_text",
        instruction: "Make this polite",
        context,
        networkConsent: {
          granted: true,
          providerKind: "openai-compatible-planned",
          previewId: "preview-1",
        },
      },
      provider,
    );

    expect(preflightRequests).toEqual([
      {
        providerKind: "openai-compatible-planned",
        credentialSlot: "default",
        previewId: "preview-1",
        networkConsentPreviewId: "preview-1",
        networkConsentProviderKind: "openai-compatible-planned",
      },
    ]);
    expect(adapterCalls).toBe(1);
    expect(output.status).toBe("ready");
    expect(output.result.body).toBe("Model draft for Need a crisp reply.");
    expect(output.result.providerKind).toBe("openai-compatible-planned");
  });

  test("blocks adapter when preflight cannot read a credential", async () => {
    let adapterCalls = 0;
    const provider = createOpenAiCompatibleTextResultProvider({
      async prepareCall() {
        return {
          providerKind: "openai-compatible-planned",
          credentialProviderKind: "openai-compatible",
          credentialSlot: "default",
          networkTransfer: true,
          networkCallStarted: false,
          credentialRead: true,
          canCall: false,
          status: "credential-missing",
          detailCode: "credential-not-configured",
        };
      },
      async runAdapter() {
        adapterCalls += 1;
        return { body: "should not run" };
      },
    });

    await expect(
      generateTextResult(
        {
          previewId: "preview-1",
          command: "transform_text",
          instruction: "Make this polite",
          context,
          networkConsent: {
            granted: true,
            providerKind: "openai-compatible-planned",
            previewId: "preview-1",
          },
        },
        provider,
      ),
    ).rejects.toThrow("Provider credential is not configured.");

    expect(adapterCalls).toBe(0);
  });

  test("blocks adapter when preflight metadata violates the native boundary", async () => {
    let adapterCalls = 0;
    const provider = createOpenAiCompatibleTextResultProvider({
      async prepareCall() {
        return {
          providerKind: "openai-compatible-planned",
          credentialProviderKind: "openai-compatible",
          credentialSlot: "default",
          networkTransfer: true,
          networkCallStarted: true,
          credentialRead: true,
          canCall: true,
          status: "ready",
          detailCode: "model-call-ready",
        };
      },
      async runAdapter() {
        adapterCalls += 1;
        return { body: "should not run" };
      },
    });

    await expect(
      generateTextResult(
        {
          previewId: "preview-1",
          command: "transform_text",
          instruction: "Make this polite",
          context,
          networkConsent: {
            granted: true,
            providerKind: "openai-compatible-planned",
            previewId: "preview-1",
          },
        },
        provider,
      ),
    ).rejects.toThrow("Provider preflight failed.");

    expect(adapterCalls).toBe(0);
  });

  test("keeps credential preflight errors user-actionable but sanitized", () => {
    expect(
      sanitizeTextResultProviderError(
        new Error("Provider credential is not configured."),
      ),
    ).toBe("Provider credential is not configured.");
    expect(
      sanitizeTextResultProviderError(
        new Error("Provider credential store is unavailable."),
      ),
    ).toBe("Provider credential store is unavailable.");
    expect(
      sanitizeTextResultProviderError(
        new Error("Provider credential access failed."),
      ),
    ).toBe("Provider credential access failed.");
    expect(
      sanitizeTextResultProviderError(
        new Error("provider credential raw token sk-test"),
      ),
    ).toBe("Text result provider failed.");
  });

  test("keeps the default native http adapter closed outside Tauri", async () => {
    await expect(
      runOpenAiCompatibleTextModel({
        previewId: "preview-1",
        command: "transform_text",
        instruction: "Make this polite",
        sourceKind: "selection",
        sourceText: "Need a crisp reply.",
        prompt: "Transform this source text.",
        networkConsent: {
          granted: true,
          providerKind: "openai-compatible-planned",
          previewId: "preview-1",
        },
      }),
    ).rejects.toThrow("Provider HTTP adapter is unavailable.");
  });

  test("keeps native provider http errors user-actionable but sanitized", () => {
    const allowedMessages = [
      "Provider HTTP adapter is unavailable.",
      "Provider credential was rejected.",
      "Provider rate limit reached.",
      "Provider request timed out.",
      "Provider network request failed.",
      "Provider request was rejected.",
      "Provider returned an invalid text result.",
    ];

    for (const message of allowedMessages) {
      expect(sanitizeTextResultProviderError(new Error(message))).toBe(message);
    }

    expect(
      sanitizeTextResultProviderError(
        new Error("HTTP 401 sk-test leaked prompt source"),
      ),
    ).toBe("Text result provider failed.");
  });

  test("default provider keeps adapter closed when native http is unavailable", async () => {
    const provider = createOpenAiCompatibleTextResultProvider({
      async prepareCall() {
        return readyPreflight();
      },
    });

    await expect(
      generateTextResult(
        {
          previewId: "preview-1",
          command: "transform_text",
          instruction: "Make this polite",
          context,
          networkConsent: {
            granted: true,
            providerKind: "openai-compatible-planned",
            previewId: "preview-1",
          },
        },
        provider,
      ),
    ).rejects.toThrow("Provider HTTP adapter is unavailable.");
  });

  test("rejects malformed native success metadata before exposing model output", async () => {
    expect(() =>
      nativeOpenAiCompatibleTextModelOutputFromResult({
        providerKind: "openai-compatible-planned",
        status: "ready",
        detailCode: "model-call-ready",
        networkTransfer: true,
        networkCallStarted: false,
        credentialRead: true,
        attempts: 1,
        retryable: false,
        body: "Should not be accepted.",
      }),
    ).toThrow("Provider returned an invalid text result.");
    expect(() =>
      nativeOpenAiCompatibleTextModelOutputFromResult({
        providerKind: "openai-compatible-planned",
        status: "ready",
        detailCode: "model-call-ready",
        networkTransfer: true,
        networkCallStarted: true,
        credentialRead: true,
        attempts: 1,
        retryable: false,
        body: 7 as never,
      }),
    ).toThrow("Provider returned an invalid text result.");
  });
});

function readyPreflight(): ExternalModelCallPreflightResult {
  return {
    providerKind: "openai-compatible-planned",
    credentialProviderKind: "openai-compatible",
    credentialSlot: "default",
    networkTransfer: true,
    networkCallStarted: false,
    credentialRead: true,
    canCall: true,
    status: "ready",
    detailCode: "model-call-ready",
  };
}
