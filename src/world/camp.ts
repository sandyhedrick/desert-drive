import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng } from './noise';
import { shared } from './shared';
import { groundAt } from './terrain';

/** A level patch behind the beach, in the afternoon shade of the palms at x 56-62. */
export const FIRE = { x: 70, z: 26 }, TENT = { x: 72.9, z: 31.0, r: 2.3 };
export const CAMP = { x: 70.8, z: 28, r: 6.2 };
/** Where to park for the best view of the camp; `yaw` points the nose at the fire. */
export const PARK = { x: 66, z: 31.3, yaw: 2.5 };
/** Fixed obstacle for the car. A box, or an upright cylinder when `r` is set. */
export interface Solid { x: number; y: number; z: number; hx: number; hy: number; hz: number; yaw: number; r?: number }

type RGB = [number, number, number];
const WOOD: RGB = [0.27, 0.17, 0.095], BARK: RGB = [0.16, 0.105, 0.065], CUT: RGB = [0.52, 0.36, 0.20], CHAR: RGB = [0.022, 0.018, 0.016], CREAM: RGB = [0.66, 0.55, 0.40], RUST: RGB = [0.42, 0.125, 0.055], ROPE: RGB = [0.45, 0.36, 0.24], TEAL: RGB = [0.055, 0.20, 0.20], MUSTARD: RGB = [0.52, 0.29, 0.06], STEEL: RGB = [0.10, 0.11, 0.115];
const UP = new THREE.Vector3(0, 1, 0);

