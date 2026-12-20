// Projective mapping between the unit square and a quad (Heckbert, 1989).
// A homography is stored as 9 numbers, row-major, with H[8] normalised to 1:
//   x = (a u + b v + c) / (g u + h v + 1)
//   y = (d u + e v + f) / (g u + h v + 1)
// Unit square corners (0,0) (1,0) (1,1) (0,1) map to quad corners p0 p1 p2 p3,
// which are the TL, TR, BR, BL handles the user drags on the camera image.

export function squareToQuad(quad) {
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = quad;
  const sx = x0 - x1 + x2 - x3;
  const sy = y0 - y1 + y2 - y3;
  if (Math.abs(sx) < 1e-9 && Math.abs(sy) < 1e-9) {
    // Affine case
    return [x1 - x0, x3 - x0, x0, y1 - y0, y3 - y0, y0, 0, 0, 1];
  }
  const dx1 = x1 - x2, dx2 = x3 - x2, dy1 = y1 - y2, dy2 = y3 - y2;
  const den = dx1 * dy2 - dx2 * dy1;
  const g = (sx * dy2 - dx2 * sy) / den;
  const h = (dx1 * sy - sx * dy1) / den;
  return [
    x1 - x0 + g * x1, x3 - x0 + h * x3, x0,
    y1 - y0 + g * y1, y3 - y0 + h * y3, y0,
    g, h, 1,
  ];
}

// Inverse via the adjugate, renormalised so the last entry is 1.
export function invert(m) {
  const [a, b, c, d, e, f, g, h, i] = m;
  const A = e * i - f * h, B = c * h - b * i, C = b * f - c * e;
  const D = f * g - d * i, E = a * i - c * g, F = c * d - a * f;
  const G = d * h - e * g, Hh = b * g - a * h, I = a * e - b * d;
  const s = I !== 0 ? I : 1;
  return [A / s, B / s, C / s, D / s, E / s, F / s, G / s, Hh / s, I / s];
}

export function quadToSquare(quad) {
  return invert(squareToQuad(quad));
}

export function apply(m, u, v) {
  const w = m[6] * u + m[7] * v + m[8];
  return [(m[0] * u + m[1] * v + m[2]) / w, (m[3] * u + m[4] * v + m[5]) / w];
}

// Which grid cell (col, row) of the camera quad holds board square (file, rank),
// both 0..7, for a rotation 0..3. With rot 0 white sits on the bottom edge of
// the quad (a1 is the bottom-left cell). Each step turns the board 90 degrees
// clockwise as seen in the camera image.
export function cellXY(file, rank, rot = 0) {
  let col = file;
  let row = 7 - rank;
  for (let k = 0; k < (rot & 3); k++) {
    const nc = 7 - row;
    row = col;
    col = nc;
  }
  return [col, row];
}

export const FILES = 'abcdefgh';

export function sqIndex(name) {
  return FILES.indexOf(name[0]) + (Number(name[1]) - 1) * 8;
}

export function sqName(idx) {
  return FILES[idx & 7] + ((idx >> 3) + 1);
}

// Image-space centre of a board square, for overlay tags.
export function squareCenter(H, name, rot) {
  const i = sqIndex(name);
  const [col, row] = cellXY(i & 7, i >> 3, rot);
  return apply(H, (col + 0.5) / 8, (row + 0.5) / 8);
}
