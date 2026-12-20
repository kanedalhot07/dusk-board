import { useCallback, useEffect, useRef } from 'react';
import { squareToQuad } from './geometry.js';
import { describe, squareDiffs, meanOf, PER_SQUARE } from './describe.js';

const FRAME_MS = 125;        // about 8 frames a second
const MAX_W = 640;           // frames are read at this width at most
const STILL_MEAN = 0.02;     // mean per-square change between frames
const STILL_MAX = 0.1;       // and no single square changing more than this
const STILL_FRAMES = 5;      // frames in a row before the board counts as still

/**
 * Reads the board from a <video> or <canvas> outside React.
 * Every frame stays in refs; React only hears about moves and status changes.
 *
 * getSource()  -> { el, width, height } or null
 * cornersRef   -> 4 corners [x, y] normalised to the source, TL TR BR BL
 * rotRef       -> board rotation 0..3
 * onStill(diffs) -> 'commit' | 'pending' | 'fail' | 'none'
 * onMotion(moving: boolean)
 */
export function useVisionLoop({ getSource, cornersRef, rotRef, active, onStill, onMotion }) {
  const cb = useRef({ getSource, onStill, onMotion, active });
  cb.current = { getSource, onStill, onMotion, active };

  const s = useRef({
    canvas: null, ctx: null,
    cur: new Float32Array(64 * PER_SQUARE),
    prev: null,
    baseline: null,
    frameDiff: new Float32Array(64),
    diffs: new Float32Array(64),
    still: 0,
    moving: false,
    wantBaseline: null,   // resolve() of a pending baseline capture
    rebase: false,        // take the next still frame as baseline
    scan: false,
  });

  useEffect(() => {
    const st = s.current;
    st.canvas = document.createElement('canvas');
    st.ctx = st.canvas.getContext('2d', { willReadFrequently: true });
    let raf = 0;
    let last = 0;

    const tick = (t) => {
      raf = requestAnimationFrame(tick);
      if (t - last < FRAME_MS) return;
      last = t;
      const src = cb.current.getSource();
      if (!src || !src.width || !src.height) return;

      const k = Math.min(1, MAX_W / src.width);
      const w = Math.round(src.width * k), h = Math.round(src.height * k);
      if (st.canvas.width !== w || st.canvas.height !== h) {
        st.canvas.width = w;
        st.canvas.height = h;
      }
      try {
        st.ctx.drawImage(src.el, 0, 0, w, h);
      } catch {
        return;
      }
      const img = st.ctx.getImageData(0, 0, w, h);
      const H = squareToQuad(cornersRef.current.map(([x, y]) => [x * w, y * h]));
      describe(img, H, rotRef.current, st.cur);

      if (st.prev) {
        squareDiffs(st.cur, st.prev, st.frameDiff);
        let mx = 0;
        for (let i = 0; i < 64; i++) if (st.frameDiff[i] > mx) mx = st.frameDiff[i];
        const isStill = meanOf(st.frameDiff) < STILL_MEAN && mx < STILL_MAX;
        st.still = isStill ? st.still + 1 : 0;
        const moving = !isStill;
        if (moving !== st.moving && (moving || st.still >= STILL_FRAMES)) {
          st.moving = moving;
          cb.current.onMotion && cb.current.onMotion(moving);
        }
      } else {
        st.prev = new Float32Array(st.cur.length);
      }
      st.prev.set(st.cur);

      const steady = st.still >= STILL_FRAMES;
      if ((st.wantBaseline || st.rebase) && (steady || st.scan)) {
        st.baseline = Float32Array.from(st.cur);
        if (window.__duskDebug) window.__duskDebug.base = st.canvas.toDataURL();
        st.rebase = false;
        st.scan = false;
        if (st.wantBaseline) {
          st.wantBaseline(true);
          st.wantBaseline = null;
        }
        return;
      }
      if (!cb.current.active || !st.baseline) return;

      // One read per still spell, or right away when Scan is pressed.
      if (st.still === STILL_FRAMES || st.scan) {
        st.scan = false;
        squareDiffs(st.cur, st.baseline, st.diffs);
        window.__duskDiffs = Array.from(st.diffs);
        if (window.__duskDebug) window.__duskDebug.cur = st.canvas.toDataURL();
        const res = cb.current.onStill(st.diffs);
        if (window.__duskDebug) {
          const top = Array.from(st.diffs).map((v, i) => [i, +v.toFixed(3)]).sort((a, b) => b[1] - a[1]).slice(0, 4);
          (window.__duskDebug.log ||= []).push({ t: Math.round(t), res, top });
        }
        if (res === 'commit') {
          st.baseline.set(st.cur);
          if (window.__duskDebug) window.__duskDebug.base = window.__duskDebug.cur;
        }
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [cornersRef, rotRef]);

  // Resolves once a steady frame has been stored as the starting position.
  const captureBaseline = useCallback(() => new Promise((resolve) => {
    const st = s.current;
    if (st.wantBaseline) st.wantBaseline(false);
    st.wantBaseline = resolve;
    st.scan = true;
  }), []);

  const rebaseline = useCallback(() => { s.current.rebase = true; }, []);
  const scanNow = useCallback(() => { s.current.scan = true; }, []);
  const clear = useCallback(() => { s.current.baseline = null; }, []);

  return { captureBaseline, rebaseline, scanNow, clear };
}
