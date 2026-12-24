import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng } from './noise';
import { shared } from './shared';
import { groundAt } from './terrain';

/** A level patch behind the beach, in the afternoon shade of the palms at x 56-62. */
export const FIRE = { x: 70, z: 26 }, TENT = { x: 72.9, z: 31.0, r: 2.3 };
export const CAMP = { x: 70.8, z: 28, r: 6.2 };
/** Fixed obstacle for the car. A box, or an upright cylinder when `r` is set. */
export interface Solid { x: number; y: number; z: number; hx: number; hy: number; hz: number; yaw: number; r?: number }

type RGB = [number, number, number];
const WOOD: RGB = [0.27, 0.17, 0.095], BARK: RGB = [0.16, 0.105, 0.065], CUT: RGB = [0.52, 0.36, 0.20], CHAR: RGB = [0.022, 0.018, 0.016], CREAM: RGB = [0.66, 0.55, 0.40], RUST: RGB = [0.42, 0.125, 0.055], ROPE: RGB = [0.45, 0.36, 0.24], TEAL: RGB = [0.055, 0.20, 0.20], MUSTARD: RGB = [0.52, 0.29, 0.06], STEEL: RGB = [0.10, 0.11, 0.115];
const UP = new THREE.Vector3(0, 1, 0);

