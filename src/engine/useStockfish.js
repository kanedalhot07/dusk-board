import { useCallback, useEffect, useRef, useState } from 'react';
import { Chess } from 'chess.js';

const DEPTH = 14;
const MOVETIME = 1500;
const MULTIPV = 3;

export function winPercent(cp) {
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1);
}

// White's chance from a score given from White's point of view.
export function whiteWin({ cp, mate }) {
  if (mate != null) return mate > 0 ? 100 : 0;
  if (cp == null) return 50;
  return winPercent(cp);
}

function pvToSan(fen, pv, max = 1) {
  const g = new Chess(fen);
  const out = [];
  for (const uci of pv.slice(0, max)) {
    const m = g.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
    if (!m) break;
    out.push(m.san);
  }
  return out;
}

const empty = { fen: null, bestMove: null, lines: [], cp: null, mate: null, depth: 0, thinking: false };

/**
 * One Stockfish worker for the whole app.
 * analyse(fen) stops any running search and starts a new one.
 * Scores come back from White's point of view.
 */
export function useStockfish() {
  const [state, setState] = useState({ ...empty, ready: false, error: null });
  const workerRef = useRef(null);
  const job = useRef({ fen: null, searching: false, pending: null, lines: [], depth: 0, lastPush: 0 });
  const results = useRef({});

  const start = useCallback((fen) => {
    const w = workerRef.current;
    const j = job.current;
    j.fen = fen;
    j.searching = true;
    j.lines = [];
    j.depth = 0;
    w.postMessage('position fen ' + fen);
    w.postMessage(`go depth ${DEPTH} movetime ${MOVETIME}`);
    setState((s) => ({ ...s, ...empty, fen, thinking: true }));
  }, []);

  useEffect(() => {
    let w;
    try {
      w = new Worker(import.meta.env.BASE_URL + 'stockfish/stockfish.js');
    } catch (e) {
      setState((s) => ({ ...s, error: 'Stockfish could not start in this browser' }));
      return undefined;
    }
    workerRef.current = w;
    const j = job.current;

    const publish = (final) => {
      const lines = j.lines.filter(Boolean);
      const sideSign = j.fen && j.fen.split(' ')[1] === 'b' ? -1 : 1;
      const top = lines[0];
      const view = {
        fen: j.fen,
        lines: lines.map((l) => ({
          uci: l.pv[0],
          san: pvToSan(j.fen, l.pv)[0],
          cp: l.cp != null ? l.cp * sideSign : null,
          mate: l.mate != null ? l.mate * sideSign : null,
        })).filter((l) => l.san),
        cp: top && top.cp != null ? top.cp * sideSign : null,
        mate: top && top.mate != null ? top.mate * sideSign : null,
        depth: j.depth,
      };
      setState((s) => ({ ...s, ...view, thinking: !final, bestMove: final ? s.bestMove : null }));
      return view;
    };

    w.onmessage = (e) => {
      const line = String(e.data);
      if (line === 'uciok') {
        w.postMessage(`setoption name MultiPV value ${MULTIPV}`);
        w.postMessage('isready');
        return;
      }
      if (line === 'readyok') {
        setState((s) => ({ ...s, ready: true }));
        if (j.pending) {
          const f = j.pending;
          j.pending = null;
          start(f);
        }
        return;
      }
      if (line.startsWith('info ') && line.includes(' pv ') && j.searching) {
        const depth = Number(/ depth (\d+)/.exec(line)?.[1] || 0);
        const k = Number(/ multipv (\d+)/.exec(line)?.[1] || 1);
        const cp = / score cp (-?\d+)/.exec(line);
        const mate = / score mate (-?\d+)/.exec(line);
        const pv = line.split(' pv ')[1].trim().split(/\s+/);
        if (depth > j.depth) j.depth = depth;
        j.lines[k - 1] = { pv, cp: cp ? Number(cp[1]) : null, mate: mate ? Number(mate[1]) : null };
        // Push to React when a depth completes, not on every info line.
        if (k === MULTIPV || performance.now() - j.lastPush > 250) {
          j.lastPush = performance.now();
          publish(false);
        }
        return;
      }
      if (line.startsWith('bestmove')) {
        const best = line.split(' ')[1];
        const view = publish(true);
        const bestMove = best && best !== '(none)' ? best : null;
        results.current[j.fen] = { bestMove, cp: view.cp, mate: view.mate, depth: view.depth };
        window.__duskEngine = results.current;
        setState((s) => ({ ...s, bestMove, thinking: false }));
        j.searching = false;
        if (j.pending) {
          const f = j.pending;
          j.pending = null;
          start(f);
        }
      }
    };
    w.onerror = () => setState((s) => ({ ...s, error: 'Stockfish failed to load', thinking: false }));
    w.postMessage('uci');

    return () => {
      w.postMessage('quit');
      w.terminate();
      workerRef.current = null;
    };
  }, [start]);

  const analyse = useCallback((fen) => {
    const j = job.current;
    if (!workerRef.current) return;
    if (!state.ready || j.searching) {
      // Wait for readyok or for the stopped search's bestmove.
      j.pending = fen;
      if (j.searching) workerRef.current.postMessage('stop');
      return;
    }
    start(fen);
  }, [state.ready, start]);

  const stop = useCallback(() => {
    job.current.pending = null;
    if (job.current.searching && workerRef.current) workerRef.current.postMessage('stop');
  }, []);

  return { ...state, analyse, stop };
}
