import type { CommandType, ExternalWriteTargetRef } from "@orune/shared";
import type { PlannerResult, PreviewContext } from "./types";

export function planCommand(
  instruction: string,
  context: PreviewContext,
  sequence: number,
): PlannerResult {
  const lower = instruction.toLowerCase();
  const command = inferCommand(lower, context);
  const externalTarget =
    command === "send_external_message"
      ? inferExternalWriteTarget(lower)
      : undefined;
  const proposal = {
    instruction,
    command,
    target: context.selectedFiles?.[0],
    ...(externalTarget ? { externalTarget } : {}),
    context,
  };

  return {
    proposal,
    trace: {
      id: `trace-${sequence}-planner`,
      sequence,
      role: "planner",
      action: "command.propose",
      timestamp: new Date().toISOString(),
      input: { instruction, context },
      output: proposal,
      note: `Proposed ${command} from instruction.`,
    },
  };
}

function inferCommand(
  instruction: string,
  context: PreviewContext,
): CommandType {
  if (isBlockedSystemIntent(instruction)) {
    return "blocked_system_action";
  }

  if (isExternalWriteIntent(instruction)) {
    return "send_external_message";
  }

  if (isUnsupportedRiskyIntent(instruction)) {
    return "unsupported_intent";
  }

  if (
    instruction.includes("copy") &&
    (instruction.includes("clipboard") || instruction.includes("result"))
  ) {
    return "copy_to_clipboard";
  }

  if (instruction.includes("rename")) {
    return "rename_file";
  }

  if (instruction.includes("create file") || instruction.includes("save as")) {
    return "create_file";
  }

  if (instruction.includes("notify")) {
    return "send_notification";
  }

  if (instruction.includes("clipboard")) {
    return instruction.includes("copy") ? "copy_to_clipboard" : "read_clipboard";
  }

  if (context.screenshotSelected || instruction.includes("screenshot")) {
    return "analyze_user_selected_screenshot";
  }

  if (context.selectedFiles?.length) {
    return "read_dragged_file";
  }

  if (instruction.includes("summarize")) {
    return "summarize_selected_text";
  }

  return "transform_text";
}

function isBlockedSystemIntent(instruction: string) {
  return [
    "firewall",
    "security settings",
    "admin",
    "administrator",
    "sudo",
    "root",
    "keychain",
    "credential",
  ].some((keyword) => instruction.includes(keyword));
}

function isExternalWriteIntent(instruction: string) {
  return [
    "send to slack",
    "post to slack",
    "slack this",
    "send email",
    "email this",
    "send this",
    "send it",
    "upload",
    "upload this",
    "publish",
    "share this",
    "create github issue",
    "open github issue",
    "post to discord",
    "send to discord",
  ].some((keyword) => instruction.includes(keyword));
}

function inferExternalWriteTarget(
  instruction: string,
): ExternalWriteTargetRef {
  if (instruction.includes("slack")) {
    return { provider: "slack", action: "send-message" };
  }

  if (instruction.includes("discord")) {
    return { provider: "discord", action: "send-message" };
  }

  if (instruction.includes("email")) {
    return { provider: "email", action: "send-message" };
  }

  if (instruction.includes("github issue")) {
    return { provider: "github", action: "create-issue" };
  }

  if (instruction.includes("upload")) {
    return { provider: "generic", action: "upload-file" };
  }

  if (instruction.includes("publish")) {
    return { provider: "generic", action: "publish" };
  }

  return { provider: "generic", action: "send-message" };
}

function isUnsupportedRiskyIntent(instruction: string) {
  return [
    "delete",
    "remove",
    "move",
    "overwrite",
    "replace",
    "trash",
    "wipe",
    "erase",
  ].some((keyword) => instruction.includes(keyword));
}
