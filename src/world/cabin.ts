import * as THREE from 'three';
import { BARK, CHAR, CREAM, CUT, makings, type RGB, RUST, TEAL, WOOD } from './makings';
import { rng } from './noise';
import { BAY, CABIN, fromCabin, HEARTH } from './snowland';
import { groundAt } from './terrain';

const SNOWY: RGB = [0.80, 0.86, 0.94], HONEY: RGB = [0.265, 0.155, 0.084], DARK: RGB = [0.115, 0.070, 0.042], IRON: RGB = [0.030, 0.030, 0.032];
/** Half the width, half the depth, how far the roof reaches over the porch, floor, eaves and ridge. */
const HW = 3.3, HD = 2.5, FRONT = 4.75, BACK = -3.05, FLOOR = 0.34, EAVE = 2.95, RIDGE = 5.75, OVER = 0.62;

/** A log cabin on the lake shore: porch, stone chimney, deep snow on the roof, warm windows, and a fire outside. x runs to the right as you look at the door. */
export function buildCabin(stone: THREE.BufferGeometry[]) {
  const r = rng(515), K = makings(HEARTH, BAY, stone, r), { add, V, solids } = K, base = groundAt(CABIN.x, CABIN.z), home = K.at(CABIN.x, base, CABIN.z, CABIN.yaw);
  type Look = Parameters<typeof add>[1]; type Glow = Parameters<typeof add>[3];
  /** Put something down, measured from the middle of the cabin. */
  const put = (g: THREE.BufferGeometry, col: Look, x: number, y: number, z: number, yaw = 0, tx = 0, tz = 0, glow?: Glow, kind = 0) => add(g, col, home.clone().multiply(K.at(x, y, z, yaw, tx, tz)), glow, undefined, kind);
  const W = (x: number, y: number, z: number) => V(x, y, z).applyMatrix4(home), bar = (a: number[], b: number[], r0: number, col: Look, sides = 7, r1 = r0) => K.bar(W(a[0], a[1], a[2]), W(b[0], b[1], b[2]), r0, r1, col, sides);
  const box = (w: number, h: number, d: number, col: Look, x: number, y: number, z: number, yaw = 0, tx = 0, tz = 0) => put(new THREE.BoxGeometry(w, h, d), col, x, y, z, yaw, tx, tz);
  const shade = (c: RGB, k: number): RGB => [c[0] * k, c[1] * k, c[2] * k];
  /** A soft lump of snow. */
  const drift = (x: number, y: number, z: number, w: number, h: number, d: number, yaw = 0) => put(new THREE.SphereGeometry(1, 18, 10, 0, 6.2832, 0, 1.75).scale(w, h, d), SNOWY, x, y, z, yaw);

  /** A log lying along x or z, with sawn ends. */
  const log = (along: 'x' | 'z', from: number, to: number, y: number, off: number, R = 0.142) => {
    const L = to - from, mid = (from + to) / 2, k = 0.78 + r() * 0.40, warm = 0.95 + r() * 0.1, ry = along === 'x' ? Math.PI / 2 : 0, x = along === 'x' ? mid : off, z = along === 'x' ? off : mid;
    const g = new THREE.CylinderGeometry(R * (0.95 + r() * 0.06), R, L, 12, 1, true).rotateX(Math.PI / 2); put(g, [HONEY[0] * k * warm, HONEY[1] * k, HONEY[2] * k], x, y, z, ry);
    for (const s of [-1, 1]) { const e = new THREE.CircleGeometry(R * 0.97, 12); if (s < 0) e.rotateY(Math.PI); e.translate(0, 0, s * L / 2); put(e, (X, Y) => shade(CUT, Math.hypot(X, Y) > R * 0.8 ? 0.45 : 0.72 + 0.12 * Math.cos(Math.hypot(X, Y) * 90)), x, y, z, ry); }
  };
  /** One course of a wall, broken where there is a door or a window. */
  const course = (along: 'x' | 'z', half: number, y: number, off: number, holes: number[][]) => { let a = -half; for (const [h0, h1, y0, y1] of holes) if (y > y0 - 0.10 && y < y1 + 0.10) { log(along, a, h0, y, off); a = h1; } log(along, a, half, y, off); };

  // Stone footing, walls of round logs crossed at the corners, and pale chinking between them.
  for (const [w, d, x, z] of [[HW * 2 + 0.2, 0.34, 0, HD], [HW * 2 + 0.2, 0.34, 0, -HD], [0.34, HD * 2, HW, 0], [0.34, HD * 2, -HW, 0]]) box(w, 0.62, d, [0.17, 0.165, 0.16], x, FLOOR - 0.32, z);
  box(HW * 2 - 0.10, EAVE - FLOOR, HD * 2 - 0.10, [0.36, 0.32, 0.265], 0, (EAVE + FLOOR) / 2, 0);
  const DOOR = [-0.52, 0.52, 0, FLOOR + 2.12], WIN = [[-2.62, -1.38], [1.38, 2.62]], sill = FLOOR + 0.82, head = FLOOR + 1.82, side = [-0.10, 1.40];
  const front = [[...WIN[0], sill, head], DOOR, [...WIN[1], sill, head]], step = 0.262;
  for (let i = 0; i < 10; i++) { const y = FLOOR + 0.10 + i * step; course('x', HW + 0.30, y, HD, front); course('x', HW + 0.30, y, -HD, [[-0.7, 0.7, sill, head]]); for (const s of [-1, 1]) course('z', HD + 0.30, y + step / 2, s * HW, [[...side, sill, head]]); }
  // Gables: shorter and shorter logs under the roof.
  const roofAt = (x: number) => RIDGE - (RIDGE - EAVE) * Math.abs(x) / HW, wall = new THREE.Shape([new THREE.Vector2(-HW, EAVE - 0.3), new THREE.Vector2(HW, EAVE - 0.3), new THREE.Vector2(HW, EAVE), new THREE.Vector2(0, RIDGE - 0.05), new THREE.Vector2(-HW, EAVE)]);
  for (const s of [-1, 1]) { put(new THREE.ShapeGeometry(wall), [0.36, 0.32, 0.265], 0, 0, s * (HD - 0.03)); for (let y = FLOOR + 0.10 + 10 * step; y < RIDGE - 0.25; y += step) { const h = Math.max(0.12, HW * (RIDGE - y - 0.05) / (RIDGE - EAVE)); if (s > 0 && y > 3.55 && y < 4.45) { log('x', -h, -0.42, y, s * HD); log('x', 0.42, h, y, s * HD); } else log('x', -h, h, y, s * HD); } }

  /** A lit window: curtains drawn back, a lamp somewhere inside, a cross of bars and a sill full of snow. \`face\` turns it to its wall. */
  const window = (x: number, y: number, z: number, w: number, h: number, face: number, curtains = true) => {
    const m = home.clone().multiply(K.at(x, y, z, face)), on = (g: THREE.BufferGeometry, col: Look, X: number, Y: number, Z: number, glow?: Glow, kind = 0) => add(g, col, m.clone().multiply(K.at(X, Y, Z)), glow, undefined, kind);
    const lamp = (r() - 0.5) * w * 0.4, pane = (k: number) => (X: number, Y: number): RGB => { const e = Math.abs(X) / (w / 2), fold = curtains ? THREE.MathUtils.smoothstep(e, 0.50 + 0.22 * (0.5 - Y / h), 0.62 + 0.22 * (0.5 - Y / h)) : 0, g = 0.55 + 0.9 * Math.exp(-((X - lamp) ** 2 + (Y - h * 0.12) ** 2) * 5), c = fold * (0.55 + 0.25 * Math.sin(X * 70)); return [k * g * (2.3 - 1.0 * c), k * g * (1.12 - 0.85 * c), k * g * (0.34 - 0.28 * c)]; };
    on(new THREE.PlaneGeometry(w, h, 40, 16), [0.10, 0.065, 0.035], 0, 0, 0.02, pane(0.62));
    for (const s of [-1, 1]) { on(new THREE.BoxGeometry(0.10, h + 0.20, 0.13), DARK, s * (w / 2 + 0.03), 0, 0.10); on(new THREE.BoxGeometry(w + 0.16, 0.10, 0.13), DARK, 0, s * (h / 2 + 0.05), 0.10); }
    on(new THREE.BoxGeometry(0.045, h, 0.05), DARK, 0, 0, 0.06); on(new THREE.BoxGeometry(w, 0.045, 0.05), DARK, 0, 0.02, 0.06);
    on(new THREE.BoxGeometry(w + 0.30, 0.06, 0.24), WOOD, 0, -h / 2 - 0.10, 0.14); on(new THREE.SphereGeometry(1, 18, 8, 0, 6.2832, 0, 1.6).scale(w / 2 + 0.12, 0.085, 0.115), SNOWY, 0, -h / 2 - 0.075, 0.16);
  };
  for (const [a, b] of WIN) window((a + b) / 2, (sill + head) / 2, HD, b - a, head - sill, 0);
  window(HW, (sill + head) / 2, (side[0] + side[1]) / 2, side[1] - side[0], head - sill, Math.PI / 2); window(-HW, (sill + head) / 2, (side[0] + side[1]) / 2, side[1] - side[0], head - sill, -Math.PI / 2); window(0, (sill + head) / 2, -HD, 1.4, head - sill, Math.PI); window(0, 4.0, HD + 0.02, 0.84, 0.84, 0, false);

  // Door: old planks, iron straps, and a wreath.
  for (let i = 0; i < 6; i++) box(0.165, 2.02, 0.07, shade(RUST, 0.50 + 0.12 * r()), -0.4125 + i * 0.165, FLOOR + 1.03, HD + 0.04);
  for (const s of [-1, 1]) box(0.11, 2.2, 0.15, DARK, s * 0.56, FLOOR + 1.08, HD + 0.10); box(1.3, 0.13, 0.17, DARK, 0, FLOOR + 2.16, HD + 0.10);
  for (const y of [0.35, 1.72]) box(0.72, 0.05, 0.02, IRON, -0.10, FLOOR + y, HD + 0.085); put(new THREE.SphereGeometry(0.035, 10, 8), IRON, 0.38, FLOOR + 0.98, HD + 0.12);
  put(new THREE.TorusGeometry(0.19, 0.052, 7, 26), (x, y) => shade([0.045, 0.095, 0.045], 0.7 + 0.6 * Math.abs(Math.sin(Math.atan2(y, x) * 13))), 0, FLOOR + 1.42, HD + 0.12); for (let i = 0; i < 9; i++) { const a = i * 0.698; put(new THREE.IcosahedronGeometry(0.019, 1), [0.42, 0.03, 0.02], Math.cos(a) * 0.19, FLOOR + 1.42 + Math.sin(a) * 0.19, HD + 0.175); }

  // Porch: boards, posts with braces, a rail, and two steps down.
  for (let i = 0; i < 9; i++) box(HW * 2 + 0.5, 0.05, 0.20, shade(WOOD, 0.80 + 0.35 * r()), 0, FLOOR - 0.03, HD + 0.26 + i * 0.212); box(HW * 2 + 0.4, 0.24, 0.10, DARK, 0, FLOOR - 0.17, 4.42);
  const PX = [-3.18, -1.02, 1.02, 3.18], PZ = 4.28; bar([-HW - 0.45, EAVE - 0.18, PZ], [HW + 0.45, EAVE - 0.18, PZ], 0.115, HONEY, 10);
  for (const x of PX) { bar([x, 0, PZ], [x, EAVE - 0.25, PZ], 0.105, shade(HONEY, 0.9), 10, 0.095); if (Math.abs(x) > 2) for (const s of [-1, 1]) if (s * x < 0) bar([x, EAVE - 0.85, PZ], [x + s * 0.55, EAVE - 0.22, PZ], 0.05, HONEY); }
  for (const s of [-1, 1]) { for (const y of [0.42, 0.86]) { bar([s * 1.02, FLOOR + y, PZ], [s * 3.18, FLOOR + y, PZ], 0.045, WOOD); bar([s * 3.18, FLOOR + y, PZ], [s * 3.18, FLOOR + y, HD + 0.1], 0.045, WOOD); } for (let i = 1; i < 7; i++) bar([s * (1.02 + i * 0.309), FLOOR + 0.42, PZ], [s * (1.02 + i * 0.309), FLOOR + 0.86, PZ], 0.026, WOOD, 6); drift(s * 2.1, FLOOR + 0.885, PZ, 1.03, 0.075, 0.075); }
  for (let i = 0; i < 2; i++) box(1.9, 0.09, 0.32, shade(WOOD, 1.05), 0, 0.21 - i * 0.13, 4.62 + i * 0.30);
  // The open front of the roof: a king post and two struts.
  bar([0, EAVE - 0.1, PZ + 0.18], [0, RIDGE - 0.15, PZ + 0.18], 0.085, HONEY, 9); for (const s of [-1, 1]) { bar([0, EAVE + 0.55, PZ + 0.18], [s * 1.25, roofAt(1.25) - 0.1, PZ + 0.18], 0.06, HONEY); bar([s * (HW + OVER), EAVE - (RIDGE - EAVE) * OVER / HW + 0.02, PZ + 0.18], [0, RIDGE - 0.04, PZ + 0.18], 0.095, HONEY, 9); }

  // Roof boards, then a thick blanket of snow that rolls over the edges.
  const zm = (FRONT + BACK) / 2, len = FRONT - BACK, tilt = Math.atan2(RIDGE - EAVE, HW), run = Math.hypot(HW + OVER, (RIDGE - EAVE) * (HW + OVER) / HW);
  for (const s of [-1, 1]) { const x = s * (HW + OVER) / 2, y = roofAt((HW + OVER) / 2) + 0.07; box(run + 0.04, 0.09, len, shade(DARK, 1.15), x, y, zm, 0, 0, -s * tilt); for (const z of [FRONT, BACK]) box(run + 0.06, 0.20, 0.06, DARK, x, y - 0.02, z, 0, 0, -s * tilt); }
  { const NX = 64, NZ = 48, P: number[] = [], I: number[] = [], sq = (n: number) => Math.sign(n) * (1 - Math.pow(1 - Math.abs(n), 1.7)), lum = (x: number, z: number) => 0.5 * Math.sin(x * 1.3 + 0.7 * Math.sin(z * 1.1)) + 0.5 * Math.sin(z * 0.9 + 1.4 * Math.sin(x * 0.8 + 2));
    for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) {
      const u = i / NX * 2 - 1, v = sq(j / NZ * 2 - 1), e = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(sq(u)), 14)), 0.5) * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(v), 26)), 0.5), across = sq(u) * (HW + OVER + 0.10), x = across, z = zm + v * (len / 2 + 0.09);
      const soft = Math.sqrt(x * x + 0.10), y = RIDGE - (RIDGE - EAVE) * soft / HW + 0.10, T = (0.40 + 0.075 * lum(x, z)) * e, low = 0.10 * (1 - e); P.push(x + Math.sign(x) * T * 0.35 * Math.min(1, Math.abs(x)), y + T * 0.95 - low, z);
      if (i && j) { const q = j * (NX + 1) + i, o = q - NX - 1; I.push(o - 1, q - 1, o, o, q - 1, q); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); put(g, SNOWY, 0, 0, 0); }
  // Icicles under the eaves and along the front edge.
  for (let i = 0; i < 62; i++) { const s = i % 2 ? 1 : -1, z = BACK + 0.2 + r() * (len - 0.4), L = 0.07 + 0.42 * Math.pow(r(), 2.4), x = HW + OVER + 0.02; put(new THREE.ConeGeometry(0.012 + L * 0.055, L, 6).rotateX(Math.PI), [0.62, 0.74, 0.84], s * x, roofAt(x) + 0.03 - L / 2, z); }

  // Chimney of field stones against the right-hand wall, smoke rising from it.
  const CX = HW + 0.46, CZ = -1.35, TOP = 6.75; box(0.78, TOP, 0.98, [0.10, 0.098, 0.096], CX, TOP / 2, CZ);
  /** A flattish stone with worn corners. */
  const cobble = (w: number, h: number, d: number) => { const g = new THREE.SphereGeometry(1, 12, 8), p = g.attributes.position, q = (n: number, k: number) => Math.sign(n) * Math.pow(Math.abs(n), k), a = 0.10 + r() * 0.12, b = (r() - 0.5) * 0.3; for (let i = 0; i < p.count; i++) { const X = q(p.getX(i), 0.55), Y = q(p.getY(i), 0.6); p.setXYZ(i, X * w * (1 + a * Y), Y * h * (1 + b * X * 0.5), q(p.getZ(i), 0.7) * d); } g.computeVertexNormals(); return g; };
  for (let y = 0.04; y < TOP - 0.10;) { const h = Math.min(TOP - y, 0.14 + 0.20 * r() * r() + 0.05 * r()), wide = 0.20 * (1 - THREE.MathUtils.smoothstep(y, 1.3, 1.9)); for (const [ax, hw, hd] of [[0, 0.41 + wide * 0.5, 0.51 + wide], [1, 0.41 + wide * 0.5, 0.51 + wide]]) for (const s of [-1, 1]) {
      const all = 2 * (ax ? hd : hw); for (let u = -0.05 + r() * 0.06; u < all - 0.02;) { const w = Math.min(0.16 + r() * 0.26, all + 0.05 - u), f = u + w / 2 - all / 2, k = 0.50 + r() * 0.85, t = r(), c: RGB = t < 0.13 ? [0.165, 0.142, 0.122] : t < 0.4 ? [0.135, 0.140, 0.150] : [0.180, 0.176, 0.168]; u += w;
        put(cobble(w * 0.485, h * 0.485, 0.050 + r() * 0.035), shade(c, k), ax ? CX + s * hw : CX + f, y + h / 2, ax ? CZ + f : CZ + s * hd, ax ? Math.PI / 2 : 0, 0, (r() - 0.5) * 0.10); }
    } y += h; }
  box(1.14, 0.12, 1.32, [0.20, 0.195, 0.19], CX, TOP + 0.03, CZ); for (const s of [-1, 1]) { drift(CX + s * 0.42, TOP + 0.08, CZ, 0.17, 0.16, 0.66); drift(CX, TOP + 0.08, CZ + s * 0.52, 0.54, 0.16, 0.16); } put(new THREE.CylinderGeometry(0.19, 0.21, 0.34, 14, 1, true), [0.20, 0.09, 0.055], CX, TOP + 0.24, CZ); put(new THREE.CircleGeometry(0.18, 14).rotateX(-Math.PI / 2), CHAR, CX, TOP + 0.33, CZ);
  drift(CX + 0.05, 0.05, CZ, 0.95, 0.30, 1.05);

  // Life on the porch: stacked firewood, a bench with a blanket, skis, a sled, lanterns.
  for (let row = 0; row < 5; row++) for (let i = 0; i < 9 - (row % 2); i++) { const x = -2.95 + (i + (row % 2) * 0.5) * 0.165, y = FLOOR + 0.08 + row * 0.142, k = 0.8 + r() * 0.4; bar([x, y, HD + 0.20], [x, y, HD + 0.60 + r() * 0.05], 0.076, (_x, Y) => (Math.abs(Y) > 0.19 ? shade(CUT, k) : BARK), 7); }
  { const x = 2.05, z = HD + 0.52, y = FLOOR; box(1.35, 0.06, 0.42, HONEY, x, y + 0.44, z); box(1.35, 0.30, 0.05, HONEY, x, y + 0.76, z - 0.21, 0, -0.12); for (const s of [-1, 1]) box(0.07, 0.44, 0.38, DARK, x + s * 0.58, y + 0.22, z);
    const g = new THREE.PlaneGeometry(0.52, 1.02, 14, 30), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const f = 0.5 - p.getY(i) / 1.02, d = f * 1.02; p.setXYZ(i, p.getX(i), d < 0.30 ? 0.97 - d : d < 0.72 ? 0.49 + 0.012 * Math.sin(p.getX(i) * 20) : 0.49 - (d - 0.72), d < 0.30 ? -0.215 + d * 0.14 : d < 0.72 ? -0.17 + (d - 0.30) * 0.96 : 0.235); } g.computeVertexNormals(); const ix = g.index!.array; add(g, (_x, _y, _z, i) => { const v = Math.floor(ix[Math.floor(i / 6) * 6] / 15); return v % 7 === 2 ? CREAM : v % 7 === 5 ? TEAL : RUST; }, home.clone().multiply(K.at(x - 0.30, y, z)));
    K.mug(...(W(x + 0.42, y + 0.47, z + 0.03).toArray() as [number, number, number]), TEAL); }
  for (const s of [-1, 1]) { const g = new THREE.BoxGeometry(0.085, 1.85, 0.022, 1, 24, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) + 0.22 * Math.max(0, (p.getY(i) - 0.62) / 0.3) ** 2 * 0.5); g.computeVertexNormals(); put(g, (_x, Y) => (Y > 0.34 && Y < 0.44 ? CREAM : TEAL), 0.98 + s * 0.065, FLOOR + 0.94, HD + 0.32, s * 0.05, -0.10, s * 0.03); }
  { const w = W(-0.88, FLOOR + 1.62, HD + 0.36), q = W(0.95, FLOOR, 4.02); bar([-0.88, FLOOR + 1.98, HD + 0.1], [-0.88, FLOOR + 1.98, HD + 0.42], 0.014, IRON); K.lantern(w.x, w.y, w.z, 1.15); K.lantern(q.x, q.y, q.z, 1.1); }
  { const x = -3.75, z = 3.3, wood = shade(HONEY, 1.25); for (const s of [-1, 1]) bar([x, 0.05, z + s * 0.19], [x + 0.32, 1.30, z + s * 0.19], 0.02, IRON); for (let i = 0; i < 4; i++) box(0.022, 1.0, 0.085, wood, x + 0.11, 0.66, z - 0.15 + i * 0.10, 0, 0, -0.25); }
  // Snow banked against the walls.
  for (let i = 0; i < 26; i++) { const back = i < 8, s = i % 2 ? 1 : -1, x = back ? -3.2 + i * 0.9 : s * (HW + 0.45), z = back ? -HD - 0.35 : -2.4 + (i - 8) * 0.24; if (!back && s > 0 && z < -0.4) continue; drift(x, -0.10, z, 0.75 + r() * 0.4, 0.36 + r() * 0.22, 0.70 + r() * 0.35, r() * 3); }
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) drift(s * (1.45 + i * 0.62), -0.08, 4.62 + r() * 0.1, 0.55 + r() * 0.2, 0.24 + r() * 0.10, 0.42);

  // Outside: the fire with seats around it, a wood pile, and warm lights along the porch.
  K.firePit(); K.seats([[2.35, 2.05, 1.75, 0.21]]); K.chair(-1.30, 2.15, 0.10, RUST, shade(RUST, 0.72)); K.chair(-0.55, 2.15, -0.08, TEAL, shade(TEAL, 0.7)); K.table(-0.92, 2.45);
  { const p = fromCabin(7.2, 4.6); K.firewood(p.x, p.z, CABIN.yaw); const t = W(7.2, 0, 4.6), y = groundAt(t.x, t.z) - base; drift(7.2, y + 0.46, 4.6, 0.36, 0.11, 0.30); }
  const eave = EAVE - 0.34; K.lights([W(-HW - 0.35, eave + 0.05, PZ + 0.14), W(PX[1], eave, PZ + 0.14), W(PX[2], eave, PZ + 0.14), W(HW + 0.35, eave + 0.05, PZ + 0.14)]);
  { const a = V(BAY.x, 0, BAY.z), c = Math.cos(BAY.yaw), d = Math.sin(BAY.yaw); for (const s of [-1, 1]) for (const f of [-2.7, 2.9]) { const x = a.x + c * s * 1.95 + d * f, z = a.z - d * s * 1.95 + c * f, y = groundAt(x, z); K.bar(V(x, y - 0.2, z), V(x, y + 0.92, z), 0.042, 0.036, WOOD); K.bar(V(x, y + 0.66, z), V(x, y + 0.78, z), 0.045, 0.045, RUST); add(new THREE.SphereGeometry(0.062, 10, 6), SNOWY, K.at(x, y + 0.94, z)); if (f > 0) K.lantern(x + d * 0.28, groundAt(x, z), z + c * 0.28, 1.1); } }
  // What the car can bump into.
  const at = (x: number, z: number, hx: number, hz: number, hy: number) => { const p = fromCabin(x, z); solids.push({ x: p.x, y: base + hy, z: p.z, hx, hy, hz, yaw: CABIN.yaw }); };
  at(0, 0.98, HW + 0.32, 3.5, 1.7); at(CX, CZ, 0.55, 0.7, 2);
  K.plume(W(CX, TOP - 0.45, CZ), 0, 0, 64, 0);
  return K.finish(W(0.6, 2.35, 5.2), false);
}
