import { fbm, noise2 } from './noise';
import { forestParts } from './forestland';
import { FOREST, SNOW } from './place';
import { snowParts } from './snowland';

/** The shape of the land as plain numbers, without anything from three.js, so a worker can make it in the background. */

/** Where the still waterline runs. The mountains have no sea, so there it is endlessly far away. */
export const shoreZ = (x: number) => SNOW || FOREST ? 1e5 : 60 + 14 * Math.sin(x * 0.011 + 0.6) + 7 * Math.sin(x * 0.027 + 2.1) + 2.5 * Math.sin(x * 0.071);

/** The detailed play area: SIZE x SIZE metres, one height sample per metre. */
export const SIZE = 640, X0 = -320, Z0 = -470;
/** Which way the wind blows. */
export const WIND = { x: 0.8, y: -0.6 };

const ss = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Where the crest sits in one dune wavelength, and how each side curves. The shader uses the same numbers. */
export const CREST = 0.78, STOSS = 1.5, LEE1 = 1.32, LEE2 = 2.1;
/** Ground split into parts: [everything but dunes, dune 1 phase, dune 1 height, dune 2 phase, dune 2 height]. */
const PARTS = 5, part = new Float32Array(PARTS);
function heightParts(x: number, z: number, out: Float32Array, o = 0) {
  if (SNOW) return snowParts(x, z, out, o); if (FOREST) return forestParts(x, z, out, o);
  const s = z - shoreZ(x), p = -s; let h: number;
  if (s >= 0) h = s < 110 ? -0.05 * s - 0.0002 * s * s : Math.max(-22, -7.92 - (s - 110) * 0.09);
  else {
    h = 1.55 * (1 - Math.exp(-p * 0.05 / 1.55)) + 0.10 * noise2(x * 0.05, z * 0.05) * ss(12, 26, p);
    // Hummocks of blown sand behind the beach, where the grass grows.
    if (p < 110) h += Math.exp(-(((p - 50) / 15) ** 2)) * Math.max(0, 0.35 + 1.5 * noise2(x * 0.055 + 9, z * 0.075)) * 1.7;
  }
  const dune = ss(44, 135, p);
  if (dune > 0) h += dune * (2.2 + 2.8 * noise2(x * 0.007 + 3, z * 0.007) + 0.05 * fbm(x * 0.35, z * 0.35, 2));
  out[o] = h;
  duneTrain(x, z, 104, 12, 0, dune, out, o + 1); duneTrain(x + 40, z, 38, 1.15, 5, dune, out, o + 3);
}
/** Wind-driven dunes: long gentle windward side, knife-edge crest, slip face near sand's 32 degree limit. */
function duneTrain(x: number, z: number, L: number, H: number, seed: number, mask: number, out: Float32Array, o: number) {
  const u = x * WIND.x + z * WIND.y, v = -x * WIND.y + z * WIND.x;
  // Beaches and sea carry no dunes; the margin keeps the phase smooth where they begin.
  if (mask === 0 && z - shoreZ(x) > -34) { out[o] = out[o + 1] = 0; return; }
  out[o] = u / L + 0.62 * noise2(u * 0.36 / L + seed, v * 0.60 / L + 1.7) + 0.10 * noise2(u * 0.9 / L, v * 1.5 / L + seed);
  out[o + 1] = mask > 0 ? mask * H * Math.min(1, Math.max(0.04, 0.52 + 0.8 * noise2(u * 0.33 / L + 11, v * 0.45 / L + seed))) : 0;
}
const profile = (c: number, lee: number) => { const f = c - Math.floor(c); return f < CREST ? Math.pow(f / CREST, STOSS) : Math.pow(1 - (f - CREST) / (1 - CREST), lee); };
const total = (p: Float32Array, o: number) => FOREST ? p[o] : p[o] + p[o + 2] * profile(p[o + 1], LEE1) + p[o + 4] * profile(p[o + 3], LEE2);
export function heightFn(x: number, z: number): number { heightParts(x, z, part); return total(part, 0); }

const W1 = SIZE + 1, parts = new Float32Array(W1 * W1 * PARTS);

