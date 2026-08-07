import { useCallback, useEffect, useState } from "react";
import {
  CommandPalette,
  type CommandPalettePreviewState,
} from "../features/command-palette/CommandPalette";
import { HistoryPanel } from "../features/history/HistoryPanel";
import { PermissionPanel } from "../features/permissions/PermissionPanel";
import { SettingsPanel } from "../features/settings/SettingsPanel";
import { recordAuditEvent } from "../lib/audit-log";
import type { DesktopCommandPreview } from "../lib/command-preview";
import { listenOruneShortcut } from "../lib/tauri";

export function App() {
  const [shortcutSignal, setShortcutSignal] = useState(0);
  const [activePreview, setActivePreview] =
    useState<DesktopCommandPreview | null>(null);
  const [activeContext, setActiveContext] =
    useState<CommandPalettePreviewState["context"]>(undefined);

  const handlePreviewStateChange = useCallback(
    (state: CommandPalettePreviewState) => {
      setActivePreview(state.preview);
      setActiveContext(state.context);
    },
    [],
  );

  useEffect(() => {
    let disposeShortcutListener: (() => void) | undefined;
    let isDisposed = false;

    listenOruneShortcut((payload) => {
      recordAuditEvent(createShortcutAuditEvent(payload.shortcut));
      setShortcutSignal((signal) => signal + 1);
    }).then((unlisten) => {
      if (isDisposed) {
        unlisten();
        return;
      }

      disposeShortcutListener = unlisten;
    });

    function handleLocalShortcut(event: KeyboardEvent) {
      if (!isCommandPaletteShortcut(event)) {
        return;
      }

      event.preventDefault();
      recordAuditEvent(createShortcutAuditEvent(formatLocalShortcut(event)));
      setShortcutSignal((signal) => signal + 1);
    }

    window.addEventListener("keydown", handleLocalShortcut);

    return () => {
      isDisposed = true;
      disposeShortcutListener?.();
      window.removeEventListener("keydown", handleLocalShortcut);
    };
  }, []);

  return (
    <main className="app-shell">
      <section className="command-region" aria-label="Orune command palette">
        <CommandPalette
          shortcutSignal={shortcutSignal}
          onPreviewStateChange={handlePreviewStateChange}
        />
      </section>

      <aside className="side-region" aria-label="Orune status">
        <PermissionPanel preview={activePreview} context={activeContext} />
        <HistoryPanel />
        <SettingsPanel />
      </aside>
    </main>
  );
}

export type ShortcutLikeEvent = Pick<
  KeyboardEvent,
  "code" | "ctrlKey" | "metaKey" | "shiftKey"
>;

export function isCommandPaletteShortcut(event: ShortcutLikeEvent) {
  return (
    (event.metaKey || event.ctrlKey) && event.shiftKey && event.code === "Space"
  );
}

export function createShortcutAuditEvent(shortcut: string) {
  return {
    name: "shortcut.open" as const,
    status: "opened" as const,
    detail: shortcut,
  };
}

function formatLocalShortcut(event: ShortcutLikeEvent) {
  const primary = event.metaKey ? "Command" : "Control";
  return `${primary}+Shift+Space`;
}
