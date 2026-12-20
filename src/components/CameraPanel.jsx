import { useCallback, useEffect, useRef } from 'react';
import { squareToQuad, apply, squareCenter } from '../vision/geometry.js';

const HIT = 36; // CSS px around a handle that grabs it

/**
 * The live picture with the board outline on top. In align mode the four
 * corners are draggable. Corners live in a ref shared with the vision loop,
 * so dragging never re-renders React.
 */
export default function CameraPanel({ media, sourceSize, cornersRef, rot, aligning, children }) {
  const wrapRef = useRef(null);
  const canvasRef = useRef(null);
  const drag = useRef(-1);
  const dirty = useRef(true);
  const view = useRef({ ox: 0, oy: 0, w: 1, h: 1 });

  // Where the source frame sits inside the panel (object-fit: contain).
  const layout = useCallback(() => {
    const wrap = wrapRef.current;
    const c = canvasRef.current;
    if (!wrap || !c) return;
    const cw = wrap.clientWidth, ch = wrap.clientHeight;
    const dpr = window.devicePixelRatio || 1;
    if (c.width !== Math.round(cw * dpr) || c.height !== Math.round(ch * dpr)) {
      c.width = Math.round(cw * dpr);
      c.height = Math.round(ch * dpr);
    }
    const src = sourceSize();
    const sw = src ? src.width : 16, sh = src ? src.height : 9;
    const s = Math.min(cw / sw, ch / sh);
    view.current = { ox: (cw - sw * s) / 2, oy: (ch - sh * s) / 2, w: sw * s, h: sh * s, dpr };
  }, [sourceSize]);

  const toScreen = ([x, y]) => {
    const v = view.current;
    return [v.ox + x * v.w, v.oy + y * v.h];
  };

  const draw = useCallback(() => {
    layout();
    const c = canvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    const v = view.current;
    ctx.setTransform(v.dpr, 0, 0, v.dpr, 0, 0);
    ctx.clearRect(0, 0, c.width, c.height);
    const pts = cornersRef.current.map(toScreen);
    const H = squareToQuad(pts);

    if (aligning) {
      ctx.strokeStyle = 'rgba(244,246,252,.32)';
      ctx.lineWidth = 1;
      for (let k = 1; k < 8; k++) {
        const a = apply(H, k / 8, 0), b = apply(H, k / 8, 1);
        const d = apply(H, 0, k / 8), e = apply(H, 1, k / 8);
        ctx.beginPath();
        ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]);
        ctx.moveTo(d[0], d[1]); ctx.lineTo(e[0], e[1]);
        ctx.stroke();
      }
    }

    ctx.strokeStyle = '#F4F6FC';
    ctx.lineWidth = 2;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
    ctx.stroke();

    // a1 and h8 tags show which way the board is turned
    ctx.font = '600 11px Montserrat, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const name of ['a1', 'h8']) {
      const [x, y] = squareCenter(H, name, rot);
      ctx.fillStyle = 'rgba(22,22,22,.82)';
      ctx.beginPath();
      ctx.arc(x, y, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#F4F6FC';
      ctx.fillText(name, x, y + 0.5);
    }

    if (aligning) {
      pts.forEach(([x, y], i) => {
        ctx.fillStyle = drag.current === i ? 'rgba(138,43,226,.55)' : 'rgba(22,22,22,.55)';
        ctx.beginPath();
        ctx.arc(x, y, 14, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#F4F6FC';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = '#F4F6FC';
        ctx.beginPath();
        ctx.arc(x, y, 3, 0, Math.PI * 2);
        ctx.fill();
      });
    }
  }, [aligning, cornersRef, layout, rot]);

  useEffect(() => {
    dirty.current = true;
    let raf = 0;
    let lastSize = '';
    const loop = () => {
      raf = requestAnimationFrame(loop);
      const src = sourceSize();
      const key = src ? `${src.width}x${src.height}` : '';
      if (key !== lastSize) {
        lastSize = key;
        dirty.current = true;
      }
      if (dirty.current) {
        dirty.current = false;
        draw();
      }
    };
    raf = requestAnimationFrame(loop);
    const ro = new ResizeObserver(() => { dirty.current = true; });
    ro.observe(wrapRef.current);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [draw, sourceSize]);

  const point = (e) => {
    const r = canvasRef.current.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };

  const onDown = (e) => {
    if (!aligning) return;
    const [px, py] = point(e);
    let best = -1, bestD = HIT;
    cornersRef.current.forEach((c, i) => {
      const [x, y] = toScreen(c);
      const d = Math.hypot(x - px, y - py);
      if (d < bestD) { bestD = d; best = i; }
    });
    if (best < 0) return;
    drag.current = best;
    e.currentTarget.setPointerCapture(e.pointerId);
    dirty.current = true;
  };
  const onMove = (e) => {
    if (drag.current < 0) return;
    const [px, py] = point(e);
    const v = view.current;
    const x = Math.min(1, Math.max(0, (px - v.ox) / v.w));
    const y = Math.min(1, Math.max(0, (py - v.oy) / v.h));
    cornersRef.current = cornersRef.current.map((c, i) => (i === drag.current ? [x, y] : c));
    dirty.current = true;
  };
  const onUp = () => {
    drag.current = -1;
    dirty.current = true;
  };

  return (
    <div className={`cam ${aligning ? 'is-aligning' : ''}`} ref={wrapRef}>
      {media}
      <canvas
        ref={canvasRef}
        className="cam-overlay"
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        data-testid="camera-overlay"
      />
      {children}
    </div>
  );
}