/** Every height in the play area. */
export function makeField() {
  const field = new Float32Array(W1 * W1);
  for (let j = 0, k = 0; j < W1; j++) for (let i = 0; i < W1; i++, k++) { heightParts(X0 + i, Z0 + j, parts, k * PARTS); field[k] = total(parts, k * PARTS); }
  return field;
}
export interface Chunk { near: boolean; z: number; pos: Float32Array<ArrayBuffer>; nor: Float32Array<ArrayBuffer>; d1: Float32Array<ArrayBuffer>; d2: Float32Array<ArrayBuffer>; sl: Float32Array<ArrayBuffer>; sb: Float32Array<ArrayBuffer>; idx: Uint32Array<ArrayBuffer> }
function chunk(x0: number, z0: number, size: number, step: number): Chunk {
  const n = size / step, W = n + 1, E = W + 2, near = step === 1;
  const pos = new Float32Array(W * W * 3), nor = new Float32Array(W * W * 3), d1 = new Float32Array(W * W * 4), d2 = new Float32Array(W * W * 4), sl = new Float32Array(W * W * 4), sb = new Float32Array(W * W * 2);
  // One extra ring of samples so slopes match across chunk borders.
  const P = new Float32Array(E * E * PARTS), H = new Float32Array(E * E);
  for (let j = 0, k = 0; j < E; j++) for (let i = 0; i < E; i++, k++) {
    const x = x0 + (i - 1) * step, z = z0 + (j - 1) * step, a = x - X0, b = z - Z0;
    if (near && a >= 0 && b >= 0 && a <= SIZE && b <= SIZE) { const q = (b * W1 + a) * PARTS; for (let m = 0; m < PARTS; m++) P[k * PARTS + m] = parts[q + m]; }
    else heightParts(x, z, P, k * PARTS);
    H[k] = total(P, k * PARTS);
  }
  const i2 = 1 / (2 * step), dx = (e: number, m: number) => (P[(e + 1) * PARTS + m] - P[(e - 1) * PARTS + m]) * i2, dz = (e: number, m: number) => (P[(e + E) * PARTS + m] - P[(e - E) * PARTS + m]) * i2;
  for (let j = 0, k = 0; j <= n; j++) for (let i = 0; i <= n; i++, k++) {
    const e = (j + 1) * E + i + 1, q = e * PARTS;
    pos[k * 3] = x0 + i * step; pos[k * 3 + 1] = near ? H[e] : H[e] - 0.25; pos[k * 3 + 2] = z0 + j * step;
    const nx = H[e - 1] - H[e + 1], ny = 2 * step, nz = H[e - E] - H[e + E], l = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz); nor[k * 3] = nx * l; nor[k * 3 + 1] = ny * l; nor[k * 3 + 2] = nz * l;
    // Phase, height and phase gradient of each dune train; slopes of the heights and of the smooth base.
    const f = k * 4;
    d1[f] = P[q + 1]; d1[f + 1] = P[q + 2]; d1[f + 2] = dx(e, 1); d1[f + 3] = dz(e, 1);
    d2[f] = P[q + 3]; d2[f + 1] = P[q + 4]; d2[f + 2] = dx(e, 3); d2[f + 3] = dz(e, 3);
    sl[f] = dx(e, 2); sl[f + 1] = dz(e, 2); sl[f + 2] = dx(e, 4); sl[f + 3] = dz(e, 4); sb[k * 2] = dx(e, 0); sb[k * 2 + 1] = dz(e, 0);
  }
  const idx = new Uint32Array(n * n * 6);
  let q = 0;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const a = j * W + i, b = a + 1, c = a + W, d = c + 1;
    // Split each square along its flatter diagonal so crests do not turn into saw teeth.
    if (Math.abs(pos[a * 3 + 1] - pos[d * 3 + 1]) < Math.abs(pos[b * 3 + 1] - pos[c * 3 + 1])) { idx[q++] = a; idx[q++] = c; idx[q++] = d; idx[q++] = a; idx[q++] = d; idx[q++] = b; }
    else { idx[q++] = a; idx[q++] = c; idx[q++] = b; idx[q++] = b; idx[q++] = c; idx[q++] = d; }
  }
  return { near, z: z0, pos, nor, d1, d2, sl, sb, idx };
}
/** The whole ground in squares: fine ones in the play area, then coarser surroundings so the desert never visibly ends. Needs `makeField` first. */
export function makeChunks() {
  const out: Chunk[] = [], C = 80, B = 320;
  for (let z = 0; z < SIZE; z += C) for (let x = 0; x < SIZE; x += C) out.push(chunk(X0 + x, Z0 + z, C, 1));
  for (let z = -3; z < 3; z++) for (let x = -3; x < 3; x++) {
    const bx = X0 + (x + 1) * B, bz = Z0 + z * B + B;
    if (bx >= X0 && bx < X0 + SIZE && bz >= Z0 && bz < Z0 + SIZE) continue;
    out.push(chunk(bx, bz, B, 5));
  }
  return out;
}
