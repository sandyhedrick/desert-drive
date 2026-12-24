/** Every recorded-like sound as plain samples, so a worker can make them in the background. See audio.ts and music.ts for how they are played. */
export const RATE = 44100;
const buffer = (seconds: number, fill: (d: Float32Array) => void) => { const d = new Float32Array(Math.round(seconds * RATE)); fill(d); return d; };
const level = (d: Float32Array, to: number) => { let p = 0; for (const v of d) p = Math.max(p, Math.abs(v)); for (let i = 0; i < d.length; i++) d[i] *= to / (p || 1); };

/** Noise with its end faded into its start, so the loop has no seam. */
const noise = (seconds: number, brown: boolean) => buffer(seconds, (d) => {
  const X = Math.round(0.25 * RATE), n = d.length, t = new Float32Array(n + X); let a = 0, b = 0, c = 0, e = 0;
  for (let i = 0; i < n + X; i++) { const w = Math.random() * 2 - 1; if (brown) { e = (e + 0.02 * w) / 1.02; t[i] = e * 3.5; } else { a = 0.99765 * a + w * 0.099046; b = 0.963 * b + w * 0.2965164; c = 0.57 * c + w * 1.0526913; t[i] = (a + b + c + w * 0.1848) * 0.16; } }
  for (let i = 0; i < n; i++) { const k = i < X ? i / X : 1; d[i] = t[i] * Math.sqrt(k) + (i < X ? t[n + i] * Math.sqrt(1 - k) : 0); }
});
/** Burning wood: soft ticks that come in small flurries, and a rare fuller one. Nothing starts abruptly, so nothing clicks. */
const crackle = () => buffer(23, (d) => {
  const tick = (at: number, a: number, q: number) => { const s = Math.floor(at * RATE), L = Math.round(q * 7 * RATE); let l = 0; for (let i = 0; i < L; i++) { const t = i / RATE; l += (Math.random() * 2 - 1 - l) * 0.16; d[(s + i) % d.length] += a * Math.min(1, t / 0.0016) * Math.exp(-t / q) * 1.7 * l; } };
  for (let t = 0; t < 22; t += 0.3 + Math.random() * 1.5) { const n = 1 + Math.floor(Math.random() * 6); for (let k = 0; k < n; k++) tick(t + Math.random() * 0.45, 0.12 + Math.random() * 0.3, 0.003 + Math.random() * 0.005); }
  for (let k = 0; k < 4; k++) tick(2 + k * 5.3 + Math.random() * 3, 0.5 + Math.random() * 0.2, 0.011);
  level(d, 0.9);
});
/** One gull cry: a nasal note that leaps up and slides down. */
const cry = (base: number, len: number) => buffer(len, (d) => {
  let ph = 0; for (let i = 0; i < d.length; i++) {
    const u = i / d.length, f = base * (0.72 + 0.62 * Math.sin(Math.PI * Math.pow(u, 0.42)) - 0.16 * u) * (1 + 0.012 * Math.sin(i / RATE * 6.2832 * 38)); ph += f / RATE;
    let v = 0; for (let h = 1; h <= 9; h++) { const F = f * h; v += Math.sin(6.2832 * ph * h) * (Math.exp(-(((F - 1750) / 800) ** 2)) + 0.45 * Math.exp(-(((F - 3300) / 900) ** 2)) + 0.16 / h); }
    d[i] = (v + (Math.random() - 0.5) * 0.25) * Math.min(1, u / 0.06) * Math.pow(1 - u, 0.7);
  }
  level(d, 0.8);
});
/** A far-off cricket: soft trills in short phrases, with silence between them, each a little different. */
const cricket = () => buffer(17, (d) => {
  let s = 0.4; while (s < 14.5) {
    const n = 3 + Math.floor(Math.random() * 5);
    for (let c = 0; c < n && s < 15.5; c++) { const a = 0.45 + 0.55 * Math.sin(Math.PI * (c + 0.7) / (n + 0.4)), f = 3350 + Math.random() * 70; for (let p = 0; p < 4; p++) { const o = Math.floor((s + p * 0.042) * RATE), L = Math.round(0.036 * RATE); for (let i = 0; i < L; i++) d[o + i] += a * Math.sin(Math.PI * i / L) ** 2 * Math.sin(6.2832 * f * i / RATE); } s += 0.62 + Math.random() * 0.3; }
    s += 1.6 + Math.random() * 2.6;
  }
  level(d, 0.8);
});
/** A body falling into water: a slap, then the water closing over it. */
const plunge = () => buffer(0.95, (d) => { let l = 0, m = 0; for (let i = 0; i < d.length; i++) { const t = i / RATE, w = Math.random() * 2 - 1, k = 0.5 * Math.exp(-t / 0.10) + 0.10; l += (w - l) * k; m += (l - m) * 0.02; d[i] = (l - m) * (Math.min(1, t / 0.006) * Math.exp(-t / 0.09) + 0.55 * Math.min(1, t / 0.12) * Math.exp(-t / 0.26)); } level(d, 0.9); });
/** A dolphin's breath. */
const blow = () => buffer(0.5, (d) => { let l = 0, h = 0; for (let i = 0; i < d.length; i++) { const t = i / RATE, w = Math.random() * 2 - 1; l += (w - l) * 0.34; h += (l - h) * 0.07; d[i] = (l - h) * Math.min(1, t / 0.025) * Math.exp(-t / 0.13); } level(d, 0.8); });
/** A kite: a thin whistle that falls and trembles. */
const whistle = () => buffer(1.25, (d) => { let ph = 0; for (let i = 0; i < d.length; i++) { const u = i / d.length, t = i / RATE; ph += (2850 - 900 * Math.pow(u, 0.7) + 130 * Math.sin(6.2832 * 11 * t) * Math.min(1, u * 3)) / RATE; d[i] = (Math.sin(6.2832 * ph) + 0.12 * Math.sin(12.5664 * ph)) * Math.min(1, u / 0.05) * Math.pow(1 - u, 0.8); } level(d, 0.7); });
const thump = () => buffer(0.5, (d) => { let l = 0; for (let i = 0; i < d.length; i++) { const t = i / RATE; l += ((Math.random() * 2 - 1) - l) * 0.12; d[i] = Math.sin(6.2832 * (46 * t + 1.6 * (1 - Math.exp(-t / 0.03)))) * Math.exp(-t / 0.085) + l * 0.9 * Math.exp(-t / 0.05); } level(d, 0.95); });
const clank = () => buffer(0.45, (d) => { const f = [214, 367, 548, 811, 1290]; for (let i = 0; i < d.length; i++) { const t = i / RATE; let v = (Math.random() * 2 - 1) * Math.exp(-t / 0.018); f.forEach((h, k) => { v += 0.5 * Math.sin(6.2832 * h * t + k) * Math.exp(-t / (0.09 - k * 0.013)); }); d[i] = v; } level(d, 0.9); });
/** A plucked string at 220 Hz (Karplus-Strong). */
function pluck() {
  const N = 200, d = new Float32Array(RATE * 3), line = new Float32Array(N); let l = 0;
  for (let i = 0; i < N; i++) { l += ((Math.random() * 2 - 1) - l) * 0.35; line[i] = l; }
  let mean = 0; for (const v of line) mean += v / N; for (let i = 0; i < N; i++) line[i] -= mean;
  for (let i = 0; i < d.length; i++) { const k = i % N, v = line[k]; d[i] = v * Math.min(1, i / 60) * Math.min(1, (d.length - i) / 4000); line[k] = 0.4985 * (v + line[(k + 1) % N]); }
  let p = 0; for (const v of d) p = Math.max(p, Math.abs(v)); for (let i = 0; i < d.length; i++) d[i] /= p; return d;
}