export function buildCamp(stone: THREE.BufferGeometry[]) {
  const group = new THREE.Group(), solids: Solid[] = [], parts: THREE.BufferGeometry[] = [], r = rng(2024);
  const fy = groundAt(FIRE.x, FIRE.z), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), ONE = new THREE.Vector3(1, 1, 1);

  /** Every solid thing is baked into one mesh. `glow` is light given off, `sway` how far the wind moves it. */
  const add = (g0: THREE.BufferGeometry, col: RGB | ((x: number, y: number, z: number, i: number) => RGB), m?: THREE.Matrix4, glow?: RGB | ((x: number, y: number, z: number) => RGB), sway?: (x: number, y: number, z: number) => number) => {
    const g = g0.index ? g0.toNonIndexed() : g0; for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    const p = g.attributes.position, n = p.count, C = new Float32Array(n * 3), G = new Float32Array(n * 3), W = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const a = p.getX(i), b = p.getY(i), c = p.getZ(i); C.set(typeof col === 'function' ? col(a, b, c, i) : col, i * 3);
      if (glow) G.set(typeof glow === 'function' ? glow(a, b, c) : glow, i * 3); if (sway) W[i] = sway(a, b, c);
    }
    g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setAttribute('glow', new THREE.BufferAttribute(G, 3)); g.setAttribute('sway', new THREE.BufferAttribute(W, 1));
    if (m) g.applyMatrix4(m); parts.push(g);
  };
  const at = (x: number, y: number, z: number, yaw = 0, tiltX = 0, tiltZ = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(tiltX, yaw, tiltZ, 'YXZ')), ONE);
  /** A round bar between two points. */
  const bar = (a: THREE.Vector3, b: THREE.Vector3, r0: number, r1: number, col: Parameters<typeof add>[1], sides = 7, glow?: Parameters<typeof add>[3]) => {
    const d = b.clone().sub(a), L = d.length(); add(new THREE.CylinderGeometry(r1, r0, L, sides, 1), col, M.compose(a.clone().lerp(b, 0.5), Q.setFromUnitVectors(UP, d.divideScalar(L)), ONE), glow);
  };
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

  // Fire pit: a ring of stones, charred logs leaning together, embers underneath.
  for (let i = 0; i < 12; i++) {
    const a = i * 0.5236 + (r() - 0.5) * 0.14, d = 0.72 + (r() - 0.5) * 0.07, s = 0.17 + r() * 0.06, x = FIRE.x + Math.cos(a) * d, z = FIRE.z + Math.sin(a) * d, src = stone[i % stone.length] , sh = 0.42 + r() * 0.2;
    const inner = src.index ? src.toNonIndexed() : src.clone(), cc = inner.attributes.color;
    add(inner, (_x, _y, _z, k) => { const g = (cc.getX(k) + cc.getY(k) + cc.getZ(k)) / 3; return [(g * 0.6 + cc.getX(k) * 0.4) * sh * 1.6, (g * 0.6 + cc.getY(k) * 0.4) * sh * 1.6, (g * 0.6 + cc.getZ(k) * 0.4) * sh * 1.7]; }, M.compose(V(x, groundAt(x, z) + s * 0.35, z), Q.setFromAxisAngle(UP, r() * 6.283), V(s, s * 0.95, s * 0.85)));
  }
  for (let i = 0; i < 6; i++) {
    const a = i * 1.047 + r() * 0.4, d = 0.42, A = V(FIRE.x + Math.cos(a) * d, fy + 0.03, FIRE.z + Math.sin(a) * d), B = V(FIRE.x - Math.cos(a) * 0.06, fy + 0.50 + r() * 0.1, FIRE.z - Math.sin(a) * 0.06);
    bar(A, B, 0.058, 0.045, (_x, y) => (y < -0.1 ? BARK : CHAR), 7, (_x, y) => (y > 0.1 ? [1.6, 0.30, 0.03] : [0, 0, 0]));
  }
  for (let i = 0; i < 16; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * 0.34, s = 0.035 + r() * 0.04, h = r(); add(new THREE.IcosahedronGeometry(s, 0), CHAR, at(FIRE.x + Math.cos(a) * d, fy + 0.045, FIRE.z + Math.sin(a) * d, r() * 6), [3.4 * h, 0.62 * h * h, 0.05 * h]); }
  solids.push({ x: FIRE.x, y: fy + 0.25, z: FIRE.z, hx: 0, hy: 0.45, hz: 0, yaw: 0, r: 0.85 });

  // Two sawn logs to sit on, drawn up to the fire.
  for (const [a, d, L, R] of [[3.35, 1.95, 1.75, 0.21], [4.95, 2.05, 1.55, 0.19]] as number[][]) {
    const x = FIRE.x + Math.cos(a) * d, z = FIRE.z + Math.sin(a) * d, tx = -Math.sin(a), tz = Math.cos(a), h = L / 2, y0 = groundAt(x - tx * h, z - tz * h) + R * 0.78, y1 = groundAt(x + tx * h, z + tz * h) + R * 0.78, A = V(x - tx * h, y0, z - tz * h), B = V(x + tx * h, y1, z + tz * h);
    const g = new THREE.CylinderGeometry(R * 0.93, R, L, 14, 7, true), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const an = Math.atan2(p.getZ(i), p.getX(i)), k = 1 + 0.05 * Math.sin(an * 3 + p.getY(i) * 2) + 0.035 * Math.sin(an * 7 - p.getY(i) * 5); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); } g.computeVertexNormals();
    const m = new THREE.Matrix4().compose(A.clone().lerp(B, 0.5), new THREE.Quaternion().setFromUnitVectors(UP, B.clone().sub(A).normalize()), ONE);
    add(g, (X, Y, Z) => { const k = 0.75 + 0.35 * Math.sin(Math.atan2(Z, X) * 9 + Y * 1.3); return [BARK[0] * k * 1.25, BARK[1] * k * 1.25, BARK[2] * k * 1.25]; }, m);
    for (const s of [-1, 1]) for (const [q, c] of [[1, CUT], [0.72, [0.42, 0.28, 0.15]], [0.42, CUT]] as [number, RGB][]) add(new THREE.CircleGeometry(R * 0.95 * q, 14).rotateX(-s * Math.PI / 2).translate(0, s * (L / 2 + 0.002 + (1 - q) * 0.006), 0), c, m);
    solids.push({ x, y: (y0 + y1) / 2, z, hx: h, hy: R * 1.3, hz: R, yaw: Math.atan2(-tz, tx) });
  }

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
  add(shell, (x, y, z) => { const a = Math.atan2(z, x), seam = 1 - 0.16 * Math.pow(Math.abs(Math.cos(a * 6)), 14), low = y < WALL - 0.02 ? 0.80 : 1; return [CREAM[0] * seam * low, CREAM[1] * seam * low, CREAM[2] * seam * low]; }, at(TENT.x, ty, TENT.z), (_x, y) => { const k = 0.10 * Math.max(0, 1 - y / 2.6); return [k, k * 0.55, k * 0.22]; });
  // Scalloped rust valance round the eave, and a matching cap.
  const vp: number[] = [], vi: number[] = []; for (let i = 0; i <= 144; i++) { const w = 0.33, a = door + w + (i / 144) * (6.28318 - 2 * w), drop = 0.13 + 0.09 * Math.abs(Math.sin(i / 144 * Math.PI * 24)); for (const [R, y] of [[TENT.r * 0.955, WALL + 0.10], [TENT.r + 0.05, WALL + 0.005], [TENT.r + 0.09, WALL - drop]]) vp.push(Math.cos(a) * R, y, Math.sin(a) * R); if (i) { const q = i * 3; for (const k of [0, 1]) vi.push(q - 3 + k, q + k, q - 2 + k, q + k, q + 1 + k, q - 2 + k); } }
  const val = new THREE.BufferGeometry(); val.setAttribute('position', new THREE.Float32BufferAttribute(vp, 3)); val.setIndex(vi); val.computeVertexNormals(); add(val, RUST, at(TENT.x, ty, TENT.z));
  add(new THREE.ConeGeometry(0.34, 0.5, 12, 1, true), RUST, at(TENT.x, ty + H - 0.14, TENT.z)); add(new THREE.SphereGeometry(0.06, 8, 6), WOOD, at(TENT.x, ty + H + 0.14, TENT.z));
  add(new THREE.CylinderGeometry(0.035, 0.035, H, 8), WOOD, at(TENT.x, ty + H / 2 - 0.05, TENT.z));
  for (const s of [-1, 1]) { const w = (f: number) => { const a = door + s * half(f), [R, y] = prof(f, a); return V(TENT.x + Math.cos(a) * (R + 0.04), ty + y, TENT.z + Math.sin(a) * (R + 0.04)); }; bar(w(-0.6), w(0), 0.10, 0.085, CREAM, 8); bar(w(0), w(0.5), 0.085, 0.04, CREAM, 8); }
  for (let i = 0; i < 12; i++) { // guy ropes and pegs
    const a = i * 0.5236 + 0.2618; if (Math.abs(Math.atan2(Math.sin(a - door), Math.cos(a - door))) < 0.45) continue;
    const c = Math.cos(a), s = Math.sin(a), x = TENT.x + c * 3.35, z = TENT.z + s * 3.35, g = groundAt(x, z); bar(V(TENT.x + c * TENT.r, ty + WALL + 0.05, TENT.z + s * TENT.r), V(x, g + 0.05, z), 0.013, 0.013, ROPE, 4); bar(V(x + c * 0.05, g - 0.05, z + s * 0.05), V(x - c * 0.02, g + 0.13, z - s * 0.02), 0.02, 0.02, WOOD, 5);
  }
  solids.push({ x: TENT.x, y: ty + 1, z: TENT.z, hx: 0, hy: 1.3, hz: 0, yaw: 0, r: TENT.r + 0.05 });

  /** A cloth laid on the sand, following the ground. */
  const dx = Math.cos(door), dz = Math.sin(door);
  const rug = (cx: number, cz: number, w: number, l: number, yaw: number, col: (u: number, v: number) => RGB, glow?: RGB, round = false) => {
    const g = new THREE.PlaneGeometry(w, l, 20, 28).rotateX(-Math.PI / 2), p = g.attributes.position, c = Math.cos(yaw), s = Math.sin(yaw), uv: [number, number][] = [];
    for (let i = 0; i < p.count; i++) { const U = p.getX(i), W = p.getZ(i), u = round ? U * Math.sqrt(1 - 2 * (W / l) ** 2) : U, v = round ? W * Math.sqrt(1 - 2 * (U / w) ** 2) : W, x = cx + u * c + v * s, z = cz - u * s + v * c; uv.push([u / w + 0.5, v / l + 0.5]); p.setXYZ(i, x, groundAt(x, z) + (round ? 0.035 : 0.065 + 0.012 * Math.sin(u * 5 + v * 3)), z); }
    g.computeVertexNormals(); const ix = g.index!.array; add(g, (_x, _y, _z, i) => { const t = Math.floor(i / 6) * 6; let U = 0, W = 0; for (let k = 0; k < 6; k++) { U += uv[ix[t + k]][0] / 6; W += uv[ix[t + k]][1] / 6; } return col(U, W); }, undefined, glow);
  };
  const yaw = Math.atan2(dx, dz);
  rug(TENT.x + dx * 2.75, TENT.z + dz * 2.75, 1.5, 2.1, yaw, (u, v) => { const e = Math.min(v, 1 - v) * 28; return e < 1 ? CREAM : Math.floor(e) % 5 === 1 ? MUSTARD : Math.floor(e) % 5 === 3 ? TEAL : (Math.floor(u * 20) + Math.floor(e)) % 5 === 0 ? CREAM : RUST; });
  rug(TENT.x, TENT.z, TENT.r * 2, TENT.r * 2, yaw, () => [0.30, 0.17, 0.09], [0.16, 0.075, 0.02], true);
  const cushion = (x: number, z: number, s: number, c: RGB, a: number) => { const g = new THREE.SphereGeometry(1, 16, 10), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const q = (n: number) => Math.sign(n) * Math.pow(Math.abs(n), 0.45); p.setXYZ(i, q(p.getX(i)) * s, p.getY(i) * s * 0.42, q(p.getZ(i)) * s); } g.computeVertexNormals(); add(g, c, at(x, groundAt(x, z) + s * 0.44, z, a, 0.08, 0.05)); };
  cushion(TENT.x + dx * 2.35 - dz * 0.38, TENT.z + dz * 2.35 + dx * 0.38, 0.25, MUSTARD, 0.4); cushion(TENT.x + dx * 2.5 + dz * 0.32, TENT.z + dz * 2.5 - dx * 0.32, 0.23, TEAL, 1.1);

  // Crate with an enamel mug, a lantern beside the door, and split firewood.
  const box = (x: number, z: number, w: number, h: number, d: number, a: number) => { const y = groundAt(x, z); for (let k = 0; k < 3; k++) add(new THREE.BoxGeometry(w, h * 0.27, d), (_x, _y, _z) => { const s = 0.9 + 0.12 * k; return [CUT[0] * s, CUT[1] * s, CUT[2] * s]; }, at(x, y + h * (0.17 + 0.33 * k), z, a)); add(new THREE.BoxGeometry(w * 0.95, h * 0.94, d * 0.95), BARK, at(x, y + h * 0.5, z, a)); solids.push({ x, y: y + h / 2, z, hx: w / 2, hy: h / 2, hz: d / 2, yaw: a }); return y + h; };
  const kx = FIRE.x - 0.9, kz = FIRE.z + 2.9, top = box(kx, kz, 0.72, 0.42, 0.48, 0.5);
  add(new THREE.CylinderGeometry(0.052, 0.046, 0.10, 12), [0.62, 0.60, 0.55], at(kx - 0.17, top + 0.05, kz + 0.02)); add(new THREE.CylinderGeometry(0.044, 0.044, 0.004, 12), [0.05, 0.02, 0.01], at(kx - 0.17, top + 0.10, kz + 0.02));
  add(new THREE.SphereGeometry(0.12, 14, 10).scale(1, 0.85, 1), TEAL, at(kx + 0.15, top + 0.10, kz)); add(new THREE.CylinderGeometry(0.05, 0.065, 0.03, 12), STEEL, at(kx + 0.15, top + 0.20, kz)); bar(V(kx + 0.25, top + 0.08, kz), V(kx + 0.35, top + 0.18, kz), 0.022, 0.014, TEAL, 6); add(new THREE.TorusGeometry(0.10, 0.010, 5, 12, Math.PI), STEEL, at(kx + 0.15, top + 0.16, kz));
  const lantern = (x: number, y: number, z: number) => { add(new THREE.CylinderGeometry(0.085, 0.095, 0.06, 10), STEEL, at(x, y + 0.03, z)); add(new THREE.CylinderGeometry(0.065, 0.075, 0.17, 10), [0.9, 0.6, 0.3], at(x, y + 0.145, z), [3.4, 1.35, 0.28]); add(new THREE.ConeGeometry(0.10, 0.09, 10), STEEL, at(x, y + 0.27, z)); };
  { const x = TENT.x + dx * 2.35 + dz * 1.05, z = TENT.z + dz * 2.35 - dx * 1.05; lantern(x, groundAt(x, z), z); }
  { const wx = FIRE.x + 2.6, wz = FIRE.z + 0.9, a = 0.55, c = Math.cos(a), s = Math.sin(a), y = groundAt(wx, wz); for (let row = 0; row < 3; row++) for (let i = 0; i < 5 - row; i++) { const o = (i - (4 - row) / 2) * 0.185, L = 0.27 + r() * 0.04, x = wx + c * o, z = wz - s * o, h = y + 0.08 + row * 0.155; bar(V(x - s * L, h, z - c * L), V(x + s * L, h, z + c * L), 0.085, 0.08, (_x, Y) => (Math.abs(Y) > L - 0.01 ? CUT : BARK), 7); } solids.push({ x: wx, y: y + 0.25, z: wz, hx: 0.47, hy: 0.28, hz: 0.32, yaw: a }); }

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
  for (let k = 0; k + 1 < line.length; k++) {
    const A = line[k], B = line[k + 1], L = A.distanceTo(B), N = Math.max(8, Math.round(L / 0.85)), sag = L * 0.075, pt = (f: number) => { const q = A.clone().lerp(B, f); q.y -= sag * 4 * f * (1 - f); return q; };
    for (let i = 0; i < N; i++) {
      const a = pt(i / N), b = pt((i + 1) / N), W = (f: number) => 0.28 * Math.sin(Math.PI * f), base = W(i / N), end = W((i + 1) / N);
      const g = new THREE.CylinderGeometry(0.013, 0.013, a.distanceTo(b), 4, 1, true); add(g, [0.03, 0.025, 0.02], M.compose(a.clone().lerp(b, 0.5), Q.setFromUnitVectors(UP, b.clone().sub(a).normalize()), ONE), undefined, (_x, y) => (y > 0 ? end : base));
      if (i) { add(new THREE.CylinderGeometry(0.022, 0.026, 0.07, 6), STEEL, at(a.x, a.y - 0.04, a.z), undefined, () => base); add(new THREE.SphereGeometry(0.066, 10, 8), [0.9, 0.7, 0.4], at(a.x, a.y - 0.125, a.z), [3.6, 1.55, 0.36], () => base); }
    }
  }

  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, side: THREE.DoubleSide });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = shared.uTime; sh.uniforms.uWind = shared.uWind; sh.uniforms.uNoise = shared.uNoise; sh.uniforms.uNight = shared.uNight;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 glow; attribute float sway; varying vec3 vGlow,vP; uniform float uTime; uniform vec3 uWind;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow=glow; vP=position; transformed+=vec3(0.8,0.10,-0.6)*sway*(uWind.x*0.6+(0.25+uWind.x)*sin(uTime*1.9+dot(position.xz,vec2(0.35,0.25))));');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vGlow,vP; uniform sampler2D uNoise; uniform float uNight;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb*=0.80+0.42*texture2D(uNoise,(vP.xz+vec2(vP.y,-vP.y)*0.6)*0.21).g;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=vGlow*(1.0+1.2*uNight);');
  };
  const mesh = new THREE.Mesh(mergeGeometries(parts)!, mat); mesh.castShadow = mesh.receiveShadow = true; group.add(mesh);

  // Trodden, ash-stained sand around the pit.
  const disc = new THREE.PlaneGeometry(4, 4, 16, 16).rotateX(-Math.PI / 2), dp = disc.attributes.position; for (let i = 0; i < dp.count; i++) { const x = FIRE.x + dp.getX(i), z = FIRE.z + dp.getZ(i); dp.setXYZ(i, x, groundAt(x, z) + 0.02, z); }
  const ashMesh = new THREE.Mesh(disc, new THREE.ShaderMaterial({ uniforms: { uNoise: shared.uNoise, uAmb: shared.uAmb }, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    vertexShader: 'varying vec2 v,w; void main(){ v=uv*2.0-1.0; w=position.xz; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.0); }',
    fragmentShader: 'varying vec2 v,w; uniform sampler2D uNoise; uniform vec3 uAmb; void main(){ float r=length(v)*2.0, n=texture2D(uNoise,w*0.09).g; float a=0.97*smoothstep(0.80,0.55,r)+0.62*smoothstep(1.75,0.55,r+(n-0.45)*1.8); gl_FragColor=vec4(vec3(0.055,0.045,0.04)*max(uAmb,0.35),min(a,0.97)); }' })); ashMesh.renderOrder = 1; group.add(ashMesh);

  // Flames, sparks and smoke share one draw; all movement is worked out on the GPU.
  const FL = 44, SP = 26, SM = 64, q = new THREE.PlaneGeometry(1, 1), fg = new THREE.InstancedBufferGeometry(); fg.index = q.index; fg.setAttribute('position', q.attributes.position); fg.instanceCount = FL + SP + SM;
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
    float H=(0.55+0.75*b)*(1.0-c*0.5)*uFlick; p+=vec3(cos(an)*r*(1.0-0.75*vT),0.05+H*vT*1.15,sin(an)*r*(1.0-0.75*vT));
    p.xz+=vec2(0.8,-0.6)*gust*0.75*vT*vT*H+0.07*vT*vec2(sin(uTime*7.0+n),cos(uTime*6.0+n*2.0)); s=vec2(0.34,0.62)*(1.0-0.72*vT)*(0.75+0.5*c); rot=(gust*0.35+0.12*sin(uTime*9.0+n))*vT; }
  else if(gl_InstanceID<${FL + SP}){ vK=1.0; vT=fract(uTime*(0.28+0.22*b)+a); float an=a*40.0; p+=vec3(cos(an)*0.16,0.3+vT*(1.6+2.6*c),sin(an)*0.16);
    p+=vec3(sin(uTime*2.6+n*3.0),0.0,cos(uTime*2.2+n*5.0))*0.30*vT; p.xz+=vec2(0.8,-0.6)*vT*vT*(0.5+3.2*gust); s=vec2(0.030+0.018*c); }
  else { vK=2.0; vT=fract(uTime*(0.085+0.02*b)+float(gl_InstanceID)/${SM}.0); float an=a*40.0, H=0.9+vT*7.5*(1.0-0.35*gust);
    p+=vec3(cos(an)*0.12*(1.0+vT*4.0),H,sin(an)*0.12*(1.0+vT*4.0)); p.xz+=vec2(0.8,-0.6)*vT*(1.0+vT)*(1.1+4.2*gust); p.xz+=0.35*vT*vec2(sin(uTime*0.8+H*0.9),cos(uTime*0.7+H*0.8)); s=vec2(0.45+2.1*vT); rot=b*6.283+uTime*0.25*(b-0.5); }
  mat2 m=mat2(cos(rot),sin(rot),-sin(rot),cos(rot)); vec4 v=viewMatrix*vec4(p,1.0); v.xy+=m*(position.xy*s); if(vK<1.5) v.z+=0.15; gl_Position=projectionMatrix*v;
}`,
    fragmentShader: /* glsl */ `uniform sampler2D uNoise; uniform vec3 uSunCol,uAmb; uniform float uTime,uNight; varying vec2 u; varying float vT,vS,vK;
