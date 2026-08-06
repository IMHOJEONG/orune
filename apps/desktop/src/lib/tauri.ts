import { invoke } from "@tauri-apps/api/core";

export function isTauriRuntime() {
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

declare global {
  interface Window {
    __TAURI_INTERNALS__?: unknown;
  }
}
