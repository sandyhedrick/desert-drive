import * as THREE from 'three';

/** Deterministic RNG so the world is the same on every load. */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const perm = new Uint8Array(512);
const gx = new Float32Array(256), gy = new Float32Array(256);
{
  const r = rng(7);
  const p = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
  for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
  for (let i = 0; i < 256; i++) { const a = r() * Math.PI * 2; gx[i] = Math.cos(a); gy[i] = Math.sin(a); }
}

/** 2D gradient noise, about -1..1. `wrap` makes it tile every `wrap` cells. */
export function noise2(x: number, y: number, wrap = 256): number {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  let x0 = xi % wrap, y0 = yi % wrap; if (x0 < 0) x0 += wrap; if (y0 < 0) y0 += wrap;
  const x1 = x0 + 1 === wrap ? 0 : x0 + 1, y1 = y0 + 1 === wrap ? 0 : y0 + 1;
  const u = xf * xf * xf * (xf * (xf * 6 - 15) + 10), v = yf * yf * yf * (yf * (yf * 6 - 15) + 10);
  const px = perm[x0 & 255], qx = perm[x1 & 255], r0 = y0 & 255, r1 = y1 & 255;
  const h0 = perm[px + r0], h1 = perm[qx + r0], h2 = perm[px + r1], h3 = perm[qx + r1];
  const a = gx[h0] * xf + gy[h0] * yf, b = gx[h1] * (xf - 1) + gy[h1] * yf, c = gx[h2] * xf + gy[h2] * (yf - 1), d = gx[h3] * (xf - 1) + gy[h3] * (yf - 1);
  return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 1.5;
}
export function fbm(x: number, y: number, oct = 4, wrap = 256): number {
  let s = 0, a = 0.5, f = 1;
  for (let i = 0; i < oct; i++) { s += a * noise2(x * f, y * f, wrap * f); a *= 0.5; f *= 2; }
  return s;
}

export const NOISE_SIZE = 512, NOISE_CELLS = 16;
/** r: smooth noise, g: fbm, b: foam cell edges (F2-F1), a: finer fbm. All tile. Kept on the CPU as well. */
export function makeNoise() {
  const N = NOISE_SIZE, C = NOISE_CELLS, data = new Float32Array(N * N * 4), r = rng(11);
  const cells = (n: number) => Float32Array.from({ length: n * n * 2 }, () => r());
  const c1 = cells(C), c2 = cells(C * 2);
  const edge = (x: number, y: number, n: number, pts: Float32Array) => {
    const xi = Math.floor(x), yi = Math.floor(y); let f1 = 9, f2 = 9;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const k = (((yi + j + n) % n) * n + ((xi + i + n) % n)) * 2;
      const dx = xi + i + pts[k] - x, dy = yi + j + pts[k + 1] - y, d = Math.sqrt(dx * dx + dy * dy);
      if (d < f1) { f2 = f1; f1 = d; } else if (d < f2) f2 = d;
    }
    return f2 - f1;
  };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = (x / N) * C, v = (y / N) * C, k = (y * N + x) * 4;
    data[k] = Math.min(1, Math.max(0, 0.5 + 0.62 * noise2(u, v, C)));
    data[k + 1] = Math.min(1, Math.max(0, 0.5 + 0.7 * fbm(u + 3, v + 5, 5, C)));
    const wx = u + 0.28 * noise2(u * 2, v * 2, C * 2), wy = v + 0.28 * noise2(u * 2 + 7, v * 2 + 3, C * 2);
    data[k + 2] = Math.min(1, edge(wx, wy, C, c1) * 0.75 + edge(wx * 2, wy * 2, C * 2, c2) * 0.3);
    data[k + 3] = Math.min(1, Math.max(0, 0.5 + 0.7 * fbm(u * 2 + 1, v * 2 + 9, 5, C * 2)));
  }
  const half = new Uint16Array(data.length);
  for (let i = 0; i < data.length; i++) half[i] = THREE.DataUtils.toHalfFloat(data[i]);
  const tex = new THREE.DataTexture(half, N, N, THREE.RGBAFormat, THREE.HalfFloatType);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true; tex.anisotropy = 8; tex.needsUpdate = true;
  return { data, tex };
}

/**
 * Tiling wind-ripple map. rg: slope, b: height, a: how well formed the ripple is.
 * Many waves of nearly the same direction are summed; the phase of the result gives evenly sized ripples that
 * wander, fork and end the way real ones do. Each ripple has a gentle windward side and a steep lee.
 */
export function makeRipples() {
  const N = 1024, K = 34, KX = 22, re = new Float32Array(N * N), im = new Float32Array(N * N), r = rng(5);
  const gauss = () => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(6.2832 * r());
  for (let k = 0; k < K; k++) {
    const a = Math.round(KX + gauss() * 1.7), b = Math.round(gauss() * 3.1), ph = r() * 6.2832;
    const cx = Math.cos((6.283185307 * a) / N), sx = Math.sin((6.283185307 * a) / N);
    for (let y = 0; y < N; y++) {
      const p = ph + (6.283185307 * b * y) / N; let c = Math.cos(p), q = Math.sin(p);
      for (let x = 0, o = y * N; x < N; x++, o++) { re[o] += c; im[o] += q; const t = c * cx - q * sx; q = c * sx + q * cx; c = t; }
    }
  }
  const h = new Float32Array(N * N), form = new Float32Array(N * N), M = N - 1, norm = 1 / Math.sqrt(K);
  for (let o = 0; o < N * N; o++) {
    const m = Math.hypot(re[o], im[o]) * norm, p = Math.atan2(im[o], re[o]) / 6.283185307 + 0.5;
    const t = p < 0.7 ? p / 0.7 : (1 - p) / 0.3, w = Math.min(1, m * 1.5);
    form[o] = w; h[o] = t * t * (3 - 2 * t) * w * (0.7 + 0.3 * Math.min(1, m));
  }
  const out = new Uint8Array(N * N * 4), clip = (v: number) => Math.max(0, Math.min(255, v));
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const o = y * N + x;
    out[o * 4] = clip(127.5 + (h[y * N + ((x + 1) & M)] - h[y * N + ((x - 1) & M)]) * 520);
    out[o * 4 + 1] = clip(127.5 + (h[((y + 1) & M) * N + x] - h[((y - 1) & M) * N + x]) * 520);
    out[o * 4 + 2] = h[o] * 230; out[o * 4 + 3] = form[o] * 255;
  }
  const tex = new THREE.DataTexture(out, N, N);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter; tex.generateMipmaps = true; tex.anisotropy = 16; tex.needsUpdate = true;
  return tex;
}
