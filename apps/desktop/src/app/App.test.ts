import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { Window } from "happy-dom";
import React, { act } from "react";
import type { Root } from "react-dom/client";
import { App, createShortcutAuditEvent, isCommandPaletteShortcut } from "./App";
import { getAuditLogSnapshot, resetAuditLog } from "../lib/audit-log";
import {
  createTextTransformResult,
  simulatedFailureTextResultProvider,
  simulatedPartialTextResultProvider,
  type TextResultProvider,
  type TextResultProviderInput,
} from "../lib/text-result-provider";

let windowRef: Window | undefined;
let root: Root | undefined;
let container: HTMLDivElement | undefined;
let originalGlobalDescriptors: Array<
  [name: string, descriptor: PropertyDescriptor | undefined]
> = [];

const domGlobalNames = [
  "window",
  "document",
  "navigator",
  "HTMLElement",
  "HTMLButtonElement",
  "HTMLTextAreaElement",
  "Event",
  "InputEvent",
  "KeyboardEvent",
  "MouseEvent",
  "Node",
  "IS_REACT_ACT_ENVIRONMENT",
];

beforeEach(() => {
  resetAuditLog();
  windowRef = new Window({
    url: "http://localhost",
  });
  container = windowRef.document.createElement("div") as HTMLDivElement;
  windowRef.document.body.append(container);
  originalGlobalDescriptors = domGlobalNames.map((name) => [
    name,
    Object.getOwnPropertyDescriptor(globalThis, name),
  ]);

  installDomGlobal("window", windowRef);
  installDomGlobal("document", windowRef.document);
  installDomGlobal("navigator", windowRef.navigator);
  installDomGlobal("HTMLElement", windowRef.HTMLElement);
  installDomGlobal("HTMLButtonElement", windowRef.HTMLButtonElement);
  installDomGlobal("HTMLTextAreaElement", windowRef.HTMLTextAreaElement);
  installDomGlobal("Event", windowRef.Event);
  installDomGlobal("InputEvent", windowRef.InputEvent);
  installDomGlobal("KeyboardEvent", windowRef.KeyboardEvent);
  installDomGlobal("MouseEvent", windowRef.MouseEvent);
  installDomGlobal("Node", windowRef.Node);
  installDomGlobal("IS_REACT_ACT_ENVIRONMENT", true);
});

afterEach(async () => {
  if (root) {
    await act(async () => {
      root?.unmount();
    });
  }

  root = undefined;
  container = undefined;
  windowRef = undefined;

  restoreDomGlobals();
});

