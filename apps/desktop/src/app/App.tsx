import { CommandPalette } from "../features/command-palette/CommandPalette";
import { HistoryPanel } from "../features/history/HistoryPanel";
import { PermissionPanel } from "../features/permissions/PermissionPanel";
import { SettingsPanel } from "../features/settings/SettingsPanel";

export function App() {
  return (
    <main className="app-shell">
      <section className="command-region" aria-label="Orune command palette">
        <CommandPalette />
      </section>

      <aside className="side-region" aria-label="Orune status">
        <PermissionPanel />
        <HistoryPanel />
        <SettingsPanel />
      </aside>
    </main>
  );
}
