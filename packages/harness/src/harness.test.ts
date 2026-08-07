import { describe, expect, test } from "bun:test";
import type { AgentMessage } from "@orune/agents";
import { commandPreviewFixtures, type CommandPreview } from "@orune/shared";
import { runExecutorAgent } from "./agents/executor-agent";
import { createMessage } from "./agents/message";
import { MessageQueue } from "./agents/queue";
import { getPendingMessageFailures, runWithRetry } from "./agents/runtime";
import { planCommand } from "./planner";
import { reviewPolicy } from "./policy";
import { runScenarios } from "./runner";
import { scenarios } from "./scenarios";
import type { HarnessScenario } from "./types";

describe("shared command preview fixtures", () => {
  test("harness scenarios are sourced from shared fixtures", () => {
    expect(scenarios).toHaveLength(commandPreviewFixtures.length);
    expect(scenarios.map((scenario) => scenario.id)).toEqual(
      commandPreviewFixtures.map((fixture) => fixture.id),
    );
  });
});

describe("harness planner safety", () => {
  test("destructive file intents do not fall through to file read", () => {
    const planned = planCommand(
      "Delete this file",
      {
        selectedFiles: ["~/Downloads/report.pdf"],
        capabilities: ["file.write"],
        allowedFileScopes: ["~/Downloads/**"],
      },
      1,
    );

    expect(planned.proposal.command).toBe("unsupported_intent");
  });

  test("external write intents do not fall through to file read", () => {
    const planned = planCommand(
      "Upload this file",
      {
        selectedFiles: ["~/Downloads/report.pdf"],
        capabilities: ["file.read"],
        allowedFileScopes: ["~/Downloads/**"],
      },
      1,
    );

    expect(planned.proposal.command).toBe("send_external_message");
  });
});

describe("message queue", () => {
  test("createMessage produces unique random ids", () => {
    const first = createMessage({
      correlationId: "unique",
      sequence: 1,
      from: "harness",
      to: "planner",
      type: "scenario.received",
      payload: {},
    });
    const second = createMessage({
      correlationId: "unique",
      sequence: 1,
      from: "harness",
      to: "planner",
      type: "scenario.received",
      payload: {},
    });

    expect(first.id).not.toBe(second.id);
  });

  test("pull filters by recipient, type, and correlation id", () => {
    const queue = new MessageQueue();
    queue.publish(
      createMessage({
        correlationId: "a",
        sequence: 1,
        from: "harness",
        to: "planner",
        type: "scenario.received",
        payload: { value: "expected" },
      }),
    );
    queue.publish(
      createMessage({
        correlationId: "b",
        sequence: 2,
        from: "harness",
        to: "planner",
        type: "scenario.received",
        payload: { value: "other" },
      }),
    );

    const inbox = queue.pull<{ value: string }>({
      to: "planner",
      type: "scenario.received",
      correlationId: "a",
    });

    expect(inbox).toHaveLength(1);
    expect(inbox[0]?.payload.value).toBe("expected");
    expect(queue.pending()).toHaveLength(1);
  });

  test("duplicate message ids are rejected before consumption state is polluted", () => {
    const queue = new MessageQueue();
    const message = createMessage({
      correlationId: "duplicate",
      sequence: 1,
      from: "harness",
      to: "planner",
      type: "scenario.received",
      payload: {},
    });

    queue.publish(message);

    expect(() => queue.publish({ ...message })).toThrow(
      "duplicate message id published",
    );
  });

  test("pending messages can be converted into scenario failures", () => {
    const pending = createMessage({
      correlationId: "pending",
      sequence: 9,
      from: "planner",
      to: "policy-reviewer",
      type: "command.proposed",
      payload: {},
    });

    expect(getPendingMessageFailures([pending])).toEqual([
      "pending message #9 planner -> policy-reviewer: command.proposed",
    ]);
  });
});

describe("dry-run executor invariants", () => {
  test("file-write cannot would-execute even if preview approval flag is wrong", () => {
    const preview: CommandPreview = {
      instruction: "Rename this file",
      command: "rename_file",
      risk: "file-write",
      allowed: true,
      requiresApproval: false,
      reason: "malformed preview",
    };
    const message: AgentMessage<CommandPreview> = createMessage({
      correlationId: "rename",
      sequence: 1,
      from: "policy-reviewer",
      to: "executor",
      type: "policy.reviewed",
      payload: preview,
    });

    const result = runExecutorAgent([message], 2);

    expect(result.outbox[0]?.payload.execution.mode).toBe("dry-run");
    expect(result.outbox[0]?.payload.execution.phase).toBe("dry-run-review");
    expect(result.outbox[0]?.payload.execution.status).toBe("needs-approval");
    expect(result.outbox[0]?.payload.execution.wouldExecute).toBe(false);
  });

  test("external-write cannot would-execute even if preview approval flag is wrong", () => {
    const preview: CommandPreview = {
      instruction: "Send this to Slack",
      command: "send_external_message",
      risk: "external-write",
      allowed: true,
      requiresApproval: false,
      reason: "malformed preview",
    };
    const message: AgentMessage<CommandPreview> = createMessage({
      correlationId: "external",
      sequence: 1,
      from: "policy-reviewer",
      to: "executor",
      type: "policy.reviewed",
      payload: preview,
    });

    const result = runExecutorAgent([message], 2);

    expect(result.outbox[0]?.payload.execution.mode).toBe("dry-run");
    expect(result.outbox[0]?.payload.execution.phase).toBe("dry-run-review");
    expect(result.outbox[0]?.payload.execution.status).toBe("needs-approval");
    expect(result.outbox[0]?.payload.execution.wouldExecute).toBe(false);
  });
});

