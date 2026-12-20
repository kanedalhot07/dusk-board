import { apply, cellXY } from './geometry.js';

// One descriptor per square: a 6x6 luminance thumbnail, mean R, G, B, and the
// spread of luminance. An empty square is nearly flat; a piece adds outlines
// and shading, so the spread catches white pieces on light squares too.
export const GRID = 12;            // samples per side inside a square
export const THUMB = 6;            // thumbnail side
export const PER_SQUARE = THUMB * THUMB + 4;
const SPREAD = 39;                 // index of the spread value
const SPREAD_WEIGHT = 1.5;
const INSET = 0.12;                // keep the inner 76% of each square
const SPAN = 1 - 2 * INSET;

/**
 * Sample every square of the board from an RGBA image.
 * @param {{data: Uint8ClampedArray, width: number, height: number}} img
 * @param {number[]} H homography, unit square -> image pixels
 * @param {number} rot board rotation 0..3 (see cellXY)
 * @param {Float32Array} [out] reused output buffer, 64 * PER_SQUARE
 * @returns {Float32Array} descriptors indexed by square (a1 = 0, h8 = 63),
 *   normalised by the global brightness of all samples
 */
export function describe(img, H, rot = 0, out = new Float32Array(64 * PER_SQUARE)) {
  const { data, width, height } = img;
  out.fill(0);
  let total = 0;
  const blk = GRID / THUMB;
  const wBlk = 1 / (blk * blk);
  const wMean = 1 / (GRID * GRID);

  for (let sq = 0; sq < 64; sq++) {
    const [col, row] = cellXY(sq & 7, sq >> 3, rot);
    const base = sq * PER_SQUARE;
    let sum = 0, sumSq = 0;
    for (let j = 0; j < GRID; j++) {
      const v = (row + INSET + (SPAN * (j + 0.5)) / GRID) / 8;
      for (let i = 0; i < GRID; i++) {
        const u = (col + INSET + (SPAN * (i + 0.5)) / GRID) / 8;
        const [x, y] = apply(H, u, v);
        const px = Math.min(width - 1, Math.max(0, x | 0));
        const py = Math.min(height - 1, Math.max(0, y | 0));
        const o = (py * width + px) * 4;
        const r = data[o], g = data[o + 1], b = data[o + 2];
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        total += lum;
        sum += lum;
        sumSq += lum * lum;
        const t = ((j / blk) | 0) * THUMB + ((i / blk) | 0);
        out[base + t] += lum * wBlk;
        out[base + 36] += r * wMean;
        out[base + 37] += g * wMean;
        out[base + 38] += b * wMean;
      }
    }
    const m = sum * wMean;
    out[base + SPREAD] = Math.sqrt(Math.max(0, sumSq * wMean - m * m));
  }

  // Normalise by global brightness so a cloud or a lamp does not read as a move.
  const mean = total / (64 * GRID * GRID);
  const k = 1 / Math.max(mean, 1);
  for (let n = 0; n < out.length; n++) out[n] *= k;
  return out;
}

/**
 * Per-square difference between two descriptor sets.
 * Luminance shape counts fully, mean colour at half weight, spread at 1.5.
 * @returns {Float32Array} 64 values, a1 = 0
 */
export function squareDiffs(a, b, out = new Float32Array(64)) {
  for (let sq = 0; sq < 64; sq++) {
    const o = sq * PER_SQUARE;
    let l = 0;
    for (let t = 0; t < 36; t++) l += Math.abs(a[o + t] - b[o + t]);
    let c = 0;
    for (let t = 36; t < 39; t++) c += Math.abs(a[o + t] - b[o + t]);
    out[sq] = l / 36 + 0.5 * (c / 3) + SPREAD_WEIGHT * Math.abs(a[o + SPREAD] - b[o + SPREAD]);
  }
  return out;
}

export function meanOf(arr) {
  let s = 0;
  for (let i = 0; i < arr.length; i++) s += arr[i];
  return s / arr.length;
}
