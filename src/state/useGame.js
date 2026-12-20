import { useMemo, useReducer } from 'react';
import { Chess } from 'chess.js';

// The game is the list of moves played; the position is rebuilt from it.
// That keeps the reducer pure while chess.js objects stay mutable inside.
const initial = { moves: [], selected: null };

function replay(moves) {
  const g = new Chess();
  for (const m of moves) g.move(m);
  return g;
}

function reducer(state, action) {
  switch (action.type) {
    case 'move': {
      const g = replay(state.moves);
      const done = g.move({ from: action.from, to: action.to, promotion: action.promotion || 'q' });
      if (!done) return state;
      return { moves: [...state.moves, { from: done.from, to: done.to, promotion: done.promotion }], selected: null };
    }
    case 'undo':
      return state.moves.length ? { moves: state.moves.slice(0, -1), selected: null } : state;
    case 'select':
      return { ...state, selected: action.square };
    case 'reset':
      return initial;
    default:
      return state;
  }
}

export function useGame() {
  const [state, dispatch] = useReducer(reducer, initial);

  const derived = useMemo(() => {
    const g = replay(state.moves);
    const history = g.history({ verbose: true });
    const last = history[history.length - 1] || null;
    return {
      fen: g.fen(),
      turn: g.turn(),
      sans: history.map((h) => h.san),
      lastMove: last ? { from: last.from, to: last.to } : null,
      inCheck: g.in_check(),
      over: g.game_over(),
      checkmate: g.in_checkmate(),
      draw: g.in_draw() || g.in_stalemate() || g.in_threefold_repetition(),
      board: g.board(),
      legal: g.moves({ verbose: true }),
      loose: loosePieces(g),
    };
  }, [state.moves]);

  return {
    ...derived,
    selected: state.selected,
    play: (from, to, promotion) => dispatch({ type: 'move', from, to, promotion }),
    undo: () => dispatch({ type: 'undo' }),
    select: (square) => dispatch({ type: 'select', square }),
    reset: () => dispatch({ type: 'reset' }),
  };
}

// Pieces (kings aside) that the other side attacks and nobody defends.
// chess.js 0.10 has no attackers API, so ask it with a turned-around FEN.
function withTurn(fen, turn) {
  const p = fen.split(' ');
  p[1] = turn;
  p[3] = '-';
  return p.join(' ');
}

function capturesOn(fen, square) {
  const g = new Chess(fen);
  return g.moves({ verbose: true }).some((m) => m.to === square);
}

export function loosePieces(game) {
  const out = [];
  const fen = game.fen();
  const board = game.board();
  for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) {
    const p = board[r][f];
    if (!p || p.type === 'k') continue;
    const sq = 'abcdefgh'[f] + (8 - r);
    const enemy = p.color === 'w' ? 'b' : 'w';
    if (!capturesOn(withTurn(fen, enemy), sq)) continue;
    // Defended if its own side could recapture a piece standing there.
    const probe = new Chess(withTurn(fen, p.color));
    probe.remove(sq);
    probe.put({ type: p.type === 'p' && (r === 0 || r === 7) ? 'n' : p.type, color: enemy }, sq);
    if (!capturesOn(probe.fen(), sq)) out.push(sq);
  }
  return out;
}
