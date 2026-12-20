import { describe as suite, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import { matchMove, moveSquares } from '../src/vision/matchMove.js';
import { squareDiffs, describe as describeBoard, PER_SQUARE } from '../src/vision/describe.js';
import { squareToQuad, quadToSquare, apply, cellXY, sqIndex, sqName } from '../src/vision/geometry.js';

// Small seeded PRNG so failures reproduce.
function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function gauss(r) {
  return Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
}

// A fixed look per piece kind and per empty square colour, like a camera would see.
const LOOKS = (() => {
  const r = rng(7);
  const looks = {};
  const make = (bright, tint) => {
    const d = new Float32Array(PER_SQUARE);
    for (let t = 0; t < 36; t++) {
      const x = (t % 6) - 2.5, y = ((t / 6) | 0) - 2.5;
      const blob = Math.exp(-(x * x + y * y) / 5);
      d[t] = bright[0] + (bright[1] - bright[0]) * blob + (r() - 0.5) * 0.08;
    }
    d[36] = tint[0]; d[37] = tint[1]; d[38] = tint[2];
    let m = 0, q = 0;
    for (let t = 0; t < 36; t++) { m += d[t] / 36; q += (d[t] * d[t]) / 36; }
    d[39] = Math.sqrt(Math.max(0, q - m * m));
    return d;
  };
  for (const sc of ['L', 'D']) {
    const base = sc === 'L' ? 1.35 : 0.65;
    looks['.' + sc] = make([base, base], [base * 1.05, base, base * 0.9]);
    for (const p of 'pnbrqk') {
      const size = 0.3 + 'pnbrqk'.indexOf(p) * 0.08;
      looks['w' + p + sc] = make([base, 1.75 - size * 0.2], [1.7, 1.65, 1.55]);
      looks['b' + p + sc] = make([base, 0.25 + size * 0.15], [0.3, 0.28, 0.3]);
    }
  }
  return looks;
})();

function snapshot(game, r, noise) {
  const out = new Float32Array(64 * PER_SQUARE);
  for (let i = 0; i < 64; i++) {
    const name = sqName(i);
    const sc = ((i & 7) + (i >> 3)) % 2 === 1 ? 'L' : 'D';
    const p = game.get(name);
    const look = LOOKS[(p ? p.color + p.type : '.') + sc];
    // The spread is an average over 144 samples, so it is far steadier.
    for (let t = 0; t < PER_SQUARE; t++) out[i * PER_SQUARE + t] = look[t] + gauss(r) * noise * (t === 39 ? 0.2 : 1);
  }
  return out;
}

// A tall piece landing on a square also partly covers the square behind it.
function addSpill(diffs, move, r) {
  const to = sqIndex(move.to);
  const behind = to + 8 < 64 ? to + 8 : to - 8;
  if (r() < 0.4) diffs[behind] += 0.04 + r() * 0.06;
}

// Half the games start where castling and pawn races come up quickly.
const STARTS = [
  'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
  'r3k2r/pppq1ppp/2n1bn2/3pp3/3PP3/2N1BN2/PPPQ1PPP/R3K2R w KQkq - 0 8',
  'r3k2r/8/8/8/8/8/8/R3K2R b KQkq - 0 30',
  'r3k2r/1P4p1/8/2pP4/5Pp1/8/1p4P1/R3K2R w KQkq c6 0 20',
  'rnbqkbnr/ppp1p1pp/8/3pPp2/8/8/PPPP1PPP/RNBQKBNR w KQkq f6 0 3',
];

function kind(m) {
  if (m.flags.includes('k')) return 'castle-king';
  if (m.flags.includes('q')) return 'castle-queen';
  if (m.flags.includes('e')) return 'en-passant';
  if (m.flags.includes('p')) return 'promotion';
  if (m.flags.includes('c')) return 'capture';
  return 'quiet';
}

suite('geometry', () => {
  it('maps the unit square onto the quad and back', () => {
    const quad = [[120, 80], [530, 110], [610, 450], [60, 400]];
    const H = squareToQuad(quad);
    const Hi = quadToSquare(quad);
    const corners = [[0, 0], [1, 0], [1, 1], [0, 1]];
    corners.forEach(([u, v], k) => {
      const [x, y] = apply(H, u, v);
      expect(x).toBeCloseTo(quad[k][0], 6);
      expect(y).toBeCloseTo(quad[k][1], 6);
      const [u2, v2] = apply(Hi, x, y);
      expect(u2).toBeCloseTo(u, 6);
      expect(v2).toBeCloseTo(v, 6);
    });
  });

  it('rotates cells a full turn back to the start', () => {
    for (let f = 0; f < 8; f++) for (let r = 0; r < 8; r++) {
      const seen = new Set([0, 1, 2, 3].map((rot) => cellXY(f, r, rot).join()));
      expect(cellXY(f, r, 4)).toEqual(cellXY(f, r, 0));
      if (!(f === r || f === 7 - r)) expect(seen.size).toBe(4);
    }
    expect(cellXY(0, 0, 0)).toEqual([0, 7]); // a1 bottom-left
    expect(cellXY(7, 7, 0)).toEqual([7, 0]); // h8 top-right
  });
});

suite('describe', () => {
  it('reads a drawn board and is not fooled by global brightness', () => {
    const W = 160, H = 160;
    const draw = (gain, pieceOn) => {
      const data = new Uint8ClampedArray(W * H * 4);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const c = (x / 20) | 0, r = (y / 20) | 0;
        let v = (c + r) % 2 ? 90 : 200;
        if (pieceOn && c === 4 && r === 4 && Math.hypot(x - 90, y - 90) < 7) v = 20;
        const o = (y * W + x) * 4;
        data[o] = data[o + 1] = data[o + 2] = v * gain;
        data[o + 3] = 255;
      }
      return { data, width: W, height: H };
    };
    const Hm = squareToQuad([[0, 0], [W, 0], [W, H], [0, H]]);
    const a = describeBoard(draw(1, false), Hm, 0);
    const b = describeBoard(draw(0.7, false), Hm, 0);
    const c = describeBoard(draw(1, true), Hm, 0);
    const dim = squareDiffs(a, b);
    expect(Math.max(...dim)).toBeLessThan(0.05);
    const moved = squareDiffs(a, c);
    const e4 = sqIndex('e4'); // col 4, row 4 from the top with rot 0 is rank 4
    expect(moved[e4]).toBeGreaterThan(0.1);
    moved[e4] = 0;
    expect(Math.max(...moved)).toBeLessThan(0.05);
  });
});