describe("App shortcut flow", () => {
  test("accepts the command palette shortcut", () => {
    expect(
      isCommandPaletteShortcut({
        code: "Space",
        ctrlKey: false,
        metaKey: true,
        shiftKey: true,
      }),
    ).toBe(true);

    expect(
      isCommandPaletteShortcut({
        code: "Space",
        ctrlKey: true,
        metaKey: false,
        shiftKey: true,
      }),
    ).toBe(true);
  });

  test("rejects non-command-palette shortcuts", () => {
    expect(
      isCommandPaletteShortcut({
        code: "Space",
        ctrlKey: false,
        metaKey: true,
        shiftKey: false,
      }),
    ).toBe(false);
    expect(
      isCommandPaletteShortcut({
        code: "KeyK",
        ctrlKey: true,
        metaKey: false,
        shiftKey: true,
      }),
    ).toBe(false);
  });

  test("creates shortcut audit metadata without context capture data", () => {
    const event = createShortcutAuditEvent("Command+Shift+Space");

    expect(event).toEqual({
      name: "shortcut.open",
      status: "opened",
      detail: "Command+Shift+Space",
    });
    expect(JSON.stringify(event)).not.toContain("clipboard");
    expect(JSON.stringify(event)).not.toContain("screenshot");
    expect(JSON.stringify(event)).not.toContain("selectedText");
  });

  test("shows status panels through a tabbed desktop inspector", async () => {
    await renderApp();

    expect(getSelectedTabLabel()).toBe("Capabilities");
    expect(getBodyText()).toContain("No active preview.");
    expect(getBodyText()).not.toContain("No audit events yet.");
    expect(getBodyText()).not.toContain("Provider settings");

    await clickButton("Audit");

    expect(getSelectedTabLabel()).toBe("Audit");
    expect(getBodyText()).toContain("No audit events yet.");
    expect(getBodyText()).not.toContain("No active preview.");
    expect(getBodyText()).not.toContain("Provider settings");

    await clickButton("Settings");

    expect(getSelectedTabLabel()).toBe("Settings");
    expect(getBodyText()).toContain("Provider settings");
    expect(getBodyText()).toContain("Local draft");
    expect(getBodyText()).toContain("Free deterministic fallback");
    expect(getBodyText()).toContain("External model");
    expect(getBodyText()).toContain("Planned");
    expect(getBodyText()).not.toContain("No active preview.");
    expect(getBodyText()).not.toContain("No audit events yet.");
  });

  test("lets the user select local model beta from settings", async () => {
    await renderApp();

    await clickButton("Settings");
    expect(getBodyText()).toContain("Local Model Beta");
    expect(getProviderCardText("Local Model Beta")).toContain("Beta");

    await clickButton("Use provider");

    expect(getProviderCardText("Local Model Beta")).toContain("Active");
    expect(getProviderCardText("Local Model Beta")).toContain(
      "Local Ollama at 127.0.0.1",
    );
  });

  test("updates PermissionPanel from a shortcut-triggered preview without auto-attaching context", async () => {
    await renderApp();

    dispatchShortcut();

    const textarea = getInstructionInput();
    expect(windowRef?.document.activeElement).toBe(textarea);
    expect(getBodyText()).toContain("Opened from global shortcut");
    expect(getBodyText()).toContain("No active preview.");
    expect(getBodyText()).not.toContain(
      "Context capability attached before preview.",
    );

    await setTextareaValue(textarea, "Summarize clipboard");
    await clickButton("Preview Act");
    await waitForText("read_clipboard");

    const bodyText = getBodyText();
    expect(bodyText).toContain("Blocked by policy");
    expect(bodyText).toContain("missing clipboard.read capability");
    expect(bodyText).toContain("Missing capability");
    expect(bodyText).toContain("Read clipboard must be explicitly attached");
    expect(bodyText).toContain("Capabilities");
    expect(bodyText).toContain("View only");
    expect(bodyText).toContain("Read clipboard");
    expect(bodyText).toContain("Missing");
    expect(bodyText).not.toContain("Clipboard:");
    expect(bodyText).not.toContain("Selection:");
    expect(bodyText).not.toContain("Screenshot: reference");
    expect(findButton("Approve")).toBeUndefined();
    expect(findButton("Execute Approved")).toBeUndefined();
  });

  test("renders a text transform result after running a safe preview", async () => {
    await renderApp();

    const textarea = getInstructionInput();

    await setTextareaValue(textarea, "Rewrite: rough draft text");
    await clickButton("Preview Act");
    await waitForText("transform_text");
    await clickButton("Run Preview");
    await waitForText("Transform draft");

    const bodyText = getBodyText();
    expect(bodyText).toContain("Execution Complete");
    expect(bodyText).toContain("Local rule draft. Not model output.");
    expect(bodyText).toContain("Deterministic fallback for structure and speed.");
    expect(bodyText).toContain("Polished final draft copy.");
    expect(bodyText).toContain("Instruction");
    expect(bodyText).toContain("Instruction only");
    expect(bodyText).toContain("Output");
    expect(bodyText).toContain("Rule draft");
    expect(bodyText).toContain("Metadata only");
    expect(bodyText).toContain("Network");
    expect(bodyText).toContain("Not sent");
    expect(bodyText).toContain("Requires grant");
    expect(bodyText).toContain("Copy uses only this generated result.");
    expect(bodyText).toContain("Notify sends only a local completion alert.");
    expect(bodyText).toContain("Grant Copy");
    expect(bodyText).toContain("Notify");
    expect(bodyText).not.toContain("Missing capability");
  });

  test("runs a ready-to-use polite draft preset", async () => {
    await renderApp();

    await clickButton("Polite");
    expect(getInstructionInput().value).toBe("Make polite: send the report now");

    await clickButton("Preview Act");
    await waitForText("transform_text");
    await clickButton("Run Preview");
    await waitForText("Polite reply draft");

    const bodyText = getBodyText();
    expect(bodyText).toContain(
      "Could you please help with the following when you have a chance?",
    );
    expect(bodyText).toContain("when you have a chance");
    expect(bodyText).toContain("Thank you.");
    expect(bodyText).toContain("Grant Copy");
  });

  test("runs the action items preset as a structured local draft", async () => {
    await renderApp();

    await clickButton("Actions");
    expect(getInstructionInput().value).toBe(
      "Action items: confirm owner. send notes. schedule review.",
    );

    await clickButton("Preview Act");
    await waitForText("transform_text");
    await clickButton("Run Preview");
    await waitForText("Action items draft");

    const bodyText = getBodyText();
    expect(bodyText).toContain("Local rule draft. Not model output.");
    expect(bodyText).toContain("1. Confirm owner.");
    expect(bodyText).toContain("2. Send notes.");
    expect(bodyText).toContain("3. Schedule review.");
  });

  test("copies a generated text result only after clipboard write grant", async () => {
    await renderApp();

    const textarea = getInstructionInput();

    await setTextareaValue(textarea, "Rewrite: rough draft text");
    await clickButton("Preview Act");
    await waitForText("transform_text");
    await clickButton("Run Preview");
    await waitForText("Grant Copy");

    await clickButton("Grant Copy");
    await waitForText("Copy Result");
    expect(getBodyText()).toContain("Clipboard write granted for this result");
    expect(getBodyText()).toContain("Copy granted");

    await clickButton("Copy Result");
    await waitForText("Result copy completed");

    const bodyText = getBodyText();
    expect(bodyText).toContain("copy_to_clipboard");
    expect(bodyText).toContain("Execution Complete");
    expect(bodyText).not.toContain("missing clipboard payload preview");
  });

  test("keeps result network trust copy after local notification", async () => {
    await renderApp();

    const textarea = getInstructionInput();

    await setTextareaValue(textarea, "Rewrite: rough draft text");
    await clickButton("Preview Act");
    await waitForText("transform_text");
    await clickButton("Run Preview");
    await waitForText("Notify");

    await clickButton("Notify");
    await waitForText("Result notification sent");

    const bodyText = getBodyText();
    expect(bodyText).toContain("Network");
    expect(bodyText).toContain("Not sent");
    expect(bodyText).toContain("Result notification sent");
    expect(bodyText).toContain("Notify sends only a local completion alert.");
  });

  test("marks external model provider results as sent to provider", async () => {
    let providerCalls = 0;
    const externalProvider: TextResultProvider = {
      kind: "openai-compatible-planned",
      label: "External model",
      freeToRunLocally: false,
      async generate(input) {
        providerCalls += 1;
        const result = createTextTransformResult(
          input,
          "openai-compatible-planned",
        );

        if (!result) {
          throw new Error("No result.");
        }

        return {
          status: "ready",
          result,
        };
      },
    };

    await renderApp({ textResultProvider: externalProvider });

    const textarea = getInstructionInput();

    await setTextareaValue(textarea, "Rewrite: rough draft text");
    await clickButton("Preview Act");
    await waitForText("transform_text");
    await clickButton("Run Preview");
    await waitForText("Provider consent required");

    expect(providerCalls).toBe(0);
    expect(getBodyText()).toContain(
      "Source text has not been sent. Grant provider consent only if this run may send the attached context to the external provider.",
    );
    expect(getBodyText()).toContain("Requires consent");
    expect(getBodyText()).toContain("Prompt");
    expect(getBodyText()).toContain("Not stored");
    expect(getBodyText()).toContain("Result");
    expect(getBodyText()).toContain("Ephemeral");
    expect(getBodyText()).toContain("Transfer");
    expect(getBodyText()).toContain("Not started");

    await clickButton("Grant Provider Consent");
    await waitForText("Provider consent granted for this run");
    await clickButton("Run Preview");
    await waitForText("External model draft. Source was sent to provider.");

    const bodyText = getBodyText();
    expect(providerCalls).toBe(1);
    expect(bodyText).toContain("Provider");
    expect(bodyText).toContain("External model");
    expect(bodyText).toContain("Output");
    expect(bodyText).toContain("Model draft");
    expect(bodyText).toContain("Network: Sent to provider");
    expect(bodyText).toContain("Network: Not sent");
    expect(bodyText).toContain(
      "Model-generated draft. Review facts and tone before sending.",
    );
    expect(bodyText).toContain("Prompt is not stored.");
    expect(bodyText).toContain("Result stays ephemeral");
    expect(bodyText).toContain("Network");
    expect(bodyText).toContain("Sent to provider");
    expect(bodyText).not.toContain("Local rule draft. Not model output.");
  });

  test("compares a model draft against a local draft baseline", async () => {
    const providerInputs: TextResultProviderInput[] = [];
    const baselineInputs: TextResultProviderInput[] = [];
    const localModelProvider: TextResultProvider = {
      kind: "ollama-planned",
      label: "Local Model Beta",
      freeToRunLocally: true,
      async generate(input) {
        providerInputs.push(input);
        const result = createTextTransformResult(input, "ollama-planned");

        if (!result) {
          throw new Error("No result.");
        }

        return {
          status: "ready",
          result: {
            ...result,
            title: "Model transform draft",
            body: "Model-only polished line.",
          },
        };
      },
    };
    const localBaselineProvider: TextResultProvider = {
      kind: "local-draft",
      label: "Local draft baseline",
      freeToRunLocally: true,
      async generate(input) {
        baselineInputs.push(input);
        const result = createTextTransformResult(input, "local-draft");

        if (!result) {
          throw new Error("No baseline result.");
        }

        return {
          status: "ready",
          result,
        };
      },
    };

    await renderApp({
      textResultProvider: localModelProvider,
      localDraftComparisonProvider: localBaselineProvider,
    });

    const textarea = getInstructionInput();

    await setTextareaValue(textarea, "Rewrite: rough comparison text");
    await clickButton("Preview Act");
    await waitForText("transform_text");
    await clickButton("Run Preview");
    await waitForText("Draft comparison");

    let bodyText = getBodyText();
    expect(bodyText).toContain("Model-only polished line.");
    expect(bodyText).toContain("Local draft baseline");
    expect(bodyText).toContain("Network: Local only");
    expect(bodyText).toContain("Network: Not sent");
    expect(bodyText).toContain("Polished comparison copy.");
    expect(bodyText).toContain("Model draft is current copy target.");
    expect(bodyText).toContain(
      "Neither comparison draft is stored in history.",
    );
    expect(JSON.stringify(getAuditLogSnapshot())).not.toContain(
      "Model-only polished line.",
    );
    expect(JSON.stringify(getAuditLogSnapshot())).not.toContain(
      "Polished comparison copy.",
    );
    expect(providerInputs).toHaveLength(1);
    expect(baselineInputs).toHaveLength(1);
    expect(baselineInputs[0]?.previewId).toBe(providerInputs[0]?.previewId);
    expect(baselineInputs[0]?.instruction).toBe(
      providerInputs[0]?.instruction,
    );
    expect(baselineInputs[0]?.context).toEqual(providerInputs[0]?.context);

    await clickButton("Use Baseline");
    await waitForText("Using local draft baseline");

    bodyText = getBodyText();
    expect(bodyText).toContain("Local rule draft. Not model output.");
    expect(bodyText).toContain("Polished comparison copy.");
    expect(bodyText).not.toContain("Draft comparison");
    expect(bodyText).not.toContain("Model-only polished line.");
    expect(JSON.stringify(getAuditLogSnapshot())).not.toContain(
      "Model-only polished line.",
    );
    expect(JSON.stringify(getAuditLogSnapshot())).not.toContain(
      "Polished comparison copy.",
    );
  });

  test("does not auto-create a baseline when local model beta fails", async () => {
    let baselineCalls = 0;
    const failingLocalModelProvider: TextResultProvider = {
      kind: "ollama-planned",
      label: "Local Model Beta",
      freeToRunLocally: true,
      async generate() {
        throw new Error("local model unavailable");
      },
    };
    const localBaselineProvider: TextResultProvider = {
      kind: "local-draft",
      label: "Local draft baseline",
      freeToRunLocally: true,
      async generate(input) {
        baselineCalls += 1;
        const result = createTextTransformResult(input, "local-draft");

        if (!result) {
          throw new Error("No baseline result.");
        }

        return {
          status: "ready",
          result,
        };
      },
    };

    await renderApp({
      textResultProvider: failingLocalModelProvider,
      localDraftComparisonProvider: localBaselineProvider,
    });

    const textarea = getInstructionInput();

    await setTextareaValue(textarea, "Rewrite: rough local model failure text");
    await clickButton("Preview Act");
    await waitForText("transform_text");
    await clickButton("Run Preview");
    await waitForText("Result failed");

    const failedBodyText = getBodyText();
    expect(baselineCalls).toBe(0);
    expect(failedBodyText).toContain("Retry Provider");
    expect(failedBodyText).toContain("Use Local Draft");
    expect(failedBodyText).not.toContain("Draft comparison");
    expect(failedBodyText).not.toContain("Local draft baseline");
    expect(failedBodyText).not.toContain("Polished local model failure copy.");

    await clickButton("Use Local Draft");
    await waitForText("Local rule draft. Not model output.");

    const fallbackBodyText = getBodyText();
    expect(baselineCalls).toBe(0);
    expect(fallbackBodyText).toContain("Polished local model failure copy.");
    expect(fallbackBodyText).not.toContain("Draft comparison");
  });

  test("runs local draft fallback when network is disabled for an external provider", async () => {
    let providerCalls = 0;
    const externalProvider: TextResultProvider = {
      kind: "openai-compatible-planned",
      label: "External model",
      freeToRunLocally: false,
      async generate(input) {
        providerCalls += 1;
        const result = createTextTransformResult(
          input,
          "openai-compatible-planned",
        );

        if (!result) {
          throw new Error("No result.");
        }

        return {
          status: "ready",
          result,
        };
      },
    };

    await renderApp({
      textResultProvider: externalProvider,
      networkDisabled: true,
    });

    await clickButton("Settings");
    expect(getBodyText()).toContain(
      "Network disabled. Preselected Local draft instead of External model.",
    );

    const textarea = getInstructionInput();

    await setTextareaValue(textarea, "Rewrite: rough draft text");
    await clickButton("Preview Act");
    await waitForText("transform_text");
    await clickButton("Run Preview");
    await waitForText("Local rule draft. Not model output.");

    const bodyText = getBodyText();
    expect(providerCalls).toBe(0);
    expect(bodyText).toContain("Network");
    expect(bodyText).toContain("Not sent");
    expect(bodyText).toContain("Polished final draft copy.");
    expect(bodyText).not.toContain("Provider consent required");
    expect(bodyText).not.toContain("Sent to provider");
  });

  test("keeps partial provider results usable for user actions", async () => {
    await renderApp({ textResultProvider: simulatedPartialTextResultProvider });

    const textarea = getInstructionInput();

    await setTextareaValue(textarea, "Rewrite: rough partial text");
    await clickButton("Preview Act");
    await waitForText("transform_text");
    await clickButton("Run Preview");
    await waitForText("Partial result");

    const bodyText = getBodyText();
    expect(bodyText).toContain("Polished partial copy.");
    expect(bodyText).toContain("Instruction");
    expect(bodyText).toContain("Grant Copy");
    expect(bodyText).toContain("Notify");

    await clickButton("Grant Copy");
    await waitForText("Copy Result");
    await clickButton("Copy Result");
    await waitForText("Result copy completed");

    expect(getBodyText()).toContain("copy_to_clipboard");
    expect(getBodyText()).not.toContain("missing clipboard payload preview");
  });

  test("shows provider failure without exposing result actions", async () => {
    await renderApp({ textResultProvider: simulatedFailureTextResultProvider });

    const textarea = getInstructionInput();

    await setTextareaValue(textarea, "Rewrite: __SOURCE_SENTINEL__");
    await clickButton("Preview Act");
    await waitForText("transform_text");
    await clickButton("Run Preview");
    await waitForText("Result failed");

    const bodyText = getBodyText();
    expect(bodyText).toContain("Simulated provider failure.");
    expect(bodyText).toContain("Retry Provider");
    expect(bodyText).toContain("Use Local Draft");
    expect(bodyText).toContain(
      "Retry Provider calls the same provider again.",
    );
    expect(bodyText).not.toContain("Grant Copy");
    expect(bodyText).not.toContain("Copy Result");
    expect(bodyText).not.toContain("Notify");
  });

  test("retries a failed provider result from the executed preview", async () => {
    let providerCalls = 0;
    const flakyProvider: TextResultProvider = {
      kind: "simulated-diagnostic",
      label: "Flaky diagnostic",
      freeToRunLocally: true,
      async generate(input) {
        providerCalls += 1;

        if (providerCalls === 1) {
          throw new Error("temporary provider failure");
        }

        const result = createTextTransformResult(input, "simulated-diagnostic");

        if (!result) {
          throw new Error("No result.");
        }

        return {
          status: "ready",
          result,
        };
      },
    };

    await renderApp({ textResultProvider: flakyProvider });

    const textarea = getInstructionInput();

    await setTextareaValue(textarea, "Rewrite: rough retry text");
    await clickButton("Preview Act");
    await waitForText("transform_text");
    await clickButton("Run Preview");
    await waitForText("Result failed");

    expect(providerCalls).toBe(1);
    expect(countAuditEvents("command.execute")).toBe(1);

    await clickButton("Retry Provider");
    await waitForText("Simulated local result. Not model output.");

    const bodyText = getBodyText();
    expect(providerCalls).toBe(2);
    expect(countAuditEvents("command.execute")).toBe(1);
    expect(bodyText).toContain("Polished retry copy.");
    expect(bodyText).toContain("Diagnostic");
    expect(bodyText).toContain("Grant Copy");
    expect(bodyText).not.toContain("Text result provider failed.");
  });

  test("uses local draft fallback after provider failure by user choice", async () => {
    await renderApp({ textResultProvider: simulatedFailureTextResultProvider });

    const textarea = getInstructionInput();

    await setTextareaValue(textarea, "Rewrite: rough fallback text");
    await clickButton("Preview Act");
    await waitForText("transform_text");
    await clickButton("Run Preview");
    await waitForText("Result failed");

    await clickButton("Use Local Draft");
    await waitForText("Local rule draft. Not model output.");

    const bodyText = getBodyText();
    expect(bodyText).toContain("Polished fallback copy.");
    expect(bodyText).toContain("Rule draft");
    expect(bodyText).toContain("Network");
    expect(bodyText).toContain("Not sent");
    expect(bodyText).toContain("Grant Copy");
    expect(bodyText).not.toContain("Retry Provider");
    expect(bodyText).not.toContain("Use Local Draft");
  });

  test("does not render unexpected raw provider errors", async () => {
    const rawFailureProvider: TextResultProvider = {
      kind: "simulated-diagnostic",
      label: "Raw failure",
      freeToRunLocally: true,
      async generate() {
        throw new Error("secret raw provider payload");
      },
    };

    await renderApp({ textResultProvider: rawFailureProvider });

    const textarea = getInstructionInput();

    await setTextareaValue(textarea, "Rewrite: public text");
    await clickButton("Preview Act");
    await waitForText("transform_text");
    await clickButton("Run Preview");
    await waitForText("Result failed");

    const bodyText = getBodyText();
    expect(bodyText).toContain("Text result provider failed.");
    expect(bodyText).not.toContain("secret raw provider payload");
    expect(bodyText).not.toContain("Grant Copy");
  });
});

