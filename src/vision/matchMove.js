import { sqIndex } from './geometry.js';

export const DEFAULTS = {
  changeThreshold: 0.12, // no square above this: nothing moved
  minScore: 0.1,         // the best move must clear this
  margin: 0.05,          // and beat the runner-up by this much
  penalty: 0.7,          // weight of the largest change outside the move
};

/** Squares whose appearance a move changes, as indexes (a1 = 0). */
export function moveSquares(m) {
  const flags = m.flags || '';
  const rank = m.from[1];
  if (flags.includes('k')) return ['e', 'f', 'g', 'h'].map((f) => sqIndex(f + rank));
  if (flags.includes('q')) return ['a', 'c', 'd', 'e'].map((f) => sqIndex(f + rank));
  if (flags.includes('e')) return [sqIndex(m.from), sqIndex(m.to), sqIndex(m.to[0] + m.from[1])];
  return [sqIndex(m.from), sqIndex(m.to)];
}

/**
 * Pick the legal move that best explains what changed on the board.
 * Pure: no DOM, no chess.js instance, only diffs and verbose moves.
 *
 * score(move) = mean(diff on its squares) - penalty * max(diff elsewhere)
 *
 * Promotions to Q, R, B and N touch the same squares, so they form one group;
 * the caller asks which piece.
 *
 * @param {ArrayLike<number>} diffs 64 per-square differences, a1 = 0
 * @param {Array<{from:string,to:string,flags:string,san:string,promotion?:string}>} legal
 * @returns {{ok:boolean, reason?:string, move?:object, moves?:object[],
 *   needsPromotion?:boolean, score?:number, runnerUp?:number}}
 */
export function matchMove(diffs, legal, opts = {}) {
  const o = { ...DEFAULTS, ...opts };

  let maxDiff = 0;
  for (let i = 0; i < 64; i++) if (diffs[i] > maxDiff) maxDiff = diffs[i];
  if (maxDiff < o.changeThreshold) return { ok: false, reason: 'no-change' };

  // Group moves that touch the same squares (promotion choices).
  const groups = new Map();
  for (const m of legal) {
    const key = m.from + m.to + (m.flags.includes('k') ? 'k' : m.flags.includes('q') ? 'q' : '');
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(m);
  }

  const scored = [];
  const on = new Uint8Array(64);
  for (const moves of groups.values()) {
    const sqs = moveSquares(moves[0]);
    on.fill(0);
    let sum = 0;
    for (const s of sqs) {
      on[s] = 1;
      sum += diffs[s];
    }
    let outside = 0;
    for (let i = 0; i < 64; i++) if (!on[i] && diffs[i] > outside) outside = diffs[i];
    scored.push({ moves, score: sum / sqs.length - o.penalty * outside });
  }
  if (!scored.length) return { ok: false, reason: 'no-legal-moves' };

  scored.sort((a, b) => b.score - a.score);
  const best = scored[0];
  const runnerUp = scored[1] ? scored[1].score : -Infinity;

  if (best.score < o.minScore) return { ok: false, reason: 'weak', score: best.score, runnerUp };
  if (best.score - runnerUp < o.margin) return { ok: false, reason: 'ambiguous', score: best.score, runnerUp };

  const needsPromotion = best.moves.length > 1 || !!best.moves[0].promotion;
  return {
    ok: true,
    move: best.moves[0],
    moves: best.moves,
    needsPromotion,
    score: best.score,
    runnerUp,
  };
}