void main(){
  if(vK<0.5){ // a teardrop, eaten away by rising noise
    float y=u.y*0.5+0.5, w=mix(1.0,0.22,y), d=length(vec2(u.x/w,(y-0.38)*(y<0.38?2.6:1.62))); float n=texture2D(uNoise,vec2(u.x*0.035+vS*3.1,y*0.05-uTime*0.10+vS*7.7)).g;
    float a=smoothstep(1.0,0.25,d+(n-0.40)*1.6+vT*0.25)*smoothstep(0.0,0.10,vT)*(1.0-vT*vT); if(a<0.004) discard;
    vec3 c=mix(vec3(5.2,2.5,0.62),vec3(3.6,0.78,0.07),smoothstep(0.05,0.75,vT+d*0.45)); gl_FragColor=vec4(c*a*0.72,a*0.55); }
  else if(vK<1.5){ float a=smoothstep(1.0,0.2,length(u))*(1.0-vT); gl_FragColor=vec4(vec3(7.0,2.2,0.25)*a,a*0.5); }
  else { float r=length(u); if(r>1.0) discard; float n=texture2D(uNoise,u*0.06+vS*vec2(5.3,3.7)).g, a=0.30*smoothstep(1.0,0.1,r+(n-0.42)*2.0)*smoothstep(0.0,0.12,vT)*pow(1.0-vT,1.3);
    vec3 c=vec3(0.60,0.57,0.55)*(uSunCol*0.15*(0.7+0.6*n)+vec3(0.20,0.21,0.24)*uAmb+vec3(0.50,0.20,0.06)*uNight*pow(1.0-vT,4.0)); gl_FragColor=vec4(c*a,a); }
}`,
  })); fire.frustumCulled = false; fire.renderOrder = 4; group.add(fire);

  const light = new THREE.PointLight(new THREE.Color(1.0, 0.46, 0.15), 0, 13, 1.6); light.position.set(FIRE.x, fy + 0.95, FIRE.z); group.add(light);
  const bulbs = new THREE.PointLight(new THREE.Color(1.0, 0.62, 0.28), 0, 17, 1.3); bulbs.position.set(CAMP.x + 0.4, fy + 3.3, CAMP.z - 2.5); group.add(bulbs); // what the string lights give together
  const update = () => { const t = shared.uTime.value, f = 0.86 + 0.09 * Math.sin(t * 9.1) + 0.07 * Math.sin(t * 13.7 + 1.3) + 0.06 * Math.sin(t * 23.3 + 0.4); flick.value = 0.75 + 0.35 * f; light.intensity = 17 * f * (1 + 0.5 * shared.uNight.value); light.distance = 13 + 9 * shared.uNight.value; bulbs.intensity = 5 * shared.uNight.value; };
  update();
  return { group, solids, update };
}
