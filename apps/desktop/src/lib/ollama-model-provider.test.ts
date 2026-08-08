import { describe, expect, test } from "bun:test";
import type { CommandContextSnapshot } from "@orune/shared";
import {
  createOllamaTextResultProvider,
  getOllamaModelStatus,
  nativeOllamaModelStatusFromResult,
  nativeOllamaTextModelOutputFromResult,
  runOllamaTextModel,
} from "./ollama-model-provider";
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

describe("ollama model provider", () => {
  test("runs without external network consent and marks output as local model", async () => {
    const provider = createOllamaTextResultProvider({
      async runAdapter(input) {
        return {
          body: `Local model draft for ${input.sourceText}`,
        };
      },
    });

    const output = await generateTextResult(
      {
        previewId: "preview-1",
        command: "transform_text",
        instruction: "Make this polite",
        context,
      },
      provider,
    );

    expect(output.status).toBe("ready");
    expect(output.result.body).toBe(
      "Local model draft for Need a crisp reply.",
    );
    expect(output.result.providerKind).toBe("ollama-planned");
  });

  test("keeps default native adapter closed outside Tauri", async () => {
    await expect(
      runOllamaTextModel({
        previewId: "preview-1",
        command: "transform_text",
        instruction: "Make this polite",
        sourceKind: "selection",
        sourceText: "Need a crisp reply.",
        prompt: "Transform this source text.",
      }),
    ).rejects.toThrow("Local model runtime is unavailable.");
  });

  test("keeps status check closed outside Tauri preview", async () => {
    await expect(getOllamaModelStatus()).resolves.toMatchObject({
      providerKind: "ollama-planned",
      status: "unavailable",
      detailCode: "desktop-runtime-unavailable",
      model: "llama3.2",
      installed: false,
      networkTransfer: false,
      localCallStarted: false,
      credentialRead: false,
    });
  });

  test("rejects malformed native status metadata before claiming readiness", () => {
    expect(() =>
      nativeOllamaModelStatusFromResult({
        providerKind: "ollama-planned",
        status: "ready",
        detailCode: "local-model-ready",
        model: "llama3.2",
        installed: true,
        localModel: true,
        networkTransfer: true,
        localCallStarted: true,
        credentialRead: false,
      }),
    ).toThrow("Local model status check failed.");
    expect(() =>
      nativeOllamaModelStatusFromResult({
        providerKind: "ollama-planned",
        status: "model-missing",
        detailCode: "ollama-model-missing",
        model: "llama3.2",
        installed: true,
        localModel: true,
        networkTransfer: false,
        localCallStarted: true,
        credentialRead: false,
      }),
    ).toThrow("Local model status check failed.");
  });

  test("rejects malformed native success metadata before exposing model output", () => {
    expect(() =>
      nativeOllamaTextModelOutputFromResult({
        providerKind: "ollama-planned",
        status: "ready",
        detailCode: "local-model-ready",
        localModel: true,
        networkTransfer: true,
        localCallStarted: true,
        credentialRead: false,
        attempts: 1,
        retryable: false,
        body: "Should not be accepted.",
      }),
    ).toThrow("Local model returned an invalid text result.");
    expect(() =>
      nativeOllamaTextModelOutputFromResult({
        providerKind: "ollama-planned",
        status: "ready",
        detailCode: "local-model-ready",
        localModel: true,
        networkTransfer: false,
        localCallStarted: true,
        credentialRead: true,
        attempts: 1,
        retryable: false,
        body: "Should not be accepted.",
      }),
    ).toThrow("Local model returned an invalid text result.");
  });

  test("keeps local model errors user-actionable but sanitized", () => {
    const allowedMessages = [
      "Local model runtime is unavailable.",
      "Ollama is not running on this computer.",
      "Ollama model is not installed.",
      "Local model request timed out.",
      "Local model request failed.",
      "Local model rejected the request.",
      "Local model returned an invalid text result.",
    ];

    for (const message of allowedMessages) {
      expect(sanitizeTextResultProviderError(new Error(message))).toBe(message);
    }

    expect(
      sanitizeTextResultProviderError(
        new Error("ollama raw prompt leaked private source"),
      ),
    ).toBe("Text result provider failed.");
  });
});
