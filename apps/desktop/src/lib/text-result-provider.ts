import type { CommandContextSnapshot, CommandType } from "@orune/shared";

export type TextResultProviderKind =
  | "local-draft"
  | "simulated-diagnostic"
  | "ollama-planned"
  | "openai-compatible-planned";

export type TextResultGenerationStatus =
  | "idle"
  | "generating"
  | "consent-required"
  | "ready"
  | "partial"
  | "failed";

export type TextResultSourceKind = "selection" | "clipboard" | "instruction";

export type TextResultProviderBoundary = {
  providerLabel: string;
  networkLabel: string;
  outputLabel: string;
  resultNote: string;
  reviewNote: string;
  modelOutput: boolean;
  requiresNetworkConsent: boolean;
};

type LocalDraftIntent =
  | "polite-reply"
  | "slack-short"
  | "customer-reply"
  | "action-items"
  | "summary"
  | "rewrite";

export type TextTransformResult = {
  id: string;
  previewId: string;
  command: CommandType;
  title: string;
  body: string;
  sourceKind: TextResultSourceKind;
  providerKind: TextResultProviderKind;
  createdAt: string;
};

export type TextResultProviderInput = {
  previewId: string;
  command: CommandType;
  instruction: string;
  context?: CommandContextSnapshot;
  networkConsent?: TextResultProviderConsent;
  now?: Date;
};

export type TextResultProviderConsent = {
  granted: true;
  providerKind: TextResultProviderKind;
  previewId: string;
};

export type TextResultProviderOutput = {
  status: Exclude<
    TextResultGenerationStatus,
    "idle" | "generating" | "consent-required" | "failed"
  >;
  result: TextTransformResult;
};

export type TextResultProvider = {
  kind: TextResultProviderKind;
  label: string;
  freeToRunLocally: boolean;
  generate(input: TextResultProviderInput): Promise<TextResultProviderOutput>;
};

export type TextResultModelProviderKind = Extract<
  TextResultProviderKind,
  "ollama-planned" | "openai-compatible-planned"
>;

export type TextResultModelAdapterInput = {
  previewId: string;
  command: CommandType;
  instruction: string;
  sourceKind: TextResultSourceKind;
  sourceText: string;
  prompt: string;
  networkConsent?: TextResultProviderConsent;
  now?: Date;
};

export type TextResultModelAdapterOutput = {
  status?: TextResultProviderOutput["status"];
  title?: string;
  body: string;
};

export type TextResultModelAdapter = (
  input: TextResultModelAdapterInput,
) => Promise<TextResultModelAdapterOutput>;

export type TextResultProviderFallbackReason = "network-disabled";

export type TextResultProviderResolution = {
  activeProvider: TextResultProvider;
  requestedProviderKind: TextResultProviderKind;
  fallbackReason?: TextResultProviderFallbackReason;
};

export type SimulatedTextResultMode = "partial" | "failure";

export const localDraftTextResultProvider: TextResultProvider = {
  kind: "local-draft",
  label: "Local draft",
  freeToRunLocally: true,
  async generate(input) {
    const result = createTextTransformResult(input, this.kind);

    if (!result) {
      throw new Error("This command does not produce a text result.");
    }

    return {
      status: "ready",
      result,
    };
  },
};

export function createSimulatedTextResultProvider(
  mode: SimulatedTextResultMode,
): TextResultProvider {
  return {
    kind: "simulated-diagnostic",
    label: `Simulated ${mode}`,
    freeToRunLocally: true,
    async generate(input) {
      if (mode === "failure") {
        throw new Error("Simulated provider failure.");
      }

      const result = createTextTransformResult(input, this.kind);

      if (!result) {
        throw new Error("This command does not produce a text result.");
      }

      return {
        status: "partial",
        result,
      };
    },
  };
}

export const simulatedPartialTextResultProvider =
  createSimulatedTextResultProvider("partial");

export const simulatedFailureTextResultProvider =
  createSimulatedTextResultProvider("failure");

export function createModelAdapterTextResultProvider({
  kind,
  label,
  freeToRunLocally,
  runAdapter,
}: {
  kind: TextResultModelProviderKind;
  label: string;
  freeToRunLocally: boolean;
  runAdapter: TextResultModelAdapter;
}): TextResultProvider {
  const boundary = getTextResultProviderBoundary(kind);

  if (!boundary.modelOutput) {
    throw new Error("Model adapter provider must produce model output.");
  }

  return {
    kind,
    label,
    freeToRunLocally,
    async generate(input) {
      if (!isTextResultCommand(input.command)) {
        throw new Error("This command does not produce a text result.");
      }

      const source = getTextResultSource(input.instruction, input.context);
      const adapterOutput = await runAdapter({
        previewId: input.previewId,
        command: input.command,
        instruction: input.instruction,
        sourceKind: source.kind,
        sourceText: source.text,
        prompt: createModelAdapterPrompt(input, source),
        networkConsent: input.networkConsent,
        now: input.now,
      });
      const body = adapterOutput.body.trim();
      const now = input.now ?? new Date();

      if (!body) {
        throw new Error("Provider returned an empty text result.");
      }

      return {
        status: adapterOutput.status === "partial" ? "partial" : "ready",
        result: {
          id: `result-${input.previewId}`,
          previewId: input.previewId,
          command: input.command,
          title: getModelDraftTitle(input.command),
          body,
          sourceKind: source.kind,
          providerKind: kind,
          createdAt: now.toISOString(),
        },
      };
    },
  };
}

