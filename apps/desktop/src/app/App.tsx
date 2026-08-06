import { useEffect, useState } from "react";
import { CommandPalette } from "../features/command-palette/CommandPalette";
import { HistoryPanel } from "../features/history/HistoryPanel";
import { PermissionPanel } from "../features/permissions/PermissionPanel";
import { SettingsPanel } from "../features/settings/SettingsPanel";
import { listenOruneShortcut } from "../lib/tauri";

export function App() {
  const [shortcutSignal, setShortcutSignal] = useState(0);

  useEffect(() => {
    let disposeShortcutListener: (() => void) | undefined;
    let isDisposed = false;

    listenOruneShortcut(() => {
      setShortcutSignal((signal) => signal + 1);
    }).then((unlisten) => {
      if (isDisposed) {
        unlisten();
        return;
      }

      disposeShortcutListener = unlisten;
    });

    function handleLocalShortcut(event: KeyboardEvent) {
      if (!(event.metaKey || event.ctrlKey) || !event.shiftKey) {
        return;
      }

      if (event.code !== "Space") {
        return;
      }

      event.preventDefault();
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
        <CommandPalette shortcutSignal={shortcutSignal} />
      </section>

      <aside className="side-region" aria-label="Orune status">
        <PermissionPanel />
        <HistoryPanel />
        <SettingsPanel />
      </aside>
    </main>
  );
}
