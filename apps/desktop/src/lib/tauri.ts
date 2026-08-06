import { invoke } from "@tauri-apps/api/core";

export async function invokeOrune<T>(
  command: string,
  args?: Record<string, unknown>,
): Promise<T> {
  if (!window.__TAURI_INTERNALS__) {
    return `Preview only: ${command}` as T;
  }

  return invoke<T>(command, args);
}

declare global {
  interface Window {
    __TAURI_INTERNALS__?: unknown;
  }
}
