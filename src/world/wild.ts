import * as THREE from 'three';
import { crowd, type P3, Shape } from './shape';
import { CABIN, lake, road } from './snowland';
import { groundAt } from './terrain';

const { clamp, damp } = THREE.MathUtils, turn = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const WINTER: P3 = [0.235, 0.172, 0.122], PALE: P3 = [0.54, 0.49, 0.42], DUSK: P3 = [0.055, 0.040, 0.032], HORN: P3 = [0.36, 0.27, 0.18];

/** A deer in its winter coat, 1 m at the shoulder, facing +z. `limb`: what it belongs to (1 leg, 3 neck, 4 head), then phase or weight, the pivot, and the height of the knee. */
function deerShape(stag: boolean, COAT: P3 = WINTER) {
  const s = new Shape(), m = stag ? 1.42 : 1.08, body = (_x: number, y: number, z: number): P3 => { const under = THREE.MathUtils.smoothstep(0.90 - y, 0, 0.14), rump = THREE.MathUtils.smoothstep(-0.56 - z, 0, 0.08) * THREE.MathUtils.smoothstep(y, 0.78, 0.9), k = Math.max(under * 0.75, rump), n = 0.92 + 0.16 * Math.sin(z * 23 + y * 31); return COAT.map((c, i) => (c + (PALE[i] - c) * k) * n) as P3; };
  s.tube([[0, 1.00, -0.70, 0.03, 0.05], [0, 0.98, -0.63, 0.115, 0.15], [0, 0.96, -0.45, 0.172, 0.225], [0, 0.93, -0.18, 0.182, 0.225], [0, 0.915, 0.10, 0.185, 0.240], [0, 0.94, 0.32, 0.170, 0.252], [0, 0.99, 0.48, 0.125, 0.205], [0, 1.03, 0.58, 0.05, 0.10]], body, () => [0, 0, 0, 0], 14);
  s.tube([[0, 0.98, 0.36, 0.11 * m, 0.19 * m], [0, 1.11, 0.52, 0.092 * m, 0.150 * m], [0, 1.27, 0.66, 0.070 * m, 0.112 * m], [0, 1.44, 0.77, 0.056 * m, 0.082 * m], [0, 1.54, 0.83, 0.048, 0.064]], (_x, y, z) => { const k = z - 0.62 - (y - 1.2) * 0.62 > 0.05 ? 0.55 : 0; return COAT.map((c, i) => c * 0.95 + (PALE[i] - c) * k) as P3; }, (_x, _y, _z, a) => [3, Math.min(1, a * 1.6), 0.42, 1.0], 12);
  const head = (): [number, number, number, number] => [4, 1, 0.84, 1.54];
  s.tube([[0, 1.565, 0.77, 0.035, 0.045], [0, 1.585, 0.84, 0.062, 0.070], [0, 1.575, 0.92, 0.064, 0.068], [0, 1.535, 1.02, 0.044, 0.050], [0, 1.495, 1.12, 0.032, 0.036], [0, 1.480, 1.165, 0.026, 0.026]], (_x, y, z) => (z > 1.145 ? DUSK : z > 1.08 && y < 1.49 ? PALE : [COAT[0] * 1.05, COAT[1] * 1.02, COAT[2]]), head, 12);
  for (const x of [-1, 1]) {
    s.tube([[x * 0.045, 1.625, 0.80, 0.012, 0.014], [x * 0.105, 1.675, 0.775, 0.036, 0.010], [x * 0.160, 1.700, 0.755, 0.030, 0.008], [x * 0.205, 1.712, 0.742, 0.005, 0.004]], [COAT[0] * 0.8, COAT[1] * 0.8, COAT[2] * 0.8], head, 8, [0, 1, 0]);
    s.tube([[x * 0.050, 1.593, 0.905, 0.004, 0.004], [x * 0.059, 1.594, 0.915, 0.014, 0.014], [x * 0.055, 1.592, 0.930, 0.004, 0.004]], [0.008, 0.007, 0.007], head, 7);
    const lx = x * 0.088, f = x > 0 ? 0 : Math.PI, leg = (_x: number, y: number): P3 => { const k = clamp((0.62 - y) / 0.3, 0, 1); return y < 0.055 ? [0.03, 0.026, 0.024] : [COAT[0] * (1 - 0.35 * k), COAT[1] * (1 - 0.35 * k), COAT[2] * (1 - 0.3 * k)]; };
    s.tube([[lx, 0.98, 0.36, 0.055, 0.105], [lx, 0.80, 0.37, 0.050, 0.075], [lx, 0.63, 0.385, 0.033, 0.044], [lx, 0.47, 0.390, 0.027, 0.031], [lx, 0.40, 0.385, 0.020, 0.023], [lx, 0.18, 0.380, 0.018, 0.021], [lx, 0.075, 0.385, 0.022, 0.026], [lx, 0, 0.400, 0.023, 0.036]], leg, () => [1, f, 0.37, 0.47], 9);
    s.tube([[lx, 1.02, -0.44, 0.060, 0.150], [lx, 0.84, -0.42, 0.064, 0.125], [lx, 0.66, -0.43, 0.043, 0.070], [lx, 0.53, -0.505, 0.029, 0.040], [lx, 0.46, -0.52, 0.023, 0.030], [lx, 0.20, -0.49, 0.019, 0.022], [lx, 0.075, -0.48, 0.022, 0.026], [lx, 0, -0.462, 0.023, 0.036]], leg, () => [2, f + 2.2, -0.43, 0.52], 9);
    if (stag) { // antlers: one long curving beam each side, with four points
      const beam: [number, number, number, number, number][] = [[x * 0.035, 1.64, 0.825, 0.017, 0.017], [x * 0.075, 1.75, 0.775, 0.015, 0.015], [x * 0.165, 1.90, 0.730, 0.0135, 0.0135], [x * 0.250, 2.06, 0.750, 0.012, 0.012], [x * 0.275, 2.21, 0.820, 0.009, 0.009], [x * 0.250, 2.33, 0.890, 0.003, 0.003]]; s.tube(beam, HORN, head, 7);
      for (const [a, b] of [[[0.050, 1.69, 0.80], [0.085, 1.77, 0.96]], [[0.120, 1.83, 0.75], [0.165, 1.96, 0.89]], [[0.215, 1.99, 0.735], [0.330, 2.14, 0.690]], [[0.268, 2.14, 0.785], [0.375, 2.27, 0.790]]]) s.tube([[x * a[0], a[1], a[2], 0.011, 0.011], [x * (a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - 0.012, (a[2] + b[2]) / 2 + 0.012, 0.009, 0.009], [x * b[0], b[1], b[2], 0.002, 0.002]], HORN, head, 6);
    }
  }
  s.tube([[0, 1.04, -0.66, 0.030, 0.020], [0, 0.98, -0.74, 0.042, 0.026], [0, 0.88, -0.77, 0.010, 0.008]], PALE, () => [0, 0, 0, 0], 8);
  return s.build();
}
// pose: where it is in its stride, how long the stride is, how far the head is down, how far it is turned
const MOVE = /* glsl */ `
if(limb.x>0.5&&limb.x<2.5){
  float ph=pose.x+limb.y, k=smoothstep(limb.w+0.05,limb.w-0.07,transformed.y), b=pose.y*(limb.x<1.5?1.25:-1.05)*max(0.0,cos(ph))*k, kz=limb.x<1.5?0.388:-0.515; vec2 q=transformed.yz-vec2(limb.w,kz); q=vec2(q.x*cos(b)-q.y*sin(b),q.x*sin(b)+q.y*cos(b)); transformed.yz=q+vec2(limb.w,kz);
  float a=-pose.y*0.62*sin(ph)*smoothstep(1.0,0.82,transformed.y); q=transformed.yz-vec2(0.90,limb.z); transformed.yz=vec2(q.x*cos(a)-q.y*sin(a),q.x*sin(a)+q.y*cos(a))+vec2(0.90,limb.z);
} else if(limb.x>2.5){
  if(limb.x>3.5){ float a=-pose.z*0.95; vec2 q=transformed.yz-vec2(1.54,0.84); transformed.yz=vec2(q.x*cos(a)-q.y*sin(a),q.x*sin(a)+q.y*cos(a))+vec2(1.54,0.84); }
  float a=pose.z*1.72*limb.y; vec2 q=transformed.yz-vec2(1.0,0.42); transformed.yz=vec2(q.x*cos(a)-q.y*sin(a),q.x*sin(a)+q.y*cos(a))+vec2(1.0,0.42);
  float t=pose.w*limb.y; q=transformed.xz-vec2(0.0,0.42); transformed.xz=vec2(q.x*cos(t)+q.y*sin(t),-q.x*sin(t)+q.y*cos(t))+vec2(0.0,0.42);
}`;

/** Where a herd lives, if not by the frozen lake. */
export interface Range { home: { x: number; z: number }; water(x: number, z: number): number; good(x: number, z: number): boolean; coat: P3 }
interface One { x: number; z: number; yaw: number; go: number; phase: number; stride: number; down: number; look: number; wait: number; want: number; tx: number; tz: number; scale: number; busy: boolean }
/** A small herd that grazes near the lake, looks up when a car comes near, and bounds off into the trees. */
export class Deer {
  mesh = new THREE.Group(); list: One[] = []; /** true while they run */ alarm = 0; private skins; private t = 0; private M = new THREE.Matrix4(); private Q = new THREE.Quaternion(); private E = new THREE.Euler(0, 0, 0, 'YXZ'); private home = { x: -59, z: 28 };
  constructor(private trunks: { x: number; z: number }[], private range?: Range) {
    if (range) this.home = { ...range.home };
    const look = { roughness: 0.92 }; this.skins = [crowd(deerShape(true, range?.coat), 1, look, '', MOVE), crowd(deerShape(false, range?.coat), 4, look, '', MOVE)]; for (const s of this.skins) this.mesh.add(s.mesh);
    for (let i = 0; i < 5; i++) { const a = i * 1.3, d = i ? 3 + i * 0.8 : 0, o: One = { x: this.home.x + Math.cos(a) * d, z: this.home.z + Math.sin(a) * d * 0.7, yaw: 1.2 + i * 1.1, go: 0, phase: i, stride: 0, down: i % 2, look: 0, wait: 2 + i * 1.5, want: i % 2, tx: 0, tz: 0, scale: [1.12, 0.94, 0.98, 0.90, 0.68][i], busy: false }; o.tx = o.x; o.tz = o.z; this.list.push(o); }
  }
  private water(x: number, z: number) { return this.range ? this.range.water(x, z) : lake(x, z); }
  private good(x: number, z: number) { return this.range ? this.range.good(x, z) : lake(x, z) > 9 && Math.abs(road(x, z)) > 16 && Math.hypot(x, z + 150) < 190 && Math.hypot(x - CABIN.x, z - CABIN.z) > 26; }
  /** Somewhere quiet, preferably straight away from the car. */
  private flee(car: THREE.Vector3, near: number, span: number) {
    let best = -1e9; const h = { ...this.home }; for (let i = 0; i < 40; i++) { const a = Math.random() * 6.283, d = near + Math.random() * span, x = h.x + Math.cos(a) * d, z = h.z + Math.sin(a) * d; if (!this.good(x, z)) continue; const away = Math.hypot(x - car.x, z - car.z), mid = this.water((x + h.x) / 2, (z + h.z) / 2) < 3 ? 40 : 0, s = Math.min(away, 95) - mid - Math.random() * 15; if (s > best) { best = s; this.home.x = x; this.home.z = z; } }
  }
  update(dt: number, car: THREE.Vector3, speed: number) {
    if (dt <= 0) return; this.t += dt; this.alarm = Math.max(0, this.alarm - dt); let near = 1e9; for (const o of this.list) near = Math.min(near, Math.hypot(o.x - car.x, o.z - car.z)); const fast = Math.abs(speed);
    if (this.alarm < 2 && near < 11 + fast * 1.15 && (fast > 1.5 || near < 7)) { this.flee(car, 45, 50); this.alarm = 9; this.list.forEach((o, i) => { o.busy = true; o.wait = i * 0.12 + Math.random() * 0.15; o.tx = this.home.x + (Math.random() - 0.5) * 12; o.tz = this.home.z + (Math.random() - 0.5) * 12; }); }
    if (near > 175) { this.home.x = car.x; this.home.z = car.z; this.flee(car, 85, 40); if (this.good(this.home.x, this.home.z)) for (const o of this.list) { o.x = o.tx = this.home.x + (Math.random() - 0.5) * 12; o.z = o.tz = this.home.z + (Math.random() - 0.5) * 12; o.busy = false; } }
    this.list.forEach((o, i) => {
      const dx = o.tx - o.x, dz = o.tz - o.z, d = Math.hypot(dx, dz), cx = o.x - car.x, cz = o.z - car.z, cd = Math.hypot(cx, cz), wary = cd < 34 && fast > 0.8; o.wait -= dt; let pace = 0;
      if (o.busy) { if (o.wait < 0) { pace = d > 9 ? 9.2 + (cd < 16 ? 3.5 : 0) : 3; if (d < 2.5) { o.busy = false; o.wait = 3 + Math.random() * 4; o.want = 0; } } }
      else if (o.wait < 0) { o.wait = 4 + Math.random() * 9; if (Math.random() < 0.4) { const x = this.home.x + (Math.random() - 0.5) * 17, z = this.home.z + (Math.random() - 0.5) * 17; if (this.water(x, z) > 5) { o.tx = x; o.tz = z; } } o.want = Math.random() < 0.62 ? 1 : 0; }
      if (!o.busy && d > 1.2 && !wary) pace = 0.85;
      if (pace > 0) {
        let wx = dx / d, wz = dz / d; for (const p of this.trunks) { const ex = o.x - p.x, ez = o.z - p.z, q = ex * ex + ez * ez; if (q < 12 && q > 0.01) { const k = (12 - q) / 12 / Math.sqrt(q); wx += ex * k * 1.4; wz += ez * k * 1.4; } } // round the trees
        for (const p of this.list) if (p !== o) { const ex = o.x - p.x, ez = o.z - p.z, q = ex * ex + ez * ez; if (q < 4 && q > 0.01) { wx += ex * 0.35; wz += ez * 0.35; } }
        const l = this.water(o.x, o.z); if (l < 7) { const gx = this.water(o.x + 1, o.z) - l, gz = this.water(o.x, o.z + 1) - l; wx += gx * (7 - l) * 0.4; wz += gz * (7 - l) * 0.4; } if (o.busy && cd < 18) { wx += (cx / cd) * 1.2; wz += (cz / cd) * 1.2; }
        o.yaw += clamp(turn(Math.atan2(wx, wz) - o.yaw), -1, 1) * Math.min(1, dt * (o.busy ? 5 : 2));
      }
      o.go = damp(o.go, pace, pace > o.go ? 3 : 4, dt); o.x += Math.sin(o.yaw) * o.go * dt; o.z += Math.cos(o.yaw) * o.go * dt; if (cd < 2.6 && cd > 0.01) { o.x += (cx / cd) * (2.6 - cd); o.z += (cz / cd) * (2.6 - cd); }
      const run = clamp((o.go - 2) / 6, 0, 1); o.phase += dt * (o.go < 0.05 ? 0 : 3.2 + o.go * 0.95); o.stride = damp(o.stride, clamp(o.go * 0.62, 0, 0.55) + 0.55 * run, 6, dt);
      o.down = damp(o.down, wary || o.busy || o.go > 0.4 ? (run > 0.3 ? 0.16 : 0) : o.want, wary ? 6 : 1.7, dt); o.look = damp(o.look, wary && !o.busy ? clamp(turn(Math.atan2(-cx, -cz) - o.yaw), -1.25, 1.25) : 0.16 * Math.sin(this.t * 0.5 + i * 2) * (1 - o.down), 4, dt);
      const y = groundAt(o.x, o.z), fx = Math.sin(o.yaw), fz = Math.cos(o.yaw), tilt = Math.atan2(groundAt(o.x + fx * 0.6, o.z + fz * 0.6) - groundAt(o.x - fx * 0.6, o.z - fz * 0.6), 1.2), hop = run * Math.max(0, Math.sin(o.phase + 0.6)) * 0.30;
      this.E.set(-tilt - run * 0.16 * Math.cos(o.phase + 0.6), o.yaw, 0); const s = this.skins[i ? 1 : 0], k = i ? i - 1 : 0; s.mesh.setMatrixAt(k, this.M.compose(new THREE.Vector3(o.x, y - 0.10 + hop + (1 - run) * 0.012 * Math.sin(o.phase * 2) * Math.min(1, o.go), o.z), this.Q.setFromEuler(this.E), new THREE.Vector3().setScalar(o.scale))); s.pose.setXYZW(k, o.phase, o.stride, o.down, o.look);
    });
    for (const s of this.skins) { s.mesh.instanceMatrix.needsUpdate = true; s.pose.needsUpdate = true; }
  }
}

/** A golden eagle with its wings spread, facing +z. */
function eagleShape() {
  const s = new Shape(), brown: P3 = [0.075, 0.046, 0.028], gold: P3 = [0.30, 0.185, 0.085], none = (): [number, number, number, number] => [0, 0, 0, 0];
  s.tube([[0, 0.02, -0.34, 0.02, 0.02], [0, 0.01, -0.20, 0.075, 0.06], [0, 0, 0.02, 0.105, 0.09], [0, 0.015, 0.20, 0.080, 0.075], [0, 0.035, 0.32, 0.050, 0.052], [0, 0.045, 0.39, 0.052, 0.050], [0, 0.040, 0.45, 0.030, 0.032]], (_x, _y, z) => (z > 0.24 ? gold : brown), none, 10);
  s.tube([[0, 0.045, 0.44, 0.020, 0.024], [0, 0.036, 0.49, 0.013, 0.016], [0, 0.012, 0.515, 0.003, 0.005]], [0.42, 0.29, 0.05], none, 7);
  s.tube([[0, 0.02, -0.24, 0.045, 0.014], [0, 0.018, -0.42, 0.125, 0.009], [0, 0.016, -0.56, 0.165, 0.005], [0, 0.015, -0.60, 0.13, 0.003]], (_x, _y, z) => (z < -0.54 ? [0.035, 0.024, 0.018] : [0.17, 0.125, 0.09]), none, 8);
  for (const x of [-1, 1]) {
    const tag = (X: number): [number, number, number, number] => [1, Math.abs(X), x, 0];
    s.tube([[x * 0.05, 0.04, 0.06, 0.16, 0.030], [x * 0.25, 0.05, 0.075, 0.185, 0.024], [x * 0.50, 0.055, 0.09, 0.180, 0.018], [x * 0.75, 0.05, 0.07, 0.165, 0.013], [x * 0.92, 0.045, 0.03, 0.120, 0.009]], (_x, _y, z) => (z > 0.10 ? [0.16, 0.10, 0.055] : brown), tag, 10, [0, 0, 1]);
    for (let i = 0; i < 6; i++) { const a = 0.55 - i * 0.24, L = 0.36 - Math.abs(i - 2) * 0.035, bx = 0.86 + 0.02 * i, bz = 0.10 - i * 0.045; s.tube([[x * bx, 0.045, bz, 0.030, 0.006], [x * (bx + Math.cos(a) * L * 0.6), 0.055, bz + Math.sin(a) * L * 0.6 - 0.03, 0.027, 0.004], [x * (bx + Math.cos(a) * L), 0.085, bz + Math.sin(a) * L - 0.06, 0.006, 0.002]], [0.032, 0.022, 0.016], tag, 6, [0, 0, 1]); }
  }
  return s.build();
}
const FLAP = /* glsl */ `if(limb.x>0.5){ float w=limb.y, in1=min(w,0.5), out1=max(w-0.5,0.0), a=0.13+pose.y*0.62*sin(pose.x), b=a+0.05+pose.y*0.60*sin(pose.x-1.0), y0=position.y; transformed.x=limb.z*(cos(a)*in1+cos(b)*out1); transformed.y=y0+sin(a)*in1+sin(b)*out1; }`;
/** Two eagles turning in wide circles over the valley by day. */
export class Eagles {
  mesh; list: { p: THREE.Vector3; a: number; phase: number; flap: number; bank: number }[] = []; private pose; private t = 0; private c = new THREE.Vector3(); private away = 0; private M = new THREE.Matrix4(); private Q = new THREE.Quaternion(); private E = new THREE.Euler(0, 0, 0, 'YXZ');
  constructor(car: THREE.Vector3) { const { mesh, pose } = crowd(eagleShape(), 2, { roughness: 0.85 }, '', FLAP); this.mesh = mesh; this.pose = pose; this.c.set(car.x - 10, 0, car.z - 45); for (let i = 0; i < 2; i++) this.list.push({ p: new THREE.Vector3(), a: i * 2.6, phase: 0, flap: 0, bank: 0 }); }
  update(dt: number, car: THREE.Vector3, dark: number, storm: number) {
    this.t += dt; this.away = damp(this.away, dark > 0.4 || storm > 0.3 ? 1 : 0, 0.5, dt); this.mesh.visible = this.away < 0.98; const far = Math.hypot(car.x - this.c.x, car.z - this.c.z); if (far > 30) { const k = Math.min(1, dt * 0.10); this.c.x += (car.x - this.c.x) * k; this.c.z += (car.z - this.c.z) * k; }
    this.list.forEach((b, i) => {
      const R = i ? 34 : 24, v = i ? 9 : 8; b.a += (dt * v) / R; const x = this.c.x + Math.cos(b.a) * R + 6 * Math.sin(this.t * 0.07 + i), z = this.c.z + Math.sin(b.a) * R * 0.85, want = Math.max(groundAt(x, z), this.c.y) + (i ? 19 : 14) + 2.5 * Math.sin(this.t * 0.13 + i * 2) + this.away * 30;
      b.p.set(x, b.p.y ? damp(b.p.y, want, 0.5, dt) : want, z); const beat = Math.sin(this.t * 0.42 + i * 2.5) > 0.80 ? 0.75 : 0; b.flap = damp(b.flap, beat, 2.5, dt); b.phase += dt * 7.5;
      this.E.set(-0.02, -b.a, 0.36 + 0.05 * Math.sin(this.t * 0.8 + i)); this.mesh.setMatrixAt(i, this.M.compose(b.p, this.Q.setFromEuler(this.E), new THREE.Vector3().setScalar(0.92 * (1 - this.away)))); this.pose.setXYZW(i, b.phase, b.flap + 0.03 * Math.sin(this.t * 2.1 + i), 0, 0);
    });
    this.mesh.instanceMatrix.needsUpdate = true; this.pose.needsUpdate = true;
  }
}