export function buildCamp(stone: THREE.BufferGeometry[]) {
  const group = new THREE.Group(), solids: Solid[] = [], parts: THREE.BufferGeometry[] = [], r = rng(2024);
  const fy = groundAt(FIRE.x, FIRE.z), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), ONE = new THREE.Vector3(1, 1, 1);

  /** Every solid thing is baked into one mesh. `glow` is light given off, `sway` how far the wind moves it. `kind`: 0 always glows, LAMP only from sunset to sunrise, EMBER pulses. */
  const LAMP = 1, EMBER = 2;
  const add = (g0: THREE.BufferGeometry, col: RGB | ((x: number, y: number, z: number, i: number) => RGB), m?: THREE.Matrix4, glow?: RGB | ((x: number, y: number, z: number) => RGB), sway?: (x: number, y: number, z: number) => number, kind = 0) => {
    const g = g0.index ? g0.toNonIndexed() : g0; for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    const p = g.attributes.position, n = p.count, C = new Float32Array(n * 3), G = new Float32Array(n * 4).fill(kind), W = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const a = p.getX(i), b = p.getY(i), c = p.getZ(i); C.set(typeof col === 'function' ? col(a, b, c, i) : col, i * 3);
      G.set(!glow ? [0, 0, 0] : typeof glow === 'function' ? glow(a, b, c) : glow, i * 4); if (sway) W[i] = sway(a, b, c);
    }
    g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setAttribute('glow', new THREE.BufferAttribute(G, 4)); g.setAttribute('sway', new THREE.BufferAttribute(W, 1));
    if (m) g.applyMatrix4(m); parts.push(g);
  };
  const at = (x: number, y: number, z: number, yaw = 0, tiltX = 0, tiltZ = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(tiltX, yaw, tiltZ, 'YXZ')), ONE);
  /** A round bar between two points. */
  const bar = (a: THREE.Vector3, b: THREE.Vector3, r0: number, r1: number, col: Parameters<typeof add>[1], sides = 7, glow?: Parameters<typeof add>[3], kind = 0) => {
    const d = b.clone().sub(a), L = d.length(); add(new THREE.CylinderGeometry(r1, r0, L, sides, 1), col, M.compose(a.clone().lerp(b, 0.5), Q.setFromUnitVectors(UP, d.divideScalar(L)), ONE), glow, undefined, kind);
  };
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

  const mug = (x: number, y: number, z: number, c: RGB) => { add(new THREE.CylinderGeometry(0.044, 0.039, 0.085, 14, 1, true), c, at(x, y + 0.043, z)); add(new THREE.CylinderGeometry(0.038, 0.038, 0.004, 12), [0.05, 0.02, 0.01], at(x, y + 0.068, z)); add(new THREE.TorusGeometry(0.026, 0.006, 5, 10, Math.PI).rotateZ(-Math.PI / 2), c, at(x + 0.041, y + 0.043, z)); };
  const lantern = (x: number, y: number, z: number, k = 1) => {
    const m = at(x, y, z).scale(V(k, k, k)); add(new THREE.CylinderGeometry(0.085, 0.095, 0.06, 14).translate(0, 0.03, 0), STEEL, m); add(new THREE.CylinderGeometry(0.058, 0.066, 0.16, 12).translate(0, 0.14, 0), [0.5, 0.42, 0.30], m, (_x, Y) => { const g = Y < 0.1 ? 1 : 0.45; return [3.0 * g, 1.25 * g, 0.28 * g]; }, undefined, LAMP);
    add(new THREE.ConeGeometry(0.085, 0.07, 14).translate(0, 0.255, 0), STEEL, m); for (let i = 0; i < 4; i++) { const a = i * 1.571 + 0.4; add(new THREE.CylinderGeometry(0.005, 0.005, 0.18, 4).translate(Math.cos(a) * 0.075, 0.14, Math.sin(a) * 0.075), STEEL, m); } add(new THREE.TorusGeometry(0.06, 0.005, 4, 12, Math.PI).translate(0, 0.27, 0), STEEL, m);
  };

  // Fire pit: a ring of stones, charred logs leaning together, embers underneath.
  for (let i = 0; i < 12; i++) {
    const a = i * 0.5236 + (r() - 0.5) * 0.14, d = 0.72 + (r() - 0.5) * 0.07, s = 0.17 + r() * 0.06, x = FIRE.x + Math.cos(a) * d, z = FIRE.z + Math.sin(a) * d, src = stone[i % stone.length] , sh = 0.42 + r() * 0.2;
    const inner = src.index ? src.toNonIndexed() : src.clone(), cc = inner.attributes.color;
    add(inner, (_x, _y, _z, k) => { const g = (cc.getX(k) + cc.getY(k) + cc.getZ(k)) / 3; return [(g * 0.6 + cc.getX(k) * 0.4) * sh * 1.6, (g * 0.6 + cc.getY(k) * 0.4) * sh * 1.6, (g * 0.6 + cc.getZ(k) * 0.4) * sh * 1.7]; }, M.compose(V(x, groundAt(x, z) + s * 0.35, z), Q.setFromAxisAngle(UP, r() * 6.283), V(s, s * 0.95, s * 0.85)));
  }
  for (let i = 0; i < 6; i++) {
    const a = i * 1.047 + r() * 0.4, d = 0.42, A = V(FIRE.x + Math.cos(a) * d, fy + 0.03, FIRE.z + Math.sin(a) * d), B = V(FIRE.x - Math.cos(a) * 0.06, fy + 0.50 + r() * 0.1, FIRE.z - Math.sin(a) * 0.06);
    bar(A, B, 0.058, 0.045, (_x, y) => (y < -0.1 ? BARK : CHAR), 7, (_x, y) => (y > 0.05 ? [2.4, 0.42, 0.04] : [0, 0, 0]), EMBER);
  }
  for (let i = 0; i < 46; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * 0.46, s = 0.028 + r() * 0.04, h = r(); add(new THREE.IcosahedronGeometry(s, 0), CHAR, at(FIRE.x + Math.cos(a) * d, fy + 0.045, FIRE.z + Math.sin(a) * d, r() * 6), [4.2 * h, 0.80 * h * h, 0.06 * h], undefined, EMBER); }
  solids.push({ x: FIRE.x, y: fy + 0.25, z: FIRE.z, hx: 0, hy: 0.6, hz: 0, yaw: 0, r: 0.98 });

  // An iron tripod over the flames, with the kettle hung from it.
  const pot = V(FIRE.x, fy + 1.10, FIRE.z), apex = V(FIRE.x, fy + 1.98, FIRE.z), IRON: RGB = [0.035, 0.033, 0.032];
  for (let i = 0; i < 3; i++) { const a = 0.75 + i * 2.0944, x = FIRE.x + Math.cos(a) * 0.98, z = FIRE.z + Math.sin(a) * 0.98; bar(V(x, groundAt(x, z) - 0.06, z), V(apex.x - Math.cos(a) * 0.07, apex.y + 0.12, apex.z - Math.sin(a) * 0.07), 0.017, 0.013, IRON, 6); }
  add(new THREE.TorusGeometry(0.035, 0.012, 5, 10).rotateX(Math.PI / 2), IRON, at(apex.x, apex.y, apex.z));
  for (let y = pot.y + 0.27, i = 0; y < apex.y; y += 0.043, i++) add(new THREE.TorusGeometry(0.021, 0.005, 4, 8).scale(0.7, 1.3, 1), IRON, at(pot.x, y, pot.z, i % 2 ? 0 : Math.PI / 2));
  const lathe = (pts: number[][], sides = 20) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), sides);
  add(lathe([[0, -0.10], [0.115, -0.10], [0.142, -0.07], [0.148, -0.02], [0.130, 0.045], [0.088, 0.085], [0.070, 0.092], [0.066, 0.104], [0.030, 0.118], [0.012, 0.120], [0.018, 0.138], [0.010, 0.150], [0, 0.151]]), (_x, y) => (y < -0.065 ? [0.004, 0.004, 0.004] : y < 0 ? [0.018, 0.018, 0.018] : [0.05, 0.085, 0.085]), at(pot.x, pot.y, pot.z));
  bar(V(pot.x - 0.12, pot.y - 0.02, pot.z), V(pot.x - 0.205, pot.y + 0.075, pot.z), 0.028, 0.014, IRON, 8); add(new THREE.TorusGeometry(0.115, 0.007, 5, 18, Math.PI).scale(1, 1.55, 1), IRON, at(pot.x, pot.y + 0.075, pot.z));

  // Two sawn logs to sit on, drawn up to the fire.
  for (const [a, d, L, R] of [[3.35, 1.95, 1.75, 0.21], [4.95, 2.05, 1.55, 0.19]] as number[][]) {
    const x = FIRE.x + Math.cos(a) * d, z = FIRE.z + Math.sin(a) * d, tx = -Math.sin(a), tz = Math.cos(a), h = L / 2, y0 = groundAt(x - tx * h, z - tz * h) + R * 0.78, y1 = groundAt(x + tx * h, z + tz * h) + R * 0.78, A = V(x - tx * h, y0, z - tz * h), B = V(x + tx * h, y1, z + tz * h);
    const bark = (an: number, y: number) => Math.min(1, Math.abs(Math.sin(an * 8 + 0.9 * Math.sin(y * 5.3 + an * 2) + 0.5 * Math.sin(y * 13 + a))) * 1.5) * (1 - 0.7 * Math.pow(Math.abs(Math.sin(y * 9 + 1.7 * Math.sin(an * 4) + 0.8 * Math.sin(an * 9))), 14)); // plates between furrows
    const girth = (an: number, Y: number) => 0.95 + 0.05 * Math.sin(an * 3 + Y * 2) + 0.085 * bark(an, Y) + 0.16 * Math.exp(-((Math.cos(an - a) - 1) ** 2 * 30 + (Y - 0.3) ** 2 * 90));
    const g = new THREE.CylinderGeometry(R * 0.93, R, L, 80, 44, true), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const k = girth(Math.atan2(p.getZ(i), p.getX(i)), p.getY(i)); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); } g.computeVertexNormals();
    const m = new THREE.Matrix4().compose(A.clone().lerp(B, 0.5), new THREE.Quaternion().setFromUnitVectors(UP, B.clone().sub(A).normalize()), ONE);
    add(g, (X, Y, Z) => { const k = 0.35 + 0.85 * bark(Math.atan2(Z, X), Y); return [BARK[0] * k * 1.25, BARK[1] * k * 1.25, BARK[2] * k * 1.25]; }, m);
    for (const s of [-1, 1]) { // the sawn end follows the bark, with growth rings
      const e = new THREE.RingGeometry(0.0001, 1, 80, 14).rotateX(-s * Math.PI / 2), q = e.attributes.position, w = s > 0 ? R * 0.93 : R;
      for (let i = 0; i < q.count; i++) { const k = girth(Math.atan2(q.getZ(i), q.getX(i)), s * L / 2) * w; q.setXYZ(i, q.getX(i) * k, s * L / 2, q.getZ(i) * k); }
      add(e, (X, _y, Z) => { const d = Math.hypot(X, Z) / w, k = d > 0.94 ? 0.35 : 0.72 + 0.28 * Math.cos(d * 40 + Math.sin(Math.atan2(Z, X) * 3)); return [CUT[0] * k, CUT[1] * k, CUT[2] * k]; }, m);
    }
    solids.push({ x, y: (y0 + y1) / 2, z, hx: h, hy: R * 1.3, hz: R, yaw: Math.atan2(-tz, tx) });
  }

  // Two folding canvas chairs facing the fire, with a small table between them.
  const chair = (a: number, d: number, turn: number, A: RGB, B: RGB) => {
    const x = FIRE.x + Math.cos(a) * d, z = FIRE.z + Math.sin(a) * d, y = groundAt(x, z), yaw = Math.atan2(-Math.cos(a), -Math.sin(a)) + turn, m = at(x, y, z, yaw), P = (X: number, Y: number, Z: number) => V(X, Y, Z).applyMatrix4(m);
    for (const s of [-1, 1]) { bar(P(s * 0.29, -0.04, 0.32), P(s * 0.29, 0.93, -0.43), 0.017, 0.017, WOOD, 7); bar(P(s * 0.255, -0.04, -0.40), P(s * 0.255, 0.45, 0.30), 0.017, 0.017, WOOD, 7); }
    for (const [Y, Z] of [[0.45, 0.30], [0.91, -0.42], [0.10, 0.22], [0.07, -0.25]]) bar(P(-0.31, Y, Z), P(0.31, Y, Z), 0.015, 0.015, WOOD, 7);
    const g = new THREE.PlaneGeometry(0.47, 1, 14, 22), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const X = p.getX(i), f = 0.5 - p.getY(i), dip = 4 * f * (1 - f) * (1 + 0.35 * (0.5 - f)); p.setXYZ(i, X * (1 - 0.05 * dip), 0.465 + 0.46 * f - (0.30 - 0.45 * X * X) * dip, 0.30 - 0.73 * f - 0.05 * dip); }
    g.computeVertexNormals(); add(g, (_x, _y, _z, i) => (Math.floor(((Math.floor(i / 6) % 14) + 1) / 2) % 2 ? A : B), m); solids.push({ x, y: y + 0.42, z, hx: 0.32, hy: 0.42, hz: 0.40, yaw });
  };
  chair(-0.66, 2.12, 0.10, CREAM, TEAL); chair(-0.06, 2.12, -0.12, CREAM, RUST);
  { const x = FIRE.x + Math.cos(-0.36) * 2.42, z = FIRE.z + Math.sin(-0.36) * 2.42, y = groundAt(x, z), h = 0.37;
    add(new THREE.CylinderGeometry(0.235, 0.225, 0.045, 24), (X, _y, Z) => { const q = Math.hypot(X, Z); return q > 0.22 ? BARK : CUT; }, at(x, y + h, z)); for (const q of [0.185, 0.13, 0.07]) add(new THREE.RingGeometry(q - 0.004, q, 24).rotateX(-Math.PI / 2), [0.34, 0.22, 0.12], at(x, y + h + 0.0235, z));
    for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.4; bar(V(x + Math.cos(a) * 0.21, y - 0.05, z + Math.sin(a) * 0.21), V(x + Math.cos(a) * 0.12, y + h, z + Math.sin(a) * 0.12), 0.018, 0.022, WOOD, 7); }
    mug(x - 0.09, y + h + 0.022, z + 0.08, [0.62, 0.60, 0.55]); mug(x + 0.02, y + h + 0.022, z - 0.12, TEAL); lantern(x + 0.08, y + h + 0.022, z + 0.04, 0.8); solids.push({ x, y: y + 0.2, z, hx: 0, hy: 0.22, hz: 0, yaw: 0, r: 0.24 }); }

  // Bell tent: twelve canvas panels hung from a pole, door tied open towards the fire.
  const ty = groundAt(TENT.x, TENT.z), door = Math.atan2(FIRE.z - TENT.z, FIRE.x - TENT.x), H = 3.05, WALL = 0.72, SEG = 72;
  const half = (f: number) => (f <= 0 ? 0.33 : 0.33 * Math.max(0, 1 - f / 0.62)); // half-angle of the opening, closing part-way up the roof
  const prof = (f: number, a: number): [number, number] => { // f: -1 ground .. 0 eave .. 1 peak
    if (f <= 0) return [TENT.r + 0.07 * -f, WALL + f * (WALL + 0.45)];
    const rib = Math.abs(Math.sin(a * 6)); return [Math.max(0.05, TENT.r * Math.pow(1 - f, 1.10) * (1 - 0.055 * rib * Math.sin(Math.PI * f))), WALL + (H - WALL) * f - 0.10 * rib * Math.sin(Math.PI * Math.min(1, f * 1.1))];
  };
  const F = [-1, -0.5, 0, 0.08, 0.17, 0.27, 0.38, 0.5, 0.62, 0.74, 0.86, 1], P: number[] = [], IX: number[] = [];
  F.forEach((f, j) => { for (let i = 0; i <= SEG; i++) { const w = half(f), a = door + w + (i / SEG) * (6.28318 - 2 * w), [R, y] = prof(f, a); P.push(Math.cos(a) * R, y, Math.sin(a) * R); if (j && i) { const q = j * (SEG + 1) + i, o = q - SEG - 1; IX.push(o - 1, q - 1, o, o, q - 1, q); } } });
  const shell = new THREE.BufferGeometry(); shell.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); shell.setIndex(IX); shell.computeVertexNormals();
  add(shell, (x, y, z) => { const a = Math.atan2(z, x), seam = 1 - 0.16 * Math.pow(Math.abs(Math.cos(a * 6)), 14), low = y < WALL - 0.02 ? 0.80 : 1; return [CREAM[0] * seam * low, CREAM[1] * seam * low, CREAM[2] * seam * low]; }, at(TENT.x, ty, TENT.z), (_x, y) => { const k = 0.05 + 0.50 * Math.exp(-(((y - 1.45) / 0.80) ** 2)); return [k, k * 0.40, k * 0.09]; }, undefined, LAMP);
  // Scalloped rust valance round the eave, and a matching cap.
  const vp: number[] = [], vi: number[] = []; for (let i = 0; i <= 144; i++) { const w = 0.33, a = door + w + (i / 144) * (6.28318 - 2 * w), drop = 0.13 + 0.09 * Math.abs(Math.sin(i / 144 * Math.PI * 24)); for (const [R, y] of [[TENT.r * 0.955, WALL + 0.10], [TENT.r + 0.05, WALL + 0.005], [TENT.r + 0.09, WALL - drop]]) vp.push(Math.cos(a) * R, y, Math.sin(a) * R); if (i) { const q = i * 3; for (const k of [0, 1]) vi.push(q - 3 + k, q + k, q - 2 + k, q + k, q + 1 + k, q - 2 + k); } }
  const val = new THREE.BufferGeometry(); val.setAttribute('position', new THREE.Float32BufferAttribute(vp, 3)); val.setIndex(vi); val.computeVertexNormals(); add(val, RUST, at(TENT.x, ty, TENT.z));
  add(new THREE.ConeGeometry(0.34, 0.5, 12, 1, true), RUST, at(TENT.x, ty + H - 0.14, TENT.z)); add(new THREE.SphereGeometry(0.06, 8, 6), WOOD, at(TENT.x, ty + H + 0.14, TENT.z));
  add(new THREE.CylinderGeometry(0.035, 0.035, H, 8), WOOD, at(TENT.x, ty + H / 2 - 0.05, TENT.z));
  for (const s of [-1, 1]) { const w = (f: number) => { const a = door + s * half(f), [R, y] = prof(f, a); return V(TENT.x + Math.cos(a) * (R + 0.04), ty + y, TENT.z + Math.sin(a) * (R + 0.04)); }; bar(w(-0.6), w(0), 0.10, 0.085, CREAM, 8); bar(w(0), w(0.5), 0.085, 0.04, CREAM, 8); add(new THREE.SphereGeometry(0.088, 10, 8), CREAM, at(w(0).x, w(0).y, w(0).z)); }
  for (let i = 0; i < 12; i++) { // guy ropes and pegs
    const a = i * 0.5236 + 0.2618; if (Math.abs(Math.atan2(Math.sin(a - door), Math.cos(a - door))) < 0.45) continue;
    const c = Math.cos(a), s = Math.sin(a), x = TENT.x + c * 3.35, z = TENT.z + s * 3.35, g = groundAt(x, z); bar(V(TENT.x + c * TENT.r, ty + WALL + 0.05, TENT.z + s * TENT.r), V(x, g + 0.05, z), 0.013, 0.013, ROPE, 4); bar(V(x + c * 0.05, g - 0.05, z + s * 0.05), V(x - c * 0.02, g + 0.13, z - s * 0.02), 0.02, 0.02, WOOD, 5);
  }
  solids.push({ x: TENT.x, y: ty + 1, z: TENT.z, hx: 0, hy: 1.3, hz: 0, yaw: 0, r: TENT.r + 0.05 });

  /** A cloth laid on the sand, following the ground. */
  const dx = Math.cos(door), dz = Math.sin(door);
  const rug = (cx: number, cz: number, w: number, l: number, yaw: number, col: (u: number, v: number) => RGB, glow?: Parameters<typeof add>[3], round = false) => {
    const g = new THREE.PlaneGeometry(w, l, 20, 28).rotateX(-Math.PI / 2), p = g.attributes.position, c = Math.cos(yaw), s = Math.sin(yaw), uv: [number, number][] = [];
    for (let i = 0; i < p.count; i++) { const U = p.getX(i), W = p.getZ(i), u = round ? U * Math.sqrt(1 - 2 * (W / l) ** 2) : U, v = round ? W * Math.sqrt(1 - 2 * (U / w) ** 2) : W, x = cx + u * c + v * s, z = cz - u * s + v * c; uv.push([u / w + 0.5, v / l + 0.5]); p.setXYZ(i, x, groundAt(x, z) + (round ? 0.035 : 0.065 + 0.012 * Math.sin(u * 5 + v * 3)), z); }
    g.computeVertexNormals(); const ix = g.index!.array; add(g, (_x, _y, _z, i) => { const t = Math.floor(i / 6) * 6; let U = 0, W = 0; for (let k = 0; k < 6; k++) { U += uv[ix[t + k]][0] / 6; W += uv[ix[t + k]][1] / 6; } return col(U, W); }, undefined, glow, undefined, LAMP);
  };
  const yaw = Math.atan2(dx, dz);
  rug(TENT.x + dx * 2.75, TENT.z + dz * 2.75, 1.5, 2.1, yaw, (u, v) => { const e = Math.min(v, 1 - v) * 28; return e < 1 ? CREAM : Math.floor(e) % 5 === 1 ? MUSTARD : Math.floor(e) % 5 === 3 ? TEAL : (Math.floor(u * 20) + Math.floor(e)) % 5 === 0 ? CREAM : RUST; });
  rug(TENT.x, TENT.z, TENT.r * 2, TENT.r * 2, yaw, (_u, v) => { const q = Math.floor(v * 28) % 7; return q === 3 ? CREAM : q === 5 ? MUSTARD : [0.30, 0.15, 0.08]; }, (x, _y, z) => { const k = 0.42 / (1 + 0.9 * ((x - TENT.x) ** 2 + (z - TENT.z) ** 2)); return [k, k * 0.46, k * 0.14]; }, true);
  // Inside, lit by a lantern hung on the pole: a low bed with pillows and a striped blanket.
  { const tent = at(TENT.x, ty, TENT.z, yaw), lampY = 1.62, inside = (g: THREE.BufferGeometry, col: RGB | ((x: number, y: number, z: number) => RGB), x = 0, y = 0, z = 0, a = 0, tx = 0) => {
      g.applyMatrix4(at(x, y, z, a, tx)); const c = (X: number, Y: number, Z: number) => (typeof col === 'function' ? col(X, Y, Z) : col); add(g, c, tent, (X, Y, Z) => { const q = c(X, Y, Z), k = 2.6 / (1 + 0.9 * (X * X + (Y - lampY) ** 2 + Z * Z)); return [q[0] * k, q[1] * k * 0.60, q[2] * k * 0.28]; }, undefined, LAMP); };
    const soft = (w: number, h: number, l: number, e = 0.35, n = 28) => { const g = new THREE.SphereGeometry(1, n, 16), p = g.attributes.position, q = (v: number, k: number) => Math.sign(v) * Math.pow(Math.abs(v), k); for (let i = 0; i < p.count; i++) p.setXYZ(i, q(p.getX(i), e) * w / 2, q(p.getY(i), 0.6) * h / 2, q(p.getZ(i), e) * l / 2); g.computeVertexNormals(); return g; };
    const bx = -0.42, bz = -0.30, LINEN: RGB = [0.62, 0.56, 0.46]; inside(new THREE.BoxGeometry(1.22, 0.13, 1.95), WOOD, bx, 0.12, bz); inside(soft(1.2, 0.26, 1.92, 0.2), LINEN, bx, 0.27, bz);
    for (const [x, c, a] of [[-0.29, LINEN, 0.1], [0.29, MUSTARD, -0.12]] as [number, RGB, number][]) inside(soft(0.50, 0.20, 0.36, 0.45, 20), c, bx + x, 0.47, bz - 0.70, a, 0.35);
    const quilt = new THREE.PlaneGeometry(1.72, 1.50, 34, 46).rotateX(-Math.PI / 2), p = quilt.attributes.position; for (let i = 0; i < p.count; i++) { const X = p.getX(i), Z = p.getZ(i), o = Math.max(0, Math.abs(X) - 0.62), e = Math.max(0, Z - 0.57); p.setXYZ(i, X - Math.sign(X) * o * 0.9, 0.425 + 0.014 * Math.sin(X * 9 + Z * 4) + 0.010 * Math.sin(Z * 13 - X * 5) - o * 1.4 - e * 1.6, Z - e * 0.9); }
    quilt.computeVertexNormals(); inside(quilt, (_x, _y, Z) => { const b = ((Z % 0.32) + 0.32) % 0.32; return b < 0.08 ? CREAM : b < 0.13 ? TEAL : RUST; }, bx, 0, bz + 0.42);
    inside(new THREE.BoxGeometry(0.36, 0.34, 0.36), CUT, 0.62, 0.17, -0.75); for (const [w, h, c, a] of [[0.24, 0.36, TEAL, 0.2], [0.21, 0.395, RUST, -0.15], [0.19, 0.425, CREAM, 0.35]] as [number, number, RGB, number][]) inside(new THREE.BoxGeometry(w * 0.75, 0.033, w), c, 0.62, h, -0.75, a); // a few books on a box
    lantern(TENT.x + dx * 0.14, ty + lampY - 0.17, TENT.z + dz * 0.14, 1.05); }
  const cushion = (x: number, z: number, s: number, c: RGB, a: number) => { const g = new THREE.SphereGeometry(1, 16, 10), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const q = (n: number) => Math.sign(n) * Math.pow(Math.abs(n), 0.45); p.setXYZ(i, q(p.getX(i)) * s, p.getY(i) * s * 0.42, q(p.getZ(i)) * s); } g.computeVertexNormals(); add(g, c, at(x, groundAt(x, z) + s * 0.44, z, a, 0.08, 0.05)); };
  cushion(TENT.x + dx * 2.35 - dz * 0.38, TENT.z + dz * 2.35 + dx * 0.38, 0.25, MUSTARD, 0.4); cushion(TENT.x + dx * 2.5 + dz * 0.32, TENT.z + dz * 2.5 - dx * 0.32, 0.23, TEAL, 1.1);

  // Crate with an enamel mug, a lantern beside the door, and split firewood.
  const box = (x: number, z: number, w: number, h: number, d: number, a: number) => { const y = groundAt(x, z); for (let k = 0; k < 3; k++) add(new THREE.BoxGeometry(w, h * 0.27, d), (_x, _y, _z) => { const s = 0.9 + 0.12 * k; return [CUT[0] * s, CUT[1] * s, CUT[2] * s]; }, at(x, y + h * (0.17 + 0.33 * k), z, a)); add(new THREE.BoxGeometry(w * 0.95, h * 0.94, d * 0.95), BARK, at(x, y + h * 0.5, z, a)); solids.push({ x, y: y + h / 2, z, hx: w / 2, hy: h / 2, hz: d / 2, yaw: a }); return y + h; };
  const kx = FIRE.x - 0.9, kz = FIRE.z + 2.9, top = box(kx, kz, 0.72, 0.42, 0.48, 0.5);
  mug(kx - 0.20, top, kz + 0.04, [0.62, 0.60, 0.55]); add(lathe([[0, 0], [0.12, 0], [0.13, 0.02], [0.13, 0.13], [0.137, 0.135]]), TEAL, at(kx + 0.10, top, kz)); add(lathe([[0.137, 0.135], [0.09, 0.155], [0.015, 0.165], [0.02, 0.185], [0, 0.187]]), TEAL, at(kx + 0.10, top, kz));
  { const x = TENT.x + dx * 2.35 + dz * 1.05, z = TENT.z + dz * 2.35 - dx * 1.05; lantern(x, groundAt(x, z), z); }
  { const wx = FIRE.x + 2.6, wz = FIRE.z + 0.9, a = 0.55, c = Math.cos(a), s = Math.sin(a), y = groundAt(wx, wz); for (let row = 0; row < 3; row++) for (let i = 0; i < 5 - row; i++) { const o = (i - (4 - row) / 2) * 0.185, L = 0.27 + r() * 0.04, x = wx + c * o, z = wz - s * o, h = y + 0.08 + row * 0.155; bar(V(x - s * L, h, z - c * L), V(x + s * L, h, z + c * L), 0.085, 0.08, (_x, Y) => (Math.abs(Y) > L - 0.01 ? CUT : BARK), 7); } solids.push({ x: wx, y: y + 0.25, z: wz, hx: 0.47, hy: 0.28, hz: 0.32, yaw: a }); }

  // The parking place: a row of pale stones down each side, with a lantern at the front corners.
  { const c = Math.cos(PARK.yaw), d = Math.sin(PARK.yaw), spot = (a: number, b: number) => [PARK.x + c * a + d * b, PARK.z - d * a + c * b];
    for (const s of [-1, 1]) {
      for (let i = 0; i < 7; i++) { const [x, z] = spot(s * (1.72 + (r() - 0.5) * 0.08), -2.6 + i * 0.86 + (r() - 0.5) * 0.16), k = 0.10 + r() * 0.05, g = stone[i % stone.length].clone(); add(g, () => [0.50, 0.44, 0.36], new THREE.Matrix4().compose(V(x, groundAt(x, z) + k * 0.25, z), new THREE.Quaternion().setFromAxisAngle(UP, r() * 6.283), V(k * 1.2, k * 0.8, k))); }
      const [x, z] = spot(s * 1.78, 3.1); lantern(x, groundAt(x, z), z, 1.15);
    } }

  // Surfboard stood in the sand beside the tent.
  { const x = 76.3, z = 28.7, g = new THREE.SphereGeometry(1, 28, 28), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const Y = p.getY(i); p.setXYZ(i, p.getX(i) * 0.27 * (1 + 0.12 * Y * (Y < 0 ? 1.4 : -1)), Y * 1.08, p.getZ(i) * 0.04 + 0.07 * Y * Y); } g.computeVertexNormals(); add(g, (X, Y) => (Math.abs(X) < 0.022 ? WOOD : Math.abs(Y - 0.42) < 0.09 ? RUST : Math.abs(Y - 0.20) < 0.06 ? MUSTARD : [0.60, 0.54, 0.42]), at(x, groundAt(x, z) + 0.82, z, 3.65, -0.16, 0.07)); solids.push({ x, y: groundAt(x, z) + 0.8, z, hx: 0.27, hy: 0.9, hz: 0.12, yaw: 3.65 }); }

  // Hammock slung between two palms.
  { const A = V(61.35, groundAt(61.6, 33.7) + 1.75, 33.4), B = V(58.15, groundAt(57.9, 28.8) + 1.75, 29.1), d = B.clone().sub(A), n = V(-d.z, 0, d.x).normalize(), g = new THREE.PlaneGeometry(1, 1, 14, 36), p = g.attributes.position, cols: RGB[] = [];
    for (let i = 0; i < p.count; i++) { const u = p.getX(i) * 2, f = p.getY(i) + 0.5, k = 0.2 + 0.6 * f, w = 0.62 * Math.pow(Math.sin(Math.PI * Math.min(1, Math.max(0, 0.03 + f * 0.94))), 0.55), q = A.clone().lerp(B, k).addScaledVector(n, u * w); q.y += -1.0 * 4 * k * (1 - k) + 0.28 * u * u * Math.sin(Math.PI * f); p.setXYZ(i, q.x, q.y, q.z); }
    g.computeVertexNormals(); const ix = g.index!.array; for (let i = 0; i < ix.length; i++) { const c = Math.floor(((Math.floor(i / 6) % 14) + 0.5) / 2); cols.push(c % 3 === 0 ? TEAL : c % 3 === 1 ? CREAM : RUST); } add(g, (_x, _y, _z, i) => cols[i]);
    for (const [E, k] of [[A, 0.2], [B, 0.8]] as [THREE.Vector3, number][]) { const m = A.clone().lerp(B, k); m.y -= 4 * k * (1 - k); for (const u of [-0.18, 0, 0.18]) bar(E, m.clone().addScaledVector(n, u), 0.012, 0.012, ROPE, 4); }
    const m = A.clone().lerp(B, 0.5); solids.push({ x: m.x, y: m.y - 0.9, z: m.z, hx: d.length() / 2 - 0.9, hy: 0.35, hz: 0.45, yaw: Math.atan2(-d.z, d.x) }); }

  // String lights: from palm to palm by way of three driftwood poles.
  const post = (x: number, z: number, h: number, lean = 0) => { const y = groundAt(x, z), t = V(x + lean, y + h, z); bar(V(x, y - 0.3, z), t, 0.06, 0.042, WOOD, 8); solids.push({ x, y: y + 1.5, z, hx: 0, hy: 1.8, hz: 0, yaw: 0, r: 0.09 }); return t.add(V(0, -0.08, 0)); };
  const line = [V(61.6, groundAt(61.6, 33.7) + 3.5, 33.6), post(64.8, 24.2, 3.4, -0.08), post(73.4, 21.8, 3.4, 0.05), post(77.9, 27.2, 3.4, 0.1), V(76.8, groundAt(76.8, 33.3) + 3.5, 33.2)];
  const bulb = lathe([[0.017, 0], [0.020, -0.018], [0.033, -0.045], [0.043, -0.073], [0.041, -0.096], [0.026, -0.114], [0, -0.121]], 14).toNonIndexed(), glass: THREE.BufferGeometry[] = []; bulb.deleteAttribute('uv');
  for (let k = 0; k + 1 < line.length; k++) {
    const A = line[k], B = line[k + 1], L = A.distanceTo(B), N = Math.max(8, Math.round(L / 0.85)), sag = L * 0.075, pt = (f: number) => { const q = A.clone().lerp(B, f); q.y -= sag * 4 * f * (1 - f); return q; };
    for (let i = 0; i < N; i++) {
      const a = pt(i / N), b = pt((i + 1) / N), W = (f: number) => 0.28 * Math.sin(Math.PI * f), base = W(i / N), end = W((i + 1) / N);
      const g = new THREE.CylinderGeometry(0.013, 0.013, a.distanceTo(b), 4, 1, true); add(g, [0.03, 0.025, 0.02], M.compose(a.clone().lerp(b, 0.5), Q.setFromUnitVectors(UP, b.clone().sub(a).normalize()), ONE), undefined, (_x, y) => (y > 0 ? end : base));
      if (i) { add(new THREE.CylinderGeometry(0.022, 0.026, 0.07, 6), STEEL, at(a.x, a.y - 0.04, a.z), undefined, () => base); add(new THREE.CylinderGeometry(0.007, 0.007, 0.042, 5), [0.10, 0.06, 0.03], at(a.x, a.y - 0.135, a.z), [9, 3.8, 0.8], () => base, LAMP);
        const g = bulb.clone().translate(a.x, a.y - 0.072, a.z); g.setAttribute('sway', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(base), 1)); glass.push(g); }
    }
  }

  const lit = { value: 0 };
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, side: THREE.DoubleSide });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = shared.uTime; sh.uniforms.uWind = shared.uWind; sh.uniforms.uNoise = shared.uNoise; sh.uniforms.uNight = shared.uNight; sh.uniforms.uLit = lit;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 glow; attribute float sway; varying vec4 vGlow; varying vec3 vP; uniform float uTime; uniform vec3 uWind;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow=glow; vP=position; transformed+=vec3(0.8,0.10,-0.6)*sway*(uWind.x*0.6+(0.25+uWind.x)*sin(uTime*1.9+dot(position.xz,vec2(0.35,0.25))));');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vGlow; varying vec3 vP; uniform sampler2D uNoise; uniform float uNight,uLit,uTime;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb*=0.80+0.42*texture2D(uNoise,(vP.xz+vec2(vP.y,-vP.y)*0.6)*0.21).g;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nfloat gl=vGlow.w<0.5?1.0:vGlow.w<1.5?uLit*(0.65+0.35*uNight):(0.7+0.5*uNight)*smoothstep(0.30,0.72,texture2D(uNoise,vP.xz*0.55+vec2(vP.y*0.4+uTime*0.021,uTime*0.013)).g)*1.7; totalEmissiveRadiance+=vGlow.rgb*gl;');
  };
  const mesh = new THREE.Mesh(mergeGeometries(parts)!, mat); mesh.castShadow = mesh.receiveShadow = true; group.add(mesh);
  // Clear glass round each filament: faint by day, filled with warm light once lit.
  const bulbGlass = new THREE.Mesh(mergeGeometries(glass)!, new THREE.ShaderMaterial({ uniforms: { uTime: shared.uTime, uWind: shared.uWind, uAmb: shared.uAmb, uSunCol: shared.uSunCol, uLit: lit }, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: 'attribute float sway; uniform float uTime; uniform vec3 uWind; varying vec3 n,e; void main(){ vec3 p=position+vec3(0.8,0.10,-0.6)*sway*(uWind.x*0.6+(0.25+uWind.x)*sin(uTime*1.9+dot(position.xz,vec2(0.35,0.25)))); vec4 v=viewMatrix*vec4(p,1.0); n=mat3(viewMatrix)*normal; e=-v.xyz; gl_Position=projectionMatrix*v; }',
    fragmentShader: 'uniform vec3 uAmb,uSunCol; uniform float uLit; varying vec3 n,e; void main(){ vec3 N=normalize(n), E=normalize(e); float f=abs(dot(N,E)), rim=pow(1.0-f,2.5), hot=pow(max(dot(reflect(-E,N),vec3(-0.4,0.75,0.53)),0.0),40.0); vec3 day=vec3(0.80,0.62,0.40)*uAmb*(0.10+0.5*rim)+uSunCol*0.12*hot; gl_FragColor=vec4(day+uLit*vec3(1.7,0.72,0.17)*(0.55+1.5*f*f*f),0.16+0.5*rim+0.25*uLit); }' })); bulbGlass.renderOrder = 3; group.add(bulbGlass);

  // Trodden, ash-stained sand around the pit.
  const disc = new THREE.PlaneGeometry(4, 4, 16, 16).rotateX(-Math.PI / 2), dp = disc.attributes.position; for (let i = 0; i < dp.count; i++) { const x = FIRE.x + dp.getX(i), z = FIRE.z + dp.getZ(i); dp.setXYZ(i, x, groundAt(x, z) + 0.02, z); }
  const ashMesh = new THREE.Mesh(disc, new THREE.ShaderMaterial({ uniforms: { uNoise: shared.uNoise, uAmb: shared.uAmb }, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    vertexShader: 'varying vec2 v,w; void main(){ v=uv*2.0-1.0; w=position.xz; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.0); }',
    fragmentShader: 'varying vec2 v,w; uniform sampler2D uNoise; uniform vec3 uAmb; void main(){ float r=length(v)*2.0, n=texture2D(uNoise,w*0.09).g; float a=0.97*smoothstep(0.80,0.55,r)+0.62*smoothstep(1.75,0.55,r+(n-0.45)*1.8); gl_FragColor=vec4(vec3(0.055,0.045,0.04)*max(uAmb,0.35),min(a,0.97)); }' })); ashMesh.renderOrder = 1; group.add(ashMesh);

  // A soft outline on the sand that shows the way in, and fades once the car is parked.
  const bay = { value: 0 }, mark = new THREE.PlaneGeometry(4.2, 7.2, 12, 20).rotateX(-Math.PI / 2).rotateY(PARK.yaw), mp = mark.attributes.position; for (let i = 0; i < mp.count; i++) { const x = PARK.x + mp.getX(i), z = PARK.z + mp.getZ(i); mp.setXYZ(i, x, groundAt(x, z) + 0.03, z); }
  const markMesh = new THREE.Mesh(mark, new THREE.ShaderMaterial({ uniforms: { uBay: bay, uTime: shared.uTime, uNight: shared.uNight }, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
    vertexShader: 'varying vec2 v; void main(){ v=(uv-0.5)*vec2(4.2,7.2); gl_Position=projectionMatrix*viewMatrix*vec4(position,1.0); }',
    fragmentShader: 'varying vec2 v; uniform float uBay,uTime,uNight; void main(){ vec2 q=abs(v)-vec2(1.05,2.45); float d=length(max(q,0.0))+min(max(q.x,q.y),0.0)-0.35, line=smoothstep(0.045,0.015,abs(d)), glow=exp(-abs(d)*7.0)*0.28, run=0.75+0.25*sin(uTime*2.2+v.y*1.3); float a=(line*0.85+glow)*run*uBay; gl_FragColor=vec4(mix(vec3(1.9,1.35,0.80),vec3(1.0,0.62,0.30),uNight),a); }' })); markMesh.renderOrder = 2; group.add(markMesh);

  // Flames, sparks and smoke share one draw; all movement is worked out on the GPU.
  const FL = 60, SP = 26, SM = 64, ST = 14, q = new THREE.PlaneGeometry(1, 1), fg = new THREE.InstancedBufferGeometry(); fg.index = q.index; fg.setAttribute('position', q.attributes.position); fg.instanceCount = FL + SP + SM + ST;
  const flick = { value: 1 };
  const fire = new THREE.Mesh(fg, new THREE.ShaderMaterial({
    uniforms: { uTime: shared.uTime, uNoise: shared.uNoise, uSunCol: shared.uSunCol, uAmb: shared.uAmb, uNight: shared.uNight, uWind: shared.uWind, uFlick: flick, uAt: { value: V(FIRE.x, fy + 0.08, FIRE.z) } }, transparent: true, depthWrite: false,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: /* glsl */ `uniform vec3 uAt,uWind; uniform float uTime,uFlick; varying vec2 u; varying float vT,vS,vK;
float h1(float n){ return fract(sin(n*12.9898)*43758.5453); }
void main(){
  float n=float(gl_InstanceID)*0.731+1.0, a=h1(n), b=h1(n+31.7), c=h1(n+77.1); u=position.xy*2.0; vS=b;
  float gust=uWind.x+uWind.z; vec3 p=uAt; vec2 s; float rot=0.0;
  if(gl_InstanceID<${FL}){ vK=0.0; vT=fract(uTime*(1.15+0.7*b)+a); float r=0.30*sqrt(c), an=a*40.0;
    float H=(0.50+0.80*b*b)*(1.0-c*0.55)*uFlick; p+=vec3(cos(an)*r*(1.0-0.75*vT),0.05+H*vT*1.15,sin(an)*r*(1.0-0.75*vT));
    p.xz+=vec2(0.8,-0.6)*gust*0.75*vT*vT*H+0.07*vT*vec2(sin(uTime*7.0+n),cos(uTime*6.0+n*2.0)); s=vec2(0.30,0.70)*(1.0-0.60*vT)*(0.70+0.55*b); rot=(gust*0.35+0.12*sin(uTime*9.0+n))*vT; }
  else if(gl_InstanceID<${FL + SP}){ vK=1.0; vT=fract(uTime*(0.28+0.22*b)+a); float an=a*40.0; p+=vec3(cos(an)*0.16,0.3+vT*(1.6+2.6*c),sin(an)*0.16);
    p+=vec3(sin(uTime*2.6+n*3.0),0.0,cos(uTime*2.2+n*5.0))*0.30*vT; p.xz+=vec2(0.8,-0.6)*vT*vT*(0.5+3.2*gust); s=vec2(0.030+0.018*c); }
  else if(gl_InstanceID>=${FL + SP + SM}){ vK=3.0; vT=fract(uTime*(0.30+0.08*b)+a); p+=vec3(${(-0.22).toFixed(2)},1.12+vT*0.75,0.0); p.xz+=vec2(0.8,-0.6)*vT*(0.10+1.6*gust)+vec2(-0.10*vT,0.0)+0.05*vT*vec2(sin(uTime*2.0+n*4.0),cos(uTime*1.7+n*3.0)); s=vec2(0.05+0.26*vT); rot=b*6.283+uTime*0.5*(b-0.5); }
  else { vK=2.0; vT=fract(uTime*(0.085+0.02*b)+float(gl_InstanceID)/${SM}.0); float an=a*40.0, H=0.9+vT*7.5*(1.0-0.35*gust);
    p+=vec3(cos(an)*0.12*(1.0+vT*4.0),H,sin(an)*0.12*(1.0+vT*4.0)); p.xz+=vec2(0.8,-0.6)*vT*(1.0+vT)*(1.1+4.2*gust); p.xz+=0.35*vT*vec2(sin(uTime*0.8+H*0.9),cos(uTime*0.7+H*0.8)); s=vec2(0.45+2.1*vT); rot=b*6.283+uTime*0.25*(b-0.5); }
  mat2 m=mat2(cos(rot),sin(rot),-sin(rot),cos(rot)); vec4 v=viewMatrix*vec4(p,1.0); v.xy+=m*(position.xy*s); if(vK<1.5) v.z+=0.15; gl_Position=projectionMatrix*v;
}`,
    fragmentShader: /* glsl */ `uniform sampler2D uNoise; uniform vec3 uSunCol,uAmb; uniform float uTime,uNight; varying vec2 u; varying float vT,vS,vK;
void main(){
  if(vK<0.5){ // a teardrop, eaten away by rising noise
    float y=u.y*0.5+0.5, x=u.x+0.30*y*sin(y*4.0-uTime*7.0+vS*40.0), w=mix(0.95,0.10,pow(y,0.8)), d=length(vec2(x/w,(y-0.34)*(y<0.34?2.9:1.50)));
    float n=texture2D(uNoise,vec2(x*0.035+vS*3.1,y*0.045-uTime*0.11+vS*7.7)).g*0.65+texture2D(uNoise,vec2(x*0.09+vS*5.7,y*0.10-uTime*0.21+vS*2.3)).g*0.35;
    float a=smoothstep(1.05,0.10,d+(n-0.40)*1.7+vT*0.30)*smoothstep(0.0,0.14,vT)*(1.0-vT*vT); if(a<0.004) discard;
    float heat=a*(1.0-0.75*vT)*(1.15-0.5*y); vec3 c=mix(vec3(2.6,0.42,0.03),vec3(4.6,1.75,0.26),smoothstep(0.08,0.45,heat)); c=mix(c,vec3(5.4,3.1,1.0),smoothstep(0.45,0.95,heat)); gl_FragColor=vec4(c*a*0.62,a*0.42); }
  else if(vK<1.5){ float a=smoothstep(1.0,0.2,length(u))*(1.0-vT); gl_FragColor=vec4(vec3(7.0,2.2,0.25)*a,a*0.5); }
  else if(vK>2.5){ float r=length(u); if(r>1.0) discard; float n=texture2D(uNoise,u*0.07+vS*vec2(5.3,3.7)).g, a=0.22*smoothstep(1.0,0.1,r+(n-0.42)*1.6)*smoothstep(0.0,0.15,vT)*pow(1.0-vT,1.5); gl_FragColor=vec4((vec3(0.75)*uAmb+uSunCol*0.12+vec3(0.55,0.24,0.08)*uNight)*a,a); }
  else { float r=length(u); if(r>1.0) discard; float n=texture2D(uNoise,u*0.06+vS*vec2(5.3,3.7)).g, a=0.30*smoothstep(1.0,0.1,r+(n-0.42)*2.0)*smoothstep(0.0,0.12,vT)*pow(1.0-vT,1.3);
    vec3 c=vec3(0.60,0.57,0.55)*(uSunCol*0.15*(0.7+0.6*n)+vec3(0.20,0.21,0.24)*uAmb+vec3(0.50,0.20,0.06)*uNight*pow(1.0-vT,4.0)); gl_FragColor=vec4(c*a,a); }
}`,
  })); fire.frustumCulled = false; fire.renderOrder = 4; group.add(fire);

  const light = new THREE.PointLight(new THREE.Color(1.0, 0.46, 0.15), 0, 13, 1.6); light.position.set(FIRE.x, fy + 0.78, FIRE.z); group.add(light);
  const bulbs = new THREE.PointLight(new THREE.Color(1.0, 0.62, 0.28), 0, 17, 1.3); bulbs.position.set(CAMP.x + 0.4, fy + 3.3, CAMP.z - 2.5); group.add(bulbs); // what the string lights give together
  /** `near`: 0 when the car is away or parked, 1 when it should be shown its place. */
  const update = (dt: number, near: number) => {
    bay.value = THREE.MathUtils.damp(bay.value, near, 3, dt); markMesh.visible = bay.value > 0.01;
    const t = shared.uTime.value, n = (k: number, o: number) => Math.sin(t * k + o + 1.7 * Math.sin(t * k * 0.37 + o)), f = 0.86 + 0.08 * n(5.3, 0) + 0.06 * n(9.7, 1.3) + 0.04 * n(17.3, 0.4), night = shared.uNight.value; flick.value = 0.75 + 0.35 * f;
    lit.value = 1 - THREE.MathUtils.smoothstep(shared.uAmb.value.g, 0.64, 0.80); // lamps come on as the sun gets low
    light.intensity = 17 * f * (1 + 0.5 * night); light.distance = 13 + 9 * night; light.position.set(FIRE.x + 0.09 * n(4.1, 2), fy + 0.78 + 0.06 * n(6.3, 5), FIRE.z + 0.09 * n(4.7, 4)); bulbs.intensity = lit.value * (1 + 4 * night);
  };
  update(0, 0);
  return { group, solids, update };
}
