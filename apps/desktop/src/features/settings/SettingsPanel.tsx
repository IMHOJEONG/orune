export function SettingsPanel() {
  return (
    <section className="panel">
      <h2>Threads</h2>
      <p className="muted">Providers and integrations will attach here.</p>
      <div className="provider-status" aria-label="AI provider status">
        <span>AI provider</span>
        <strong>Local draft</strong>
        <small>Free fallback, no API key</small>
      </div>
    </section>
  );
}