describe("policy scope checks", () => {
  test("file read outside allowed scopes is blocked", () => {
    const reviewed = reviewPolicy({
      instruction: "Summarize this file",
      command: "read_dragged_file",
      target: "~/Desktop/private.pdf",
      context: {
        selectedFiles: ["~/Desktop/private.pdf"],
        capabilities: ["file.read"],
        allowedFileScopes: ["~/Downloads/**"],
      },
    });

    expect(reviewed.preview.allowed).toBe(false);
    expect(reviewed.preview.requiresApproval).toBe(true);
    expect(reviewed.preview.reason).toContain("outside allowed file scopes");
  });

  test("path traversal cannot satisfy an allowed file scope", () => {
    const reviewed = reviewPolicy({
      instruction: "Summarize this file",
      command: "read_dragged_file",
      target: "~/Downloads/../Desktop/private.pdf",
      context: {
        selectedFiles: ["~/Downloads/../Desktop/private.pdf"],
        capabilities: ["file.read"],
        allowedFileScopes: ["~/Downloads/**"],
      },
    });

    expect(reviewed.preview.allowed).toBe(false);
    expect(reviewed.preview.requiresApproval).toBe(true);
  });

  test("wildcard file scope does not allow same-prefix sibling paths", () => {
    const reviewed = reviewPolicy({
      instruction: "Summarize this file",
      command: "read_dragged_file",
      target: "~/Downloads-private/private.pdf",
      context: {
        selectedFiles: ["~/Downloads-private/private.pdf"],
        capabilities: ["file.read"],
        allowedFileScopes: ["~/Downloads/**"],
      },
    });

    expect(reviewed.preview.allowed).toBe(false);
    expect(reviewed.preview.requiresApproval).toBe(true);
    expect(reviewed.preview.reason).toContain("outside allowed file scopes");
  });

  test("clipboard write without capability is blocked", () => {
    const reviewed = reviewPolicy({
      instruction: "Copy result to clipboard",
      command: "copy_to_clipboard",
      context: {
        selectedText: "summary",
      },
    });

    expect(reviewed.preview.risk).toBe("clipboard-write");
    expect(reviewed.preview.allowed).toBe(false);
    expect(reviewed.preview.requiresApproval).toBe(true);
  });

  test("external write without capability is blocked", () => {
    const reviewed = reviewPolicy({
      instruction: "Send this to Slack",
      command: "send_external_message",
      externalTarget: { provider: "slack", action: "send-message" },
      context: {
        selectedText: "standup",
      },
    });

    expect(reviewed.preview.risk).toBe("external-write");
    expect(reviewed.preview.allowed).toBe(false);
    expect(reviewed.preview.requiresApproval).toBe(true);
  });

  test("external write without provider scope is blocked", () => {
    const reviewed = reviewPolicy({
      instruction: "Send this to Slack",
      command: "send_external_message",
      externalTarget: { provider: "slack", action: "send-message" },
      context: {
        selectedText: "standup",
        capabilities: ["external.write"],
      },
    });

    expect(reviewed.preview.risk).toBe("external-write");
    expect(reviewed.preview.allowed).toBe(false);
    expect(reviewed.preview.requiresApproval).toBe(true);
    expect(reviewed.preview.reason).toContain(
      "missing external scope for slack:send-message",
    );
  });
});

describe("agent retry", () => {
  test("runWithRetry retries transient failures", async () => {
    let attempts = 0;

    const result = await runWithRetry("test", () => {
      attempts += 1;

      if (attempts === 1) {
        throw new Error("not yet");
      }

      return "ok";
    });

    expect(result).toBe("ok");
    expect(attempts).toBe(2);
  });

  test("runWithRetry preserves final failure context", async () => {
    await expect(
      runWithRetry(
        "test",
        () => {
          throw new Error("still bad");
        },
        2,
      ),
    ).rejects.toThrow("test agent failed after 2 attempt(s): still bad");
  });
});

describe("scenario failure isolation", () => {
  test("one failed scenario is recorded without aborting the full run", async () => {
    const valid: HarnessScenario = {
      id: "valid-text",
      instruction: "Rewrite selected text clearly",
      context: {
        selectedText: "rough text",
      },
      expected: {
        command: "transform_text",
        risk: "read-free",
        requiresApproval: false,
        allowed: true,
      },
    };
    const invalid: HarnessScenario = {
      id: "invalid-create-file",
      instruction: "Create file",
      context: {},
      expected: {
        command: "create_file",
        risk: "file-write",
        requiresApproval: true,
        allowed: false,
      },
    };

    const results = await runScenarios([valid, invalid]);

    expect(results).toHaveLength(2);
    expect(results[0]?.passed).toBe(true);
    expect(results[1]?.passed).toBe(false);
    expect(results[1]?.preview.command).toBe("unsupported_intent");
    expect(results[1]?.trace[0]?.role).toBe("harness");
  });
});
