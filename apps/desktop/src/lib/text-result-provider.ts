import type { CommandContextSnapshot, CommandType } from "@orune/shared";

export type TextResultProviderKind =
  | "local-draft"
  | "simulated-diagnostic"
  | "ollama-planned"
  | "openai-compatible-planned";

export type TextResultGenerationStatus =
  | "idle"
  | "generating"
  | "ready"
  | "partial"
  | "failed";

export type TextResultSourceKind = "selection" | "clipboard" | "instruction";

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
  now?: Date;
};

export type TextResultProviderOutput = {
  status: Exclude<TextResultGenerationStatus, "idle" | "generating" | "failed">;
  result: TextTransformResult;
};

export type TextResultProvider = {
  kind: TextResultProviderKind;
  label: string;
  freeToRunLocally: boolean;
  generate(input: TextResultProviderInput): Promise<TextResultProviderOutput>;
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

export async function generateTextResult(
  input: TextResultProviderInput,
  provider: TextResultProvider = localDraftTextResultProvider,
) {
  return provider.generate(input);
}

export function sanitizeTextResultProviderError(error: unknown) {
  const message = error instanceof Error ? error.message : "";

  if (message === "Simulated provider failure.") {
    return message;
  }

  return "Text result provider failed.";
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
  const body =
    input.command === "summarize_selected_text"
      ? summarizeTextDraft(source.text)
      : transformTextDraft(input.instruction, source.text);
  const now = input.now ?? new Date();

  return {
    id: `result-${input.previewId}`,
    previewId: input.previewId,
    command: input.command,
    title:
      input.command === "summarize_selected_text"
        ? "Summary draft"
        : "Transform draft",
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

function transformTextDraft(instruction: string, sourceText: string) {
  const normalized = normalizeText(sourceText);
  const lower = instruction.toLowerCase();

  if (!normalized) {
    return "Attach Selection or Clipboard to generate a richer text result.";
  }

  if (lower.includes("bullet") || lower.includes("action item")) {
    return normalized
      .split(/[.!?]\s+/)
      .map((sentence) => normalizeSentence(sentence))
      .filter(Boolean)
      .slice(0, 5)
      .map((sentence) => `- ${sentence}`)
      .join("\n");
  }

  if (lower.includes("summarize") || lower.includes("summary")) {
    return summarizeTextDraft(normalized);
  }

  return rewriteTextDraft(normalized);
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
    `- Main idea: ${mainIdea}`,
    `- Key detail: ${keyDetail}`,
    `- Source length: ${sentences.length} sentence${sentences.length === 1 ? "" : "s"}.`,
  ].join("\n");
}

function rewriteTextDraft(sourceText: string) {
  const sentence = normalizeSentence(sourceText);
  const rewritten = applyLocalRewriteRules(sentence);

  if (rewritten !== sentence) {
    return rewritten;
  }

  return `Clear rewrite: ${sentence}`;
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