/** Deep ice settling far below: one slow falling note, felt more than heard. */
const groan = () => buffer(3.2, (d) => { let ph = 0, l = 0; for (let i = 0; i < d.length; i++) { const u = i / d.length, t = i / RATE, f = 92 - 34 * Math.pow(u, 0.6) + 2.5 * Math.sin(6.2832 * 1.7 * t); ph += f / RATE; l += ((Math.random() * 2 - 1) - l) * 0.02; d[i] = (Math.sin(6.2832 * ph) + 0.35 * Math.sin(12.5664 * ph + 1) + l * 1.6) * Math.min(1, u / 0.18) * Math.pow(1 - u, 1.6); } level(d, 0.8); });

/** An owl far off in the trees: three soft, round notes. */
const hoot = () => buffer(2.6, (d) => { for (const [t0, len, f0] of [[0.05, 0.34, 338], [0.62, 0.22, 330], [0.98, 1.05, 326]]) { let ph = 0; for (let i = 0; i < len * RATE; i++) { const u = i / (len * RATE), k = Math.floor(t0 * RATE) + i; if (k >= d.length) break; ph += (f0 * (1 + 0.035 * Math.sin(Math.PI * Math.min(1, u * 1.6)) - 0.03 * u)) / RATE; d[k] += (Math.sin(6.2832 * ph) + 0.10 * Math.sin(12.5664 * ph)) * Math.pow(Math.sin(Math.PI * Math.pow(u, 0.7)), 1.5); } } level(d, 0.8); });

/** A small bird somewhere in the trees: a few round, whistled notes that slide into each other. Kept low and soft. */
const warble = (seed: number) => buffer(2.4, (d) => { let ph = 0, t0 = 0.05; const top = 2050 + 170 * seed; for (let n = 0; n < 5 + seed; n++) { const len = 0.12 + Math.random() * 0.16, f0 = top * (0.78 + 0.30 * Math.random()), f1 = f0 * (0.86 + 0.30 * Math.random()), L = Math.floor(len * RATE), o = Math.floor(t0 * RATE), a = 0.5 + 0.5 * Math.random(); for (let i = 0; i < L && o + i < d.length; i++) { const u = i / L; ph += (f0 + (f1 - f0) * u * u * (3 - 2 * u)) / RATE; d[o + i] += a * Math.sin(6.2832 * ph) * Math.sin(Math.PI * u) ** 2; } t0 += len + 0.03 + Math.random() * 0.13; if (t0 > 2) break; } level(d, 0.8); });

export const makeSounds = () => ({ pink: noise(5.3, false), brown: noise(6.1, true), crackle: crackle(), cry0: cry(980, 0.42), cry1: cry(1090, 0.34), cry2: cry(900, 0.55), thump: thump(), clank: clank(), cricket: cricket(), plunge: plunge(), blow: blow(), whistle: whistle(), groan: groan(), hoot: hoot(), warble0: warble(0), warble1: warble(1), warble2: warble(2), string: pluck() });
export type Sounds = ReturnType<typeof makeSounds>;