export async function generateTextResult(
  input: TextResultProviderInput,
  provider: TextResultProvider = localDraftTextResultProvider,
) {
  if (
    getTextResultProviderBoundary(provider.kind).requiresNetworkConsent &&
    !hasMatchingNetworkConsent(input, provider.kind)
  ) {
    throw new Error("Network consent required before provider call.");
  }

  return provider.generate(input);
}

export function resolveTextResultProvider({
  preferredProvider = localDraftTextResultProvider,
  networkDisabled = false,
}: {
  preferredProvider?: TextResultProvider;
  networkDisabled?: boolean;
} = {}): TextResultProviderResolution {
  if (
    networkDisabled &&
    getTextResultProviderBoundary(preferredProvider.kind).requiresNetworkConsent
  ) {
    return {
      activeProvider: localDraftTextResultProvider,
      requestedProviderKind: preferredProvider.kind,
      fallbackReason: "network-disabled",
    };
  }

  return {
    activeProvider: preferredProvider,
    requestedProviderKind: preferredProvider.kind,
  };
}

export function sanitizeTextResultProviderError(error: unknown) {
  const message = error instanceof Error ? error.message : "";

  if (message === "Simulated provider failure.") {
    return message;
  }

  if (message === "Network consent required before provider call.") {
    return message;
  }

  if (message === "Provider credential is not configured.") {
    return message;
  }

  if (message === "Provider credential store is unavailable.") {
    return message;
  }

  if (message === "Provider credential access failed.") {
    return message;
  }

  if (message === "Provider HTTP adapter is unavailable.") {
    return message;
  }

  if (message === "Provider credential was rejected.") {
    return message;
  }

  if (message === "Provider rate limit reached.") {
    return message;
  }

  if (message === "Provider request timed out.") {
    return message;
  }

  if (message === "Provider network request failed.") {
    return message;
  }

  if (message === "Provider request was rejected.") {
    return message;
  }

  if (message === "Provider returned an invalid text result.") {
    return message;
  }

  if (message === "Local model runtime is unavailable.") {
    return message;
  }

  if (message === "Ollama is not running on this computer.") {
    return message;
  }

  if (message === "Ollama model is not installed.") {
    return message;
  }

  if (message === "Local model request timed out.") {
    return message;
  }

  if (message === "Local model request failed.") {
    return message;
  }

  if (message === "Local model rejected the request.") {
    return message;
  }

  if (message === "Local model returned an invalid text result.") {
    return message;
  }

  return "Text result provider failed.";
}

function hasMatchingNetworkConsent(
  input: TextResultProviderInput,
  providerKind: TextResultProviderKind,
) {
  return (
    input.networkConsent?.granted === true &&
    input.networkConsent.providerKind === providerKind &&
    input.networkConsent.previewId === input.previewId
  );
}

export function getTextResultProviderBoundary(
  providerKind: TextResultProviderKind,
): TextResultProviderBoundary {
  switch (providerKind) {
    case "local-draft":
      return {
        providerLabel: "Local rule draft",
        networkLabel: "Not sent",
        outputLabel: "Rule draft",
        resultNote: "Local rule draft. Not model output.",
        reviewNote:
          "Deterministic fallback for structure and speed. Review tone before sending.",
        modelOutput: false,
        requiresNetworkConsent: false,
      };
    case "ollama-planned":
      return {
        providerLabel: "Local Model Beta",
        networkLabel: "Local only",
        outputLabel: "Model draft",
        resultNote: "Local model draft. Sent only to local Ollama.",
        reviewNote: "Model-generated draft. Review facts and tone before sending.",
        modelOutput: true,
        requiresNetworkConsent: false,
      };
    case "openai-compatible-planned":
      return {
        providerLabel: "External model",
        networkLabel: "Sent to provider",
        outputLabel: "Model draft",
        resultNote: "External model draft. Source was sent to provider.",
        reviewNote: "Model-generated draft. Review facts and tone before sending.",
        modelOutput: true,
        requiresNetworkConsent: true,
      };
    case "simulated-diagnostic":
      return {
        providerLabel: "Diagnostic",
        networkLabel: "Not sent",
        outputLabel: "Diagnostic",
        resultNote: "Simulated local result. Not model output.",
        reviewNote: "Diagnostic provider for testing partial and failure states.",
        modelOutput: false,
        requiresNetworkConsent: false,
      };
  }

  const exhaustiveProviderKind: never = providerKind;
  return exhaustiveProviderKind;
}

