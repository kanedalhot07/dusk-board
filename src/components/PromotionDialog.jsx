import { useEffect, useRef } from 'react';

const PIECES = [
  ['q', 'Queen', '\u265B'],
  ['r', 'Rook', '\u265C'],
  ['b', 'Bishop', '\u265D'],
  ['n', 'Knight', '\u265E'],
];

export default function PromotionDialog({ color, onPick, onCancel }) {
  const first = useRef(null);
  useEffect(() => {
    first.current && first.current.focus();
    const esc = (e) => e.key === 'Escape' && onCancel();
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [onCancel]);
  return (
    <div className="scrim" onClick={onCancel}>
      <div className="dialog" role="dialog" aria-modal="true" aria-labelledby="promo-title" onClick={(e) => e.stopPropagation()}>
        <h2 id="promo-title">Promote to</h2>
        <div className="promo-grid">
          {PIECES.map(([t, name, g], i) => (
            <button key={t} ref={i === 0 ? first : null} type="button" className="promo" onClick={() => onPick(t)} aria-label={name}>
              <span className={`promo-glyph piece-${color}`}>{g + '\uFE0E'}</span>
              <span>{name}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
