const historyItems = [
  "context.capture",
  "policy.check",
  "command.preview",
];

export function HistoryPanel() {
  return (
    <section className="panel">
      <h2>Echoes</h2>
      <ul className="status-list">
        {historyItems.map((item) => (
          <li key={item}>
            <span>{item}</span>
            <span className="muted">ready</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