export function isTextResultCommand(command: CommandType) {
  return command === "transform_text" || command === "summarize_selected_text";
}

export function createTextTransformResult(
  input: TextResultProviderInput,
  providerKind: TextResultProviderKind = "local-draft",
): TextTransformResult | null {
  if (!isTextResultCommand(input.command)) {
    return null;
  }

  const source = getTextResultSource(input.instruction, input.context);
  const intent = getLocalDraftIntent(input.instruction, input.command);
  const body =
    intent === "summary"
      ? summarizeTextDraft(source.text)
      : transformTextDraft(intent, source.text);
  const now = input.now ?? new Date();

  return {
    id: `result-${input.previewId}`,
    previewId: input.previewId,
    command: input.command,
    title: getLocalDraftTitle(intent),
    body,
    sourceKind: source.kind,
    providerKind,
    createdAt: now.toISOString(),
  };
}

function getTextResultSource(
  instruction: string,
  context: CommandContextSnapshot | undefined,
) {
  const selectedText = normalizeText(context?.selectedText ?? "");

  if (selectedText) {
    return {
      kind: "selection" as const,
      text: selectedText,
    };
  }

  const clipboardText = normalizeText(context?.clipboardPreview ?? "");

  if (clipboardText) {
    return {
      kind: "clipboard" as const,
      text: clipboardText,
    };
  }

  return {
    kind: "instruction" as const,
    text: extractInlineInstructionText(instruction),
  };
}

function createModelAdapterPrompt(
  input: TextResultProviderInput,
  source: ReturnType<typeof getTextResultSource>,
) {
  return [
    "Create a concise, directly usable draft for the user's command.",
    "Do not add facts, dates, owners, promises, or commitments that are not present in the source.",
    `Command: ${input.command}`,
    `Instruction: ${input.instruction}`,
    `Source kind: ${source.kind}`,
    `Source text: ${source.text}`,
  ].join("\n");
}

function getModelDraftTitle(command: CommandType) {
  return command === "summarize_selected_text"
    ? "Model summary draft"
    : "Model transform draft";
}

function transformTextDraft(intent: LocalDraftIntent, sourceText: string) {
  const normalized = normalizeText(sourceText);

  if (!normalized) {
    return "Attach Selection or Clipboard to generate a richer text result.";
  }

  if (intent === "polite-reply") {
    return politeReplyDraft(normalized);
  }

  if (intent === "slack-short") {
    return slackShortDraft(normalized);
  }

  if (intent === "customer-reply") {
    return customerReplyDraft(normalized);
  }

  if (intent === "action-items") {
    return actionItemsDraft(normalized);
  }

  return rewriteTextDraft(normalized);
}

function getLocalDraftIntent(
  instruction: string,
  command: CommandType,
): LocalDraftIntent {
  const lower = instruction.toLowerCase();

  if (command === "summarize_selected_text") {
    return "summary";
  }

  if (
    lower.includes("bullet") ||
    lower.includes("action item") ||
    lower.includes("action items")
  ) {
    return "action-items";
  }

  if (
    lower.includes("polite") ||
    lower.includes("soften") ||
    lower.includes("friendly")
  ) {
    return "polite-reply";
  }

  if (
    lower.includes("customer") ||
    lower.includes("client") ||
    lower.includes("reply")
  ) {
    return "customer-reply";
  }

  if (lower.includes("summarize") || lower.includes("summary")) {
    return "summary";
  }

  if (
    lower.includes("slack") ||
    lower.includes("shorten") ||
    lower.includes("short")
  ) {
    return "slack-short";
  }

  return "rewrite";
}

function getLocalDraftTitle(intent: LocalDraftIntent) {
  switch (intent) {
    case "polite-reply":
      return "Polite reply draft";
    case "slack-short":
      return "Slack-ready draft";
    case "customer-reply":
      return "Customer reply draft";
    case "action-items":
      return "Action items draft";
    case "summary":
      return "Summary draft";
    default:
      return "Transform draft";
  }
}