async function renderApp(props?: {
  textResultProvider?: TextResultProvider;
  localDraftComparisonProvider?: TextResultProvider;
  networkDisabled?: boolean;
}) {
  if (!container) {
    throw new Error("DOM test container was not initialized.");
  }

  await act(async () => {
    const { createRoot } = await import("react-dom/client");
    root = createRoot(container);
    root.render(React.createElement(App, props));
  });
}

function dispatchShortcut() {
  if (!windowRef) {
    throw new Error("DOM window was not initialized.");
  }

  act(() => {
    windowRef?.dispatchEvent(
      new windowRef.KeyboardEvent("keydown", {
        code: "Space",
        metaKey: true,
        shiftKey: true,
        bubbles: true,
        cancelable: true,
      }),
    );
  });
}

function getInstructionInput() {
  const textarea = windowRef?.document.querySelector<HTMLTextAreaElement>(
    'textarea[aria-label="Command instruction"]',
  );

  if (!textarea) {
    throw new Error("Command instruction textarea was not rendered.");
  }

  return textarea;
}

async function setTextareaValue(textarea: HTMLTextAreaElement, value: string) {
  await act(async () => {
    setNativeTextareaValue(textarea, value);
    textarea.dispatchEvent(
      new windowRef!.InputEvent("input", {
        bubbles: true,
        inputType: "insertText",
        data: value,
      }),
    );
    textarea.dispatchEvent(new windowRef!.Event("change", { bubbles: true }));
  });
}

