import * as THREE from 'three';
import { CREAM, CUT, LAMP, makings, MUSTARD, type RGB, ROPE, RUST, TEAL, WOOD } from './makings';
import { rng } from './noise';
import { groundAt } from './terrain';

/** A level patch behind the beach, in the afternoon shade of the palms at x 56-62. */
export const FIRE = { x: 70, z: 26 }, TENT = { x: 72.9, z: 31.0, r: 2.3 };
export const CAMP = { x: 70.8, z: 28, r: 6.2 };
/** Where to park for the best view of the camp; `yaw` points the nose at the fire. */
export const PARK = { x: 66, z: 31.3, yaw: 2.5 };

export function buildCamp(stone: THREE.BufferGeometry[]) {
  const K = makings(FIRE, PARK, stone, rng(2024)), { solids, fy, add, at, bar, V, mug, lantern, lathe } = K; K.firePit();

  // An iron tripod over the flames, with the kettle hung from it.
  const pot = V(FIRE.x, fy + 1.10, FIRE.z), apex = V(FIRE.x, fy + 1.98, FIRE.z), IRON: RGB = [0.035, 0.033, 0.032];
  for (let i = 0; i < 3; i++) { const a = 0.75 + i * 2.0944, x = FIRE.x + Math.cos(a) * 0.98, z = FIRE.z + Math.sin(a) * 0.98; bar(V(x, groundAt(x, z) - 0.06, z), V(apex.x - Math.cos(a) * 0.07, apex.y + 0.12, apex.z - Math.sin(a) * 0.07), 0.017, 0.013, IRON, 6); }
  add(new THREE.TorusGeometry(0.035, 0.012, 5, 10).rotateX(Math.PI / 2), IRON, at(apex.x, apex.y, apex.z));
  for (let y = pot.y + 0.27, i = 0; y < apex.y; y += 0.043, i++) add(new THREE.TorusGeometry(0.021, 0.005, 4, 8).scale(0.7, 1.3, 1), IRON, at(pot.x, y, pot.z, i % 2 ? 0 : Math.PI / 2));
  add(lathe([[0, -0.10], [0.115, -0.10], [0.142, -0.07], [0.148, -0.02], [0.130, 0.045], [0.088, 0.085], [0.070, 0.092], [0.066, 0.104], [0.030, 0.118], [0.012, 0.120], [0.018, 0.138], [0.010, 0.150], [0, 0.151]]), (_x, y) => (y < -0.065 ? [0.004, 0.004, 0.004] : y < 0 ? [0.018, 0.018, 0.018] : [0.05, 0.085, 0.085]), at(pot.x, pot.y, pot.z));
  bar(V(pot.x - 0.12, pot.y - 0.02, pot.z), V(pot.x - 0.205, pot.y + 0.075, pot.z), 0.028, 0.014, IRON, 8); add(new THREE.TorusGeometry(0.115, 0.007, 5, 18, Math.PI).scale(1, 1.55, 1), IRON, at(pot.x, pot.y + 0.075, pot.z));

  K.seats([[3.35, 1.95, 1.75, 0.21], [4.95, 2.05, 1.55, 0.19]]);
  K.chair(-0.66, 2.12, 0.10, CREAM, TEAL); K.chair(-0.06, 2.12, -0.12, CREAM, RUST); K.table(-0.36, 2.42);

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
  const kx = FIRE.x - 0.9, kz = FIRE.z + 2.9, top = K.box(kx, kz, 0.72, 0.42, 0.48, 0.5);
  mug(kx - 0.20, top, kz + 0.04, [0.62, 0.60, 0.55]); add(lathe([[0, 0], [0.12, 0], [0.13, 0.02], [0.13, 0.13], [0.137, 0.135]]), TEAL, at(kx + 0.10, top, kz)); add(lathe([[0.137, 0.135], [0.09, 0.155], [0.015, 0.165], [0.02, 0.185], [0, 0.187]]), TEAL, at(kx + 0.10, top, kz));
  { const x = TENT.x + dx * 2.35 + dz * 1.05, z = TENT.z + dz * 2.35 - dx * 1.05; lantern(x, groundAt(x, z), z); }
  K.firewood(FIRE.x + 2.6, FIRE.z + 0.9, 0.55); K.parkStones();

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
  K.lights(line); return K.finish(V(CAMP.x + 0.4, fy + 3.3, CAMP.z - 2.5), true);
}
