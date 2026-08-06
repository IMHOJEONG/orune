const scopes = [
  "clipboard.read",
  "clipboard.write",
  "screen.capture.user-selected",
];

export function PermissionPanel() {
  return (
    <section className="panel">
      <h2>Scopes</h2>
      <ul className="status-list">
        {scopes.map((scope) => (
          <li key={scope}>
            <span>{scope}</span>
            <span className="muted">off</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
