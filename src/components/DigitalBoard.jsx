import { memo } from 'react';

const GLYPH = { k: '\u265A', q: '\u265B', r: '\u265C', b: '\u265D', n: '\u265E', p: '\u265F' };
const FILES = 'abcdefgh';
const S = 100; // one square in viewBox units

function xy(square) {
  return [FILES.indexOf(square[0]) * S, (8 - Number(square[1])) * S];
}

function Arrow({ from, to }) {
  const [x1, y1] = xy(from).map((v) => v + S / 2);
  const [x2, y2] = xy(to).map((v) => v + S / 2);
  const a = Math.atan2(y2 - y1, x2 - x1);
  const L = 38;
  const tip = (r) => [x2 - Math.cos(a + r) * L, y2 - Math.sin(a + r) * L];
  const [p1, p2] = [tip(0.45), tip(-0.45)];
  return (
    <g className="board-arrow" aria-hidden="true">
      <line x1={x1} y1={y1} x2={x2 - Math.cos(a) * L * 0.6} y2={y2 - Math.sin(a) * L * 0.6} strokeWidth="18" strokeLinecap="round" />
      <polygon points={`${x2},${y2} ${p1.join(',')} ${p2.join(',')}`} />
    </g>
  );
}

/**
 * The tracked position, white at the bottom.
 * Purple is the app speaking: last move, legal moves, arrow, loose pieces.
 */
function DigitalBoard({ board, lastMove, selected, targets, check, loose, arrow, onSquare }) {
  const targetMap = new Map(targets.map((t) => [t.to, t]));
  const cells = [];
  for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) {
    const sq = FILES[f] + (8 - r);
    const x = f * S, y = r * S;
    const light = (r + f) % 2 === 0;
    const p = board[r][f];
    const t = targetMap.get(sq);
    cells.push(
      <g key={sq} data-square={sq} onClick={() => onSquare(sq)} className="cell">
        <rect x={x} y={y} width={S} height={S} className={light ? 'sq-light' : 'sq-dark'} />
        {lastMove && (lastMove.from === sq || lastMove.to === sq) && <rect x={x} y={y} width={S} height={S} className="sq-last" />}
        {check === sq && <rect x={x + 4} y={y + 4} width={S - 8} height={S - 8} className="sq-check" />}
        {selected === sq && <rect x={x + 3} y={y + 3} width={S - 6} height={S - 6} className="sq-selected" />}
        {p && loose.includes(sq) && <circle cx={x + S / 2} cy={y + S / 2} r={46} fill="url(#loose)" />}
        {f === 0 && <text x={x + 6} y={y + 18} className={`coord ${light ? 'on-light' : 'on-dark'}`}>{8 - r}</text>}
        {r === 7 && <text x={x + S - 6} y={y + S - 7} textAnchor="end" className={`coord ${light ? 'on-light' : 'on-dark'}`}>{FILES[f]}</text>}
        {p && (
          <text x={x + S / 2} y={y + S / 2 + 4} className={`piece piece-${p.color}`} textAnchor="middle" dominantBaseline="central">
            {GLYPH[p.type] + '\uFE0E'}
          </text>
        )}
        {t && !t.capture && <circle cx={x + S / 2} cy={y + S / 2} r={13} className="dot" />}
        {t && t.capture && <circle cx={x + S / 2} cy={y + S / 2} r={42} className="ring" />}
      </g>,
    );
  }
  return (
    <svg className="board" viewBox="0 0 800 800" role="img" aria-label="Digital board">
      <defs>
        <radialGradient id="loose">
          <stop offset="0" stopColor="#8A2BE2" stopOpacity="0.7" />
          <stop offset="1" stopColor="#8A2BE2" stopOpacity="0" />
        </radialGradient>
      </defs>
      {cells}
      {arrow && <Arrow from={arrow.slice(0, 2)} to={arrow.slice(2, 4)} />}
    </svg>
  );
}

export default memo(DigitalBoard);