suite('matchMove', () => {
  it('lists the squares of every move kind', () => {
    expect(moveSquares({ from: 'e1', to: 'g1', flags: 'k' }).map(sqName).sort()).toEqual(['e1', 'f1', 'g1', 'h1']);
    expect(moveSquares({ from: 'e8', to: 'c8', flags: 'q' }).map(sqName).sort()).toEqual(['a8', 'c8', 'd8', 'e8']);
    expect(moveSquares({ from: 'e5', to: 'd6', flags: 'e' }).map(sqName).sort()).toEqual(['d5', 'd6', 'e5']);
  });

  it('reports no change on a still board', () => {
    const g = new Chess();
    const r = rng(1);
    const d = squareDiffs(snapshot(g, r, 0.02), snapshot(g, r, 0.02));
    expect(matchMove(d, g.moves({ verbose: true })).reason).toBe('no-change');
  });

  it('matches thousands of random legal moves of every kind', () => {
    const r = rng(2026);
    const counts = {};
    const misses = [];
    let total = 0;
    for (let gameNo = 0; gameNo < 220 && total < 8000; gameNo++) {
      const g = new Chess(STARTS[gameNo % STARTS.length]);
      let before = snapshot(g, r, 0.025);
      for (let ply = 0; ply < 40 && !g.game_over(); ply++) {
        const legal = g.moves({ verbose: true });
        const special = legal.filter((m) => /[kqep]/.test(m.flags));
        const pick = special.length && r() < 0.6 ? special[(r() * special.length) | 0] : legal[(r() * legal.length) | 0];
        g.move(pick);
        const after = snapshot(g, r, 0.025);
        const diffs = squareDiffs(before, after);
        addSpill(diffs, pick, r);
        const res = matchMove(diffs, legal);
        const k = kind(pick);
        counts[k] = (counts[k] || 0) + 1;
        total++;
        const hit = res.ok && res.moves.some((m) => m.san === pick.san);
        if (!hit) misses.push(`${pick.san} (${k}) -> ${res.ok ? res.move.san : res.reason}`);
        if (hit && k === 'promotion') expect(res.needsPromotion).toBe(true);
        before = after;
      }
    }
    expect(misses).toEqual([]);
    expect(total).toBeGreaterThan(3000);
    for (const k of ['quiet', 'capture', 'castle-king', 'castle-queen', 'en-passant', 'promotion']) {
      expect(counts[k] || 0, k).toBeGreaterThan(10);
    }
  });

  it('refuses to guess when two moves explain the change equally', () => {
    const g = new Chess();
    const legal = g.moves({ verbose: true });
    const d = new Float32Array(64);
    d[sqIndex('e2')] = 0.5; // the pawn left but its target looks unchanged
    const res = matchMove(d, legal);
    expect(res.ok).toBe(false);
    expect(['ambiguous', 'weak']).toContain(res.reason);
  });

  it('groups promotion choices into one answer', () => {
    const g = new Chess('8/4P3/8/8/8/8/k7/4K3 w - - 0 1');
    const legal = g.moves({ verbose: true });
    const r = rng(9);
    const before = snapshot(g, r, 0.02);
    g.move({ from: 'e7', to: 'e8', promotion: 'q' });
    const res = matchMove(squareDiffs(before, snapshot(g, r, 0.02)), legal);
    expect(res.ok).toBe(true);
    expect(res.needsPromotion).toBe(true);
    expect(res.moves.map((m) => m.promotion).sort()).toEqual(['b', 'n', 'q', 'r']);
  });
});
