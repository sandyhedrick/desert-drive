import * as THREE from 'three';
import { BRIDGE, EMBERS, LOOKOUT, NOOK, OAK } from './forestland';
import { BARK, CREAM, CUT, makings, type RGB, ROPE, RUST, TEAL, WOOD } from './makings';
import { rng } from './noise';
import { groundAt } from './terrain';

const PLANK: RGB = [0.205, 0.142, 0.088], DARK: RGB = [0.095, 0.064, 0.040], SHINGLE: RGB = [0.130, 0.100, 0.070], MOSS: RGB = [0.080, 0.115, 0.028];
/** How high the floor is above the foot of the oak. */
const FLOOR = 4.3;

/** A treehouse in an old oak, with a rope bridge to a lookout, lamps and a fire below; and the timber bridge that carries the track. */
export function buildTreehouse(stone: THREE.BufferGeometry[]) {
  const r = rng(626), K = makings(EMBERS, NOOK, stone, r), { add, V, solids } = K, base = groundAt(OAK.x, OAK.z), yaw = Math.atan2(EMBERS.x - OAK.x, EMBERS.z - OAK.z), home = K.at(OAK.x, base + FLOOR, OAK.z, yaw);
  type Look = Parameters<typeof add>[1]; type Glow = Parameters<typeof add>[3];
  const shade = (c: RGB, k: number): RGB => [c[0] * k, c[1] * k, c[2] * k], worn = (c: RGB): RGB => shade(c, 0.72 + 0.5 * r());
  /** Measured from the trunk, x to the right as seen from the fire, z towards the fire, y from the floor. */
  const put = (g: THREE.BufferGeometry, col: Look, x: number, y: number, z: number, ry = 0, tx = 0, tz = 0, glow?: Glow, kind = 0) => add(g, col, home.clone().multiply(K.at(x, y, z, ry, tx, tz)), glow, undefined, kind);
  const box = (w: number, h: number, d: number, col: Look, x: number, y: number, z: number, ry = 0, tx = 0, tz = 0) => put(new THREE.BoxGeometry(w, h, d), col, x, y, z, ry, tx, tz);
  const W = (x: number, y: number, z: number) => V(x, y, z).applyMatrix4(home), bar = (a: number[], b: number[], r0: number, col: Look, sides = 7, r1 = r0) => K.bar(W(a[0], a[1], a[2]), W(b[0], b[1], b[2]), r0, r1, col, sides);
  /** Ground under a place, from the floor's height. */
  const foot = (x: number, z: number) => { const p = W(x, 0, z); return groundAt(p.x, p.z) - base - FLOOR; };
  const post = (x: number, z: number, top: number, R = 0.105) => { const y = foot(x, z); bar([x, y - 0.3, z], [x, top, z], R, shade(BARK, 1.5), 9, R * 0.88); const p = W(x, y + 1, z); solids.push({ x: p.x, y: p.y, z: p.z, hx: 0, hy: 1.4, hz: 0, yaw: 0, r: R + 0.05 }); };
  /** A railing of two bars and thin sticks. */
  const rail = (a: number[], b: number[]) => {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / 1.5)), m = Math.round(L / 0.2), at = (f: number, y: number) => [a[0] + (b[0] - a[0]) * f, y, a[1] + (b[1] - a[1]) * f];
    for (let i = 0; i <= n; i++) bar(at(i / n, -0.15), at(i / n, 1.02 + r() * 0.05), 0.045, worn(WOOD)); bar(at(0, 0.96), at(1, 0.96), 0.042, WOOD, 8); bar(at(0, 0.16), at(1, 0.16), 0.030, WOOD); for (let i = 1; i < m; i++) bar(at((i + (r() - 0.5) * 0.4) / m, 0.16), at((i + (r() - 0.5) * 0.4) / m, 0.96), 0.014, worn(BARK), 5);
  };

  // The deck: boards on joists, carried by posts and braces that lean on the trunk.
  const X0 = -3.1, X1 = 3.7, Z0 = -2.4, Z1 = 2.7; for (let x = X0; x < X1 - 0.05; x += 0.2) for (const [a, b] of Math.abs(x + 0.09) < 0.62 ? [[Z0, -0.62], [0.62, Z1]] : [[Z0, Z1]]) box(0.185, 0.05, b - a + (r() - 0.5) * 0.09, worn(PLANK), x + 0.1, -0.025, (a + b) / 2);
  for (const z of [Z0 + 0.15, -0.8, 0.8, Z1 - 0.15]) bar([X0 - 0.12, -0.14, z], [X1 + 0.12, -0.14, z], 0.085, shade(BARK, 1.3), 8); for (const x of [X0 + 0.2, X1 - 0.2]) bar([x, -0.29, Z0 - 0.1], [x, -0.29, Z1 + 0.1], 0.095, shade(BARK, 1.3), 8);
  for (const x of [X0 + 0.2, X1 - 0.2]) for (const z of [Z0 + 0.15, Z1 - 0.15]) { post(x, z, -0.2); bar([x, -1.25, z], [x - Math.sign(x) * 1.0, -0.2, z], 0.055, worn(WOOD)); }
  for (const [x, z] of [[-2.0, 1.9], [2.2, 1.9], [-2.0, -1.8], [2.2, -1.8]]) bar([x * 0.16, -2.2, z * 0.16], [x, -0.18, z], 0.075, shade(BARK, 1.4), 8);

  // The hut: board walls, a pitched shingle roof grown over with moss, warm windows and a door.
  const A = 0.62, B = 3.45, C = -2.1, D = 0.70, EAVE = 1.95, RIDGE = 3.15, mid = (A + B) / 2, zm = (C + D) / 2, w = B - A, d = D - C;
  box(w - 0.06, EAVE, d - 0.06, DARK, mid, EAVE / 2, zm); const roof = (x: number) => RIDGE - (RIDGE - EAVE) * Math.abs(x - mid) / (w / 2);
  for (let i = 0, n = 15; i < n; i++) { const x = A + (i + 0.5) * w / n, h = roof(x) - 0.02 - r() * 0.02; for (const z of [D, C]) { const c = worn(PLANK), door = z === D && x > 0.80 && x < 1.62, win = z === D && x > 1.98 && x < 3.08; if (door) box(w / n - 0.012, h - 1.75, 0.05, c, x, (h + 1.75) / 2, z); else if (win) { box(w / n - 0.012, 0.72, 0.05, c, x, 0.36, z); box(w / n - 0.012, h - 1.52, 0.05, c, x, (h + 1.52) / 2, z); } else box(w / n - 0.012, h, 0.05, c, x, h / 2, z); } }
  for (let i = 0, n = 15; i < n; i++) for (const x of [A, B]) box(0.05, EAVE, d / n - 0.012, worn(PLANK), x, EAVE / 2, C + (i + 0.5) * d / n); for (const x of [A, B]) for (const z of [C, D]) box(0.10, EAVE, 0.10, shade(WOOD, 0.8), x, EAVE / 2, z);
  const pane = (W0: number, H0: number, x: number, y: number, z: number, ry: number) => {
    const m = home.clone().multiply(K.at(x, y, z, ry)), lamp = (r() - 0.5) * W0 * 0.4; add(new THREE.PlaneGeometry(W0, H0, 20, 12), [0.10, 0.065, 0.035], m.clone().multiply(K.at(0, 0, 0.035)), (X, Y) => { const g = 0.40 + 0.65 * Math.exp(-((X - lamp) ** 2 + (Y - 0.08) ** 2) * 6), c = THREE.MathUtils.smoothstep(Math.abs(X) / (W0 / 2), 0.62, 0.74) * 0.6; return [2.3 * g * (1 - 0.4 * c), 1.12 * g * (1 - 0.8 * c), 0.34 * g * (1 - 0.8 * c)]; });
    for (const s of [-1, 1]) { add(new THREE.BoxGeometry(0.07, H0 + 0.14, 0.09), DARK, m.clone().multiply(K.at(s * (W0 / 2 + 0.02), 0, 0.05))); add(new THREE.BoxGeometry(W0 + 0.18, 0.07, 0.10), DARK, m.clone().multiply(K.at(0, s * (H0 / 2 + 0.03), 0.05))); } add(new THREE.BoxGeometry(0.035, H0, 0.03), DARK, m.clone().multiply(K.at(0, 0, 0.05))); add(new THREE.BoxGeometry(W0, 0.035, 0.03), DARK, m.clone().multiply(K.at(0, 0.02, 0.05)));
  };
  pane(1.08, 0.78, 2.53, 1.12, D, 0); pane(0.95, 0.72, B + 0.01, 1.12, zm, Math.PI / 2); pane(0.60, 0.72, A - 0.01, 1.12, -1.35, -Math.PI / 2); pane(1.0, 0.72, mid, 1.12, C, Math.PI);
  for (let i = 0; i < 5; i++) box(0.155, 1.72, 0.05, shade(TEAL, 0.65 + 0.35 * r()), 0.89 + i * 0.16, 0.87, D + 0.01); for (const x of [0.78, 1.64]) box(0.07, 1.82, 0.09, DARK, x, 0.91, D + 0.03); box(0.95, 0.08, 0.10, DARK, 1.21, 1.80, D + 0.03); put(new THREE.SphereGeometry(0.03, 8, 6), CUT, 1.50, 0.88, D + 0.06);
  { const slope = Math.atan2(RIDGE - EAVE, w / 2), run = Math.hypot(w / 2 + 0.38, (RIDGE - EAVE) * (w / 2 + 0.38) / (w / 2)), rows = 9; for (const s of [-1, 1]) { const P = (u: number, lift: number) => [mid + s * Math.cos(slope) * u + s * Math.sin(slope) * lift, RIDGE - Math.sin(slope) * u + Math.cos(slope) * lift]; { const [x, y] = P(run / 2, 0.01); box(run, 0.04, d + 0.7, DARK, x, y, zm + 0.10, 0, 0, -s * slope); }
      for (let k = 0; k < rows; k++) for (let z = C - 0.26; z < D + 0.50;) { const q = 0.16 + r() * 0.16, [x, y] = P((k + 0.62) * run / rows, 0.055 + r() * 0.012), g = r(), m = g < 0.34 + 0.05 * k ? 0.35 + 0.6 * r() : 0, t = worn(SHINGLE); box(run / rows + 0.09, 0.028, q - 0.012, [t[0] + (MOSS[0] - t[0]) * m, t[1] + (MOSS[1] - t[1]) * m, t[2] + (MOSS[2] - t[2]) * m], x, y, z + q / 2, 0, 0, -s * (slope - 0.07)); z += q; } } bar([mid, RIDGE + 0.09, C - 0.3], [mid, RIDGE + 0.09, D + 0.55], 0.06, shade(BARK, 1.3), 8); }
  // A stove pipe with a curl of smoke.
  bar([2.85, 2.0, -1.5], [2.85, 3.75, -1.5], 0.075, [0.045, 0.044, 0.043], 10); put(new THREE.ConeGeometry(0.15, 0.12, 12), [0.04, 0.04, 0.04], 2.85, 3.88, -1.5);

  // Railings, open where the stairs and the rope bridge arrive.
  const SX = -1.75, BZ = 0.2; rail([X0 + 0.05, Z1 - 0.08], [SX - 0.62, Z1 - 0.08]); rail([SX + 0.62, Z1 - 0.08], [X1 - 0.05, Z1 - 0.08]); rail([X1 - 0.05, Z1 - 0.08], [X1 - 0.05, Z0 + 0.08]); rail([X1 - 0.05, Z0 + 0.08], [X0 + 0.05, Z0 + 0.08]); rail([X0 + 0.05, Z0 + 0.08], [X0 + 0.05, BZ - 0.5]); rail([X0 + 0.05, BZ + 0.5], [X0 + 0.05, Z1 - 0.08]);
  // Stairs down towards the fire.
  { const y1 = foot(SX, Z1 + 3.4), n = 15, L = 3.4; for (const s of [-1, 1]) { bar([SX + s * 0.46, -0.05, Z1 - 0.05], [SX + s * 0.46, y1 - 0.1, Z1 + L], 0.07, shade(BARK, 1.5), 8); bar([SX + s * 0.5, 1.0, Z1 - 0.05], [SX + s * 0.5, y1 + 0.95, Z1 + L], 0.026, ROPE, 6); for (const f of [0.34, 0.67, 1]) bar([SX + s * 0.5, (y1) * f - 0.05, Z1 + L * f], [SX + s * 0.5, y1 * f + 1.0, Z1 + L * f], 0.036, worn(WOOD)); } for (let i = 1; i < n; i++) box(0.96, 0.05, 0.25, worn(PLANK), SX, y1 * i / n + 0.05, Z1 + L * i / n);
    const p = W(SX, y1 + 1, Z1 + L * 0.72); solids.push({ x: p.x, y: p.y, z: p.z, hx: 0.6, hy: 1.1, hz: L * 0.32, yaw }); }

  // The lookout in the next tree, and the rope bridge across to it.
  const inv = home.clone().invert(), o = V(LOOKOUT.x, base + FLOOR + 0.35, LOOKOUT.z).applyMatrix4(inv), LX = o.x, LZ = o.z, LY = o.y, RR = 1.75;
  for (let x = -RR; x < RR; x += 0.19) { const h = Math.sqrt(Math.max(0, RR * RR - (x + 0.09) ** 2)); if (h > 0.3) for (const [a, b] of Math.abs(x + 0.09) < 0.45 ? [[-h, -0.45], [0.45, h]] : [[-h, h]]) box(0.175, 0.05, b - a, worn(PLANK), LX + x + 0.09, LY - 0.025, LZ + (a + b) / 2); }
  { const N = 14, gap = Math.atan2(BZ - LZ, X0 - LX), pt = (a: number, y: number) => [LX + Math.cos(a) * (RR - 0.08), LY + y, LZ + Math.sin(a) * (RR - 0.08)]; for (let i = 0; i <= N; i++) { const a = gap + 0.34 + i / N * (6.2832 - 0.68), b = gap + 0.34 + (i + 1) / N * (6.2832 - 0.68); bar(pt(a, -0.1), pt(a, 1.0), 0.04, worn(WOOD)); if (i < N) { bar(pt(a, 0.95), pt(b, 0.95), 0.036, WOOD); bar(pt(a, 0.5), pt(b, 0.5), 0.02, ROPE, 5); } } for (let i = 0; i < 6; i++) { const a = i * 1.047 + 0.3; bar([LX + Math.cos(a) * 0.3, LY - 1.5, LZ + Math.sin(a) * 0.3], [LX + Math.cos(a) * 1.45, LY - 0.06, LZ + Math.sin(a) * 1.45], 0.055, shade(BARK, 1.4)); }
    const e = [LX + Math.cos(gap) * (RR - 0.1), LZ + Math.sin(gap) * (RR - 0.1)], L = Math.hypot(e[0] - X0, e[1] - BZ), n = Math.round(L / 0.24), ux = (e[0] - X0) / L, uz = (e[1] - BZ) / L, on = (f: number, s: number, up: number, dip: number) => [X0 + ux * L * f - uz * s, up + LY * f - dip * 4 * f * (1 - f), BZ + uz * L * f + ux * s], face = Math.atan2(ux, uz);
    for (let i = 0; i <= n; i++) { const f = i / n, q = on(f, 0, 0, 0.62), g = on(Math.min(1, f + 0.02), 0, 0, 0.62), h = on(Math.max(0, f - 0.02), 0, 0, 0.62); if (r() > 0.03) box(0.88 + 0.06 * r(), 0.04, 0.17, worn(PLANK), q[0], q[1], q[2], face, -Math.atan2(g[1] - h[1], Math.hypot(g[0] - h[0], g[2] - h[2])), (r() - 0.5) * 0.04); }
    for (const s of [-1, 1]) { const M = 22; for (let i = 0; i < M; i++) { bar(on(i / M, s * 0.42, -0.04, 0.62), on((i + 1) / M, s * 0.42, -0.04, 0.62), 0.020, ROPE, 5); bar(on(i / M, s * 0.52, 0.98, 0.50), on((i + 1) / M, s * 0.52, 0.98, 0.50), 0.022, ROPE, 5); if (i) bar(on(i / M, s * 0.42, -0.04, 0.62), on(i / M, s * 0.52, 0.98, 0.50), 0.009, ROPE, 4); } } }

  // Lamps, a bench, a pennant line; and by the fire, seats and a wood pile.
  const hang = (x: number, y: number, z: number) => { const p = W(x, y, z); K.lantern(p.x, p.y - 0.33, p.z, 1.0); }; bar([1.75, 1.92, D], [1.75, 1.92, D + 0.36], 0.013, DARK); hang(1.75, 1.91, D + 0.32); { const p = W(LX + 0.6, LY, LZ + 0.9), q = W(SX + 0.9, 0, Z1 - 0.35); K.lantern(p.x, p.y, p.z, 1.15); K.lantern(q.x, q.y, q.z, 1.1); }
  { box(1.2, 0.05, 0.36, WOOD, 2.55, 0.42, D + 0.38); for (const s of [-1, 1]) box(0.06, 0.42, 0.32, DARK, 2.55 + s * 0.5, 0.21, D + 0.38); box(0.42, 0.10, 0.32, RUST, 2.85, 0.49, D + 0.38); const p = W(2.3, 0.445, D + 0.40); K.mug(p.x, p.y, p.z, CREAM); }
  for (const x of [X0 + 0.08, X1 - 0.08]) bar([x, 0, Z1 - 0.1], [x, 2.35, Z1 - 0.1], 0.04, WOOD); K.lights([W(X1 - 0.08, 2.3, Z1 - 0.1), W(mid - 0.6, EAVE + 0.15, D + 0.52), W(X0 + 0.08, 2.3, Z1 - 0.1)]); K.lights([W(X0 + 0.08, 2.28, Z1 - 0.1), W(LX + RR * 0.7, LY + 1.55, LZ + 0.9)]);
  bar([LX + RR * 0.7, LY, LZ + 0.9], [LX + RR * 0.7, LY + 1.6, LZ + 0.9], 0.035, WOOD);
  K.firePit(); const out = Math.atan2(OAK.z - EMBERS.z, OAK.x - EMBERS.x); K.seats([[out - 0.1, 2.3, 1.9, 0.23], [out + 1.35, 2.35, 1.5, 0.21]]); K.chair(out - 1.25, 2.2, 0.1, TEAL, shade(TEAL, 0.7)); K.chair(out - 2.05, 2.25, -0.06, RUST, shade(RUST, 0.72)); K.table(out - 1.65, 2.55); { const p = W(2.6, 0, 4.4); K.firewood(p.x, p.z, yaw + 0.3); } K.parkStones();

  /* The timber bridge over the river. */
  { const s = Math.sin(BRIDGE.yaw), c = Math.cos(BRIDGE.yaw), L = BRIDGE.long, H = BRIDGE.wide, P = (u: number, v: number, y: number) => V(BRIDGE.x + s * u + c * v, BRIDGE.y + y, BRIDGE.z + c * u - s * v), block = (wd: number, h: number, dp: number, col: Look, u: number, v: number, y: number, t = 0) => { const p = P(u, v, y); add(new THREE.BoxGeometry(wd, h, dp), col, K.at(p.x, p.y, p.z, BRIDGE.yaw, 0, t)); };
    for (let u = -L; u < L - 0.05; u += 0.27) { const wet = r(); block(H * 2 + 0.16 * r(), 0.09, 0.255, shade(PLANK, 0.62 + 0.55 * wet), u + 0.135, (r() - 0.5) * 0.06, -0.047); } for (const v of [-0.98, 0.98]) for (let u = -L; u < L - 0.1; u += 2.4) block(0.42, 0.045, Math.min(2.37, L - u), worn(PLANK), u + Math.min(2.37, L - u) / 2, v, 0.012); // running boards
    for (const v of [-1.8, -0.6, 0.6, 1.8]) K.bar(P(-L - 0.3, v, -0.30), P(L + 0.3, v, -0.30), 0.20, 0.19, shade(BARK, 1.35), 10);
    const n = 6; for (const v of [-1, 1]) { for (let i = 0; i <= n; i++) { const u = -L + 0.15 + (2 * L - 0.3) * i / n; K.bar(P(u, v * (H - 0.04), -0.55), P(u, v * (H - 0.04), 1.06), 0.085, 0.078, shade(BARK, 1.7), 8); K.bar(P(u, v * (H + 0.62), -0.32), P(u, v * H, 0.62), 0.045, 0.045, WOOD, 6); } for (const y of [0.98, 0.55]) K.bar(P(-L - 0.1, v * (H - 0.04), y), P(L + 0.1, v * (H - 0.04), y), y > 0.9 ? 0.072 : 0.055, y > 0.9 ? 0.068 : 0.055, shade(WOOD, 1.05), 8); block(0.16, 0.14, 2 * L, shade(WOOD, 0.8), 0, v * (H - 0.16), 0.07); const q = P(0, v * (H - 0.04), 0.5); solids.push({ x: q.x, y: q.y, z: q.z, hx: 0.11, hy: 0.62, hz: L, yaw: BRIDGE.yaw }); }
    for (const e of [-1, 1]) { for (let k = 0; k < 4; k++) K.bar(P(e * (L - 0.45), -H - 0.5, -0.62 - k * 0.38), P(e * (L - 0.45), H + 0.5, -0.62 - k * 0.38), 0.21, 0.20, shade(BARK, 1.2 + 0.3 * r()), 9); for (const v of [-1.5, 1.5]) K.bar(P(e * (L - 3.2), v * 1.25, -3.6), P(e * (L - 3.2), v, -0.35), 0.17, 0.15, shade(BARK, 1.3), 9); K.bar(P(e * (L - 3.2), -2.1, -0.62), P(e * (L - 3.2), 2.1, -0.62), 0.15, 0.15, shade(BARK, 1.3), 8); const p = P(e * (L - 0.15), H - 0.04, 1.06); K.lantern(p.x, p.y, p.z, 1.1); }
    solids.push({ x: BRIDGE.x, y: BRIDGE.y - 0.4, z: BRIDGE.z, hx: H, hy: 0.4, hz: L, yaw: BRIDGE.yaw }); }
  const perch = W(LX - 0.3, LY + 0.99, LZ + RR - 0.09), plan = W(0.4, 1.9, 1.9); K.plume(W(2.85, 3.7, -1.5), 0, 0, 40, 0);
  return { ...K.finish(plan, false), perch: { x: perch.x, y: perch.y, z: perch.z, yaw }, lights: [{ x: EMBERS.x, z: EMBERS.z }, { x: OAK.x, z: OAK.z }, { x: LOOKOUT.x, z: LOOKOUT.z }] };
}
