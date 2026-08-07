import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";

export const OPEN_COMMAND_PALETTE_EVENT = "orune:shortcut:open-command-palette";

export type ShortcutPayload = {
  shortcut: string;
  action: "open-command-palette";
};

export function isTauriRuntime() {
  if (typeof window === "undefined") {
    return false;
  }

  return Boolean(window.__TAURI_INTERNALS__);
}

export async function invokeOrune<T>(
  command: string,
  args?: Record<string, unknown>,
): Promise<T> {
  if (!isTauriRuntime()) {
    return `Preview only: ${command}` as T;
  }

  return invoke<T>(command, args);
}

export async function listenOruneShortcut(
  handler: (payload: ShortcutPayload) => void,
) {
  if (!isTauriRuntime()) {
    return () => undefined;
  }

  return listen<ShortcutPayload>(OPEN_COMMAND_PALETTE_EVENT, (event) => {
    handler(event.payload);
  });
}

declare global {
  interface Window {
    __TAURI_INTERNALS__?: unknown;
  }
}