function summarizeTextDraft(sourceText: string) {
  const normalized = normalizeText(sourceText);

  if (!normalized) {
    return "Attach Selection or Clipboard to generate a summary draft.";
  }

  const sentences = normalized
    .split(/[.!?]\s+/)
    .map((sentence) => normalizeSentence(sentence))
    .filter(Boolean);

  if (!sentences.length) {
    return `Summary:\n- Main idea: ${normalizeSentence(normalized)}`;
  }

  const [mainIdea, ...details] = sentences;
  const keyDetail = details[0] ?? "No additional detail provided.";

  return [
    "Summary:",
    `- Main idea: ${mainIdea}`,
    `- Key detail: ${keyDetail}`,
    `- Source length: ${sentences.length} sentence${sentences.length === 1 ? "" : "s"}.`,
  ].join("\n");
}

function politeReplyDraft(sourceText: string) {
  const sentence = normalizeSentence(sourceText);
  const softened = removeRoughEdges(sentence)
    .replace(/\bnow\b/gi, "when you have a chance")
    .replace(/\basap\b/gi, "when possible")
    .replace(/\bneed\b/gi, "would appreciate");

  return [
    "Hi,",
    "",
    "Could you please help with the following when you have a chance?",
    "",
    softened,
    "",
    "Thank you.",
  ].join("\n");
}

function slackShortDraft(sourceText: string) {
  const sentences = splitSentences(sourceText);
  const headline = sentences[0] ?? normalizeSentence(sourceText);
  const detail = sentences[1];

  return [
    `Update: ${stripTrailingPunctuation(headline)}.`,
    detail
      ? `Next: ${stripTrailingPunctuation(detail)}.`
      : "Next: Confirm the concrete next step.",
  ].join("\n");
}

function customerReplyDraft(sourceText: string) {
  const sentence = normalizeSentence(sourceText);

  return [
    "Hi,",
    "",
    "Thanks for reaching out.",
    "",
    `Current update: ${sentence}`,
    "",
    "I will share the next confirmed update when it is available.",
  ].join("\n");
}

function actionItemsDraft(sourceText: string) {
  const sentences = splitActionItems(sourceText);

  return sentences
    .slice(0, 5)
    .map(
      (sentence, index) =>
        [
          `${index + 1}. ${stripTrailingPunctuation(sentence)}.`,
          "   Owner: Unassigned",
          "   Next: Confirm or complete this item.",
        ].join("\n"),
    )
    .join("\n\n");
}

function rewriteTextDraft(sourceText: string) {
  const sentence = normalizeSentence(sourceText);
  const rewritten = applyLocalRewriteRules(sentence);

  if (rewritten !== sentence) {
    return rewritten;
  }

  return `Clear rewrite: ${sentence}`;
}

function splitSentences(sourceText: string) {
  return normalizeText(sourceText)
    .split(/[.!?]\s+/)
    .map((sentence) => normalizeSentence(sentence))
    .filter(Boolean);
}

function splitActionItems(sourceText: string) {
  return normalizeText(sourceText)
    .split(/(?:[.!?]\s+|,\s+)/)
    .map((sentence) => normalizeSentence(sentence))
    .filter(Boolean);
}

function removeRoughEdges(value: string) {
  return value
    .replace(/\bjust\b\s*/gi, "")
    .replace(/\bkind of\b\s*/gi, "")
    .replace(/\bmaybe\b\s*/gi, "")
    .replace(/\bplease\s+please\b/gi, "please");
}

function stripTrailingPunctuation(value: string) {
  return normalizeText(value).replace(/[.!?]+$/g, "");
}

function applyLocalRewriteRules(value: string) {
  return value
    .replace(/\brough\b/gi, preserveCase("polished"))
    .replace(/\bmessy\b/gi, preserveCase("clear"))
    .replace(/\bdraft\b/gi, preserveCase("final draft"))
    .replace(/\btext\b/gi, preserveCase("copy"))
    .replace(/\bsentence\b/gi, preserveCase("message"))
    .replace(/\bshould be\b/gi, preserveCase("is"))
    .replace(/\bthat should be\b/gi, preserveCase("that is"));
}

function extractInlineInstructionText(instruction: string) {
  const [, afterColon] = instruction.split(/:(.*)/s);

  if (afterColon) {
    return normalizeText(afterColon);
  }

  return normalizeText(instruction);
}

function normalizeText(value: string) {
  return value.trim().replace(/\s+/g, " ");
}

function normalizeSentence(value: string) {
  const normalized = normalizeText(value);

  if (!normalized) {
    return "";
  }

  const first = normalized.charAt(0).toUpperCase();
  const body = `${first}${normalized.slice(1)}`;

  return /[.!?]$/.test(body) ? body : `${body}.`;
}

function preserveCase(replacement: string) {
  return (match: string) => {
    const first = replacement.charAt(0).toUpperCase();
    const body = `${first}${replacement.slice(1)}`;

    return /^[A-Z]/.test(match) ? body : replacement;
  };
}
