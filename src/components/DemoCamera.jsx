import { useEffect, useRef } from 'react';
import { Chess } from 'chess.js';
import { squareToQuad, apply, cellXY, sqIndex } from '../vision/geometry.js';

// A table seen from a propped-up phone: the board turned so white sits on the
// left, glyph pieces, a lamp, and a hand that plays a short game.
export const DEMO_W = 800;
export const DEMO_H = 600;
export const DEMO_ROT = 1;
export const DEMO_QUAD = [[236, 92], [588, 104], [676, 516], [132, 500]];
export const DEMO_CORNERS = DEMO_QUAD.map(([x, y]) => [x / DEMO_W, y / DEMO_H]);
export const DEMO_GAME = 'e4 e5 Nf3 Nc6 Bc4 Bc5 O-O Nf6 d4 exd4 e5 d5 exd6 Qxd6 Re1+ Be6 Ng5 O-O-O Nxe6 fxe6 Rxe6'.split(' ');

const GLYPH = { k: '\u265A', q: '\u265B', r: '\u265C', b: '\u265D', n: '\u265E', p: '\u265F' };
const OFF = [900, 700];
const H = squareToQuad(DEMO_QUAD);

function cellPoint(col, row) {
  return apply(H, col / 8, row / 8);
}
function centerOf(square) {
  const i = sqIndex(square);
  const [c, r] = cellXY(i & 7, i >> 3, DEMO_ROT);
  return apply(H, (c + 0.5) / 8, (r + 0.5) / 8);
}
function cellSize(square) {
  const i = sqIndex(square);
  const [c, r] = cellXY(i & 7, i >> 3, DEMO_ROT);
  const a = cellPoint(c, r), b = cellPoint(c + 1, r), d = cellPoint(c, r + 1);
  return Math.min(Math.hypot(b[0] - a[0], b[1] - a[1]), Math.hypot(d[0] - a[0], d[1] - a[1]));
}

function boardMap(game) {
  const m = {};
  game.board().forEach((row, r) => row.forEach((p, f) => {
    if (p) m['abcdefgh'[f] + (8 - r)] = p;
  }));
  return m;
}

// Steps the hand takes for one move.
function plan(move) {
  const steps = [];
  const carry = (from, to, piece) => {
    steps.push({ go: centerOf(from), t: 650 }, { wait: 220 }, { lift: from });
    steps.push({ go: to ? centerOf(to) : OFF, t: 650 });
    if (to) steps.push({ drop: to, piece }, { wait: 200 });
    else steps.push({ discard: true });
  };
  const rank = move.from[1];
  carry(move.from, move.to, move.promotion ? { type: move.promotion, color: move.color } : null);
  if (move.flags.includes('k')) carry('h' + rank, 'f' + rank);
  if (move.flags.includes('q')) carry('a' + rank, 'd' + rank);
  if (move.flags.includes('e')) carry(move.to[0] + move.from[1], null);
  steps.push({ go: OFF, t: 650 });
  return steps;
}

