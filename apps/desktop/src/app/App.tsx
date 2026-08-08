import { type ReactNode, useCallback, useEffect, useId, useState } from "react";
import {
  CommandPalette,
  type CommandPalettePreviewState,
} from "../features/command-palette/CommandPalette";
import { HistoryPanel } from "../features/history/HistoryPanel";
import { PermissionPanel } from "../features/permissions/PermissionPanel";
import { SettingsPanel } from "../features/settings/SettingsPanel";
import { recordAuditEvent } from "../lib/audit-log";
import type { DesktopCommandPreview } from "../lib/command-preview";
import { createOllamaTextResultProvider } from "../lib/ollama-model-provider";
import { listenOruneShortcut } from "../lib/tauri";
import {
  localDraftTextResultProvider,
  resolveTextResultProvider,
  type TextResultProvider,
  type TextResultProviderKind,
} from "../lib/text-result-provider";

type AppProps = {
  textResultProvider?: TextResultProvider;
  localDraftComparisonProvider?: TextResultProvider;
  networkDisabled?: boolean;
};

export function App({
  textResultProvider,
  localDraftComparisonProvider,
  networkDisabled = false,
}: AppProps = {}) {
  const [shortcutSignal, setShortcutSignal] = useState(0);
  const [activePreview, setActivePreview] =
    useState<DesktopCommandPreview | null>(null);
  const [activeContext, setActiveContext] =
    useState<CommandPalettePreviewState["context"]>(undefined);
  const [selectedProviderKind, setSelectedProviderKind] =
    useState<TextResultProviderKind>("local-draft");
  const providerResolution = resolveTextResultProvider({
    preferredProvider:
      textResultProvider ?? getSelectableTextResultProvider(selectedProviderKind),
    networkDisabled,
  });
  const activeTextResultProvider = providerResolution.activeProvider;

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
          textResultProvider={activeTextResultProvider}
          localDraftComparisonProvider={localDraftComparisonProvider}
        />
      </section>

      <aside className="side-region" aria-label="Orune status">
        <InspectorPanel
          panels={[
            {
              id: "capabilities",
              label: "Capabilities",
              content: (
                <PermissionPanel
                  preview={activePreview}
                  context={activeContext}
                />
              ),
            },
            {
              id: "audit",
              label: "Audit",
              content: <HistoryPanel />,
            },
            {
              id: "settings",
              label: "Settings",
              content: (
                <SettingsPanel
                  activeProviderKind={activeTextResultProvider.kind}
                  requestedProviderKind={providerResolution.requestedProviderKind}
                  fallbackReason={providerResolution.fallbackReason}
                  onProviderSelect={
                    textResultProvider ? undefined : setSelectedProviderKind
                  }
                />
              ),
            },
          ]}
        />
      </aside>
    </main>
  );
}

const ollamaTextResultProvider = createOllamaTextResultProvider();

function getSelectableTextResultProvider(providerKind: TextResultProviderKind) {
  if (providerKind === "ollama-planned") {
    return ollamaTextResultProvider;
  }

  return localDraftTextResultProvider;
}

type InspectorPanelItem = {
  id: "capabilities" | "audit" | "settings";
  label: string;
  content: ReactNode;
};

function InspectorPanel({ panels }: { panels: InspectorPanelItem[] }) {
  const [activePanelId, setActivePanelId] =
    useState<InspectorPanelItem["id"]>("capabilities");
  const tabPrefix = useId();
  const activePanel =
    panels.find((panel) => panel.id === activePanelId) ?? panels[0];

  return (
    <section className="inspector-shell" aria-label="Inspector">
      <div
        className="inspector-tabs"
        role="tablist"
        aria-label="Inspector panels"
      >
        {panels.map((panel) => {
          const isSelected = panel.id === activePanel.id;

          return (
            <button
              key={panel.id}
              type="button"
              role="tab"
              id={`${tabPrefix}-${panel.id}-tab`}
              aria-selected={isSelected}
              aria-controls={`${tabPrefix}-${panel.id}-panel`}
              className={`inspector-tab ${isSelected ? "is-active" : ""}`}
              onClick={() => setActivePanelId(panel.id)}
            >
              {panel.label}
            </button>
          );
        })}
      </div>

      <div
        role="tabpanel"
        id={`${tabPrefix}-${activePanel.id}-panel`}
        aria-labelledby={`${tabPrefix}-${activePanel.id}-tab`}
        className="inspector-panel"
      >
        {activePanel.content}
      </div>
    </section>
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