async function clickButton(label: string) {
  const button = findButton(label);

  if (!button) {
    throw new Error(`Button not found: ${label}`);
  }

  await act(async () => {
    button.click();
    await flushAsync();
  });
}

function setNativeTextareaValue(textarea: HTMLTextAreaElement, value: string) {
  const valueSetter = Object.getOwnPropertyDescriptor(
    windowRef?.HTMLTextAreaElement.prototype,
    "value",
  )?.set;

  if (!valueSetter) {
    textarea.value = value;
    return;
  }

  valueSetter.call(textarea, value);
}

async function waitForText(text: string) {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    await flushAsync();

    if (getBodyText().includes(text)) {
      return;
    }
  }

  throw new Error(`Timed out waiting for text: ${text}`);
}

async function flushAsync() {
  await Promise.resolve();
  await windowRef?.happyDOM.waitUntilComplete();
}

function findButton(label: string) {
  return Array.from(windowRef?.document.querySelectorAll("button") ?? []).find(
    (button) => button.textContent?.trim() === label,
  );
}

function getSelectedTabLabel() {
  const selectedTab = windowRef?.document.querySelector(
    'button[role="tab"][aria-selected="true"]',
  );

  return selectedTab?.textContent?.trim();
}

function getBodyText() {
  return windowRef?.document.body.textContent ?? "";
}

function getProviderCardText(providerName: string) {
  const card = Array.from(
    windowRef?.document.querySelectorAll("article") ?? [],
  ).find((article) => article.getAttribute("aria-label") === `${providerName} provider`);

  if (!card) {
    throw new Error(`Missing provider card for ${providerName}.`);
  }

  return card.textContent ?? "";
}

function countAuditEvents(name: string) {
  return getAuditLogSnapshot().filter((event) => event.name === name).length;
}

function installDomGlobal(name: string, value: unknown) {
  Object.defineProperty(globalThis, name, {
    configurable: true,
    value,
  });
}

function restoreDomGlobals() {
  for (const [name, descriptor] of originalGlobalDescriptors.reverse()) {
    if (descriptor) {
      Object.defineProperty(globalThis, name, descriptor);
      continue;
    }

    delete (globalThis as Record<string, unknown>)[name];
  }

  originalGlobalDescriptors = [];
}