function drawPiece(ctx, p, x, y, size, lifted) {
  const g = GLYPH[p.type] + '\uFE0E';
  ctx.font = `${Math.round(size)}px "Segoe UI Symbol", "DejaVu Sans", "Noto Sans Symbols 2", serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  // Stand the piece on its square: the glyph's lowest ink sits a little
  // below the square's centre, the way a real piece's base does.
  const m = ctx.measureText(g);
  const base = lifted ? y - size * 0.3 : y + size * 0.3;
  const yy = base - (m.actualBoundingBoxDescent || 0);
  ctx.lineJoin = 'round';
  if (p.color === 'w') {
    ctx.lineWidth = Math.max(2, size * 0.06);
    ctx.strokeStyle = '#2a2622';
    ctx.strokeText(g, x, yy);
    ctx.fillStyle = '#f1ece2';
  } else {
    ctx.lineWidth = Math.max(1, size * 0.03);
    ctx.strokeStyle = '#8c8478';
    ctx.strokeText(g, x, yy);
    ctx.fillStyle = '#141312';
  }
  ctx.fillText(g, x, yy);
}

function drawScene(ctx, board, hand, t) {
  // Table and lamp light
  const wood = ctx.createLinearGradient(0, 0, 0, DEMO_H);
  wood.addColorStop(0, '#2a211b');
  wood.addColorStop(1, '#3b2a1d');
  ctx.fillStyle = wood;
  ctx.fillRect(0, 0, DEMO_W, DEMO_H);
  ctx.strokeStyle = 'rgba(0,0,0,.18)';
  ctx.lineWidth = 2;
  for (let y = 18; y < DEMO_H; y += 37) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(260, y + 8, 520, y - 6, DEMO_W, y + 4);
    ctx.stroke();
  }

  // Board frame
  const frame = [[-0.045, -0.045], [1.045, -0.045], [1.045, 1.045], [-0.045, 1.045]].map(([u, v]) => apply(H, u, v));
  ctx.fillStyle = '#4a3322';
  ctx.beginPath();
  frame.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  ctx.fill();

  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
    const pts = [cellPoint(c, r), cellPoint(c + 1, r), cellPoint(c + 1, r + 1), cellPoint(c, r + 1)];
    ctx.fillStyle = (r + c) % 2 === 0 ? '#d8c7a3' : '#7a5a3f';
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
    ctx.fill();
  }

  // Pieces, far rows first so near pieces overlap them
  const order = Object.keys(board).sort((a, b) => centerOf(a)[1] - centerOf(b)[1]);
  for (const sq of order) {
    const [x, y] = centerOf(sq);
    drawPiece(ctx, board[sq], x, y, cellSize(sq) * 0.86, false);
  }

  // Hand with the piece it carries
  if (hand) {
    const [hx, hy] = hand.at;
    if (hand.piece) drawPiece(ctx, hand.piece, hx - 6, hy - 4, 44, true);
    ctx.fillStyle = 'rgba(0,0,0,.25)';
    ctx.beginPath();
    ctx.ellipse(hx + 24, hy + 30, 44, 30, 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#b98868';
    ctx.lineCap = 'round';
    ctx.lineWidth = 64;
    ctx.beginPath();
    ctx.moveTo(hx + 30, hy + 30);
    ctx.lineTo(DEMO_W + 120, DEMO_H + 160);
    ctx.stroke();
    ctx.fillStyle = '#c99a7a';
    ctx.beginPath();
    ctx.ellipse(hx + 10, hy + 8, 38, 30, 0.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#c99a7a';
    ctx.lineWidth = 13;
    [[-30, -16], [-22, -30], [-8, -36], [8, -34]].forEach(([dx, dy]) => {
      ctx.beginPath();
      ctx.moveTo(hx + 4, hy + 4);
      ctx.lineTo(hx + dx, hy + dy);
      ctx.stroke();
    });
  }

  // Lamp falloff and a slow flicker, like a real room
  const lamp = ctx.createRadialGradient(DEMO_W * 0.42, DEMO_H * 0.3, 60, DEMO_W * 0.5, DEMO_H * 0.5, DEMO_W * 0.75);
  lamp.addColorStop(0, 'rgba(255,220,170,0.06)');
  lamp.addColorStop(1, 'rgba(0,0,0,0.45)');
  ctx.fillStyle = lamp;
  ctx.fillRect(0, 0, DEMO_W, DEMO_H);
  ctx.fillStyle = `rgba(0,0,0,${0.04 + 0.03 * Math.sin(t / 900)})`;
  ctx.fillRect(0, 0, DEMO_W, DEMO_H);
}

/**
 * The demo's own world: it keeps its own game and never looks at the app.
 * running: start playing; speed: animation speed multiplier.
 */
export default function DemoCamera({ canvasRef, running, speed = 1 }) {
  const ownRef = useRef(null);
  const ref = canvasRef || ownRef;
  const runRef = useRef(running);
  runRef.current = running;

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas.getContext('2d');
    const game = new Chess();
    let board = boardMap(game);
    let ply = 0;
    let steps = [];
    let step = null;
    let stepStart = 0;
    let hand = null;
    let from = OFF;
    let restUntil = 0;
    let raf = 0;
    window.__duskDemo = { moves: DEMO_GAME, played: [], done: false };

    const next = (now) => {
      if (!steps.length) {
        if (step) {
          // A move just finished: commit it to the demo's game.
          const m = game.move(DEMO_GAME[ply]);
          board = boardMap(game);
          window.__duskDemo.played.push(m.san);
          ply++;
          hand = null;
          step = null;
          restUntil = now + Math.max(1400, 2200 / speed);
          if (ply >= DEMO_GAME.length) window.__duskDemo.done = true;
          return;
        }
        if (!runRef.current || ply >= DEMO_GAME.length || now < restUntil) return;
        const move = new Chess(game.fen()).move(DEMO_GAME[ply]);
        steps = plan(move);
        from = OFF;
        hand = { at: OFF, piece: null };
      }
      step = steps.shift();
      stepStart = now;
      if (step.lift) {
        hand.piece = board[step.lift];
        delete board[step.lift];
      } else if (step.drop) {
        board[step.drop] = step.piece || hand.piece;
        hand.piece = null;
      } else if (step.discard) {
        hand.piece = null;
      }
    };

    const loop = (now) => {
      raf = requestAnimationFrame(loop);
      if (!step || step.lift || step.drop || step.discard) next(now);
      else {
        const dur = (step.t || step.wait) / speed;
        const k = Math.min(1, (now - stepStart) / dur);
        if (step.go) {
          const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
          hand.at = [from[0] + (step.go[0] - from[0]) * e, from[1] + (step.go[1] - from[1]) * e];
        }
        if (k >= 1) {
          if (step.go) from = step.go;
          next(now);
        }
      }
      drawScene(ctx, board, hand, now);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [ref, speed]);

  return <canvas ref={ref} width={DEMO_W} height={DEMO_H} className="cam-media" aria-label="Demo camera" />;
}
