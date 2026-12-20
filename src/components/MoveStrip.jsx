import { useEffect, useRef } from 'react';

export default function MoveStrip({ sans, lines, arrow, onPick }) {
  const playedRef = useRef(null);
  useEffect(() => {
    const el = playedRef.current;
    if (el) el.scrollLeft = el.scrollWidth;
  }, [sans.length]);

  return (
    <div className="strip">
      <div className="strip-row">
        <span className="strip-label">Played</span>
        <div className="chips chips-played" ref={playedRef} data-testid="played">
          {sans.length === 0 && <span className="chips-empty">No moves yet</span>}
          {sans.map((san, i) => (
            <span key={i} className={`chip ${i === sans.length - 1 ? 'chip-last' : ''}`} data-san={san}>
              {i % 2 === 0 && <small>{i / 2 + 1}.</small>}
              {san}
            </span>
          ))}
        </div>
      </div>
      <i className="strip-divider" aria-hidden="true" />
      <div className="strip-row">
        <span className="strip-label">Next moves</span>
        <div className="chips" data-testid="next">
          {lines.length === 0 && <span className="chips-empty">Waiting for Stockfish</span>}
          {lines.map((l, i) => (
            <button
              key={l.uci}
              type="button"
              className={`chip chip-next ${i === 0 ? 'chip-best' : ''} ${arrow === l.uci ? 'is-on' : ''}`}
              onClick={() => onPick(arrow === l.uci ? null : l.uci)}
              aria-pressed={arrow === l.uci}
            >
              {l.san}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
