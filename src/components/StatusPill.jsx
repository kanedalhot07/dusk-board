export default function StatusPill({ text, tone, thinking, depth }) {
  return (
    <div className={`pill ${tone === 'warn' ? 'pill-warn' : ''}`} role="status" aria-live="polite" data-testid="status">
      <i className={`pill-dot ${thinking ? 'is-thinking' : ''}`} aria-hidden="true" />
      <span className="pill-text">{text}</span>
      {(thinking || depth > 0) && <span className="pill-meta">{thinking ? 'Thinking' : `Depth ${depth}`}</span>}
    </div>
  );
}
