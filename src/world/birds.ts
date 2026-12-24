import * as THREE from 'three';
import { shoreZ } from './surf';
import { groundAt, WIND } from './terrain';

/** `RESTING` gulls settle on the sand; the others stay in the air. */
const RESTING = 6, GULLS = RESTING + 11, KITES = 4, N = GULLS + KITES, clamp = THREE.MathUtils.clamp, damp = THREE.MathUtils.damp;

/** A gull about a metre across, facing +z. `wing` is the distance out along the wing, used by the shader to flap and fold it. */
function birdGeometry() {
  const P: number[] = [], C: number[] = [], W: number[] = [];
  const white = [0.86, 0.86, 0.84], grey = [0.40, 0.43, 0.47], black = [0.035, 0.035, 0.04], beak = [0.80, 0.42, 0.06];
  type V = [number, number, number]; const tri = (a: V, b: V, c: V, col: number[], w = [0, 0, 0]) => { P.push(...a, ...b, ...c); for (let i = 0; i < 3; i++) C.push(...col); W.push(...w); };
  // Body: rings from tail to beak
  const rings: [number, number, number][] = [[-0.30, 0.012, 0.02], [-0.17, 0.055, 0.0], [0.0, 0.082, -0.01], [0.13, 0.066, 0.0], [0.21, 0.045, 0.022], [0.27, 0.047, 0.032], [0.315, 0.022, 0.028]], SEG = 8;
  for (let i = 0; i < rings.length - 1; i++) for (let k = 0; k < SEG; k++) {
    const v = (r: typeof rings[0], q: number): V => [Math.cos((q / SEG) * 6.2832) * r[1], Math.sin((q / SEG) * 6.2832) * r[1] * 0.9 + r[2], r[0]];
    const a = v(rings[i], k), b = v(rings[i], k + 1), c = v(rings[i + 1], k), d = v(rings[i + 1], k + 1); tri(a, c, b, white); tri(b, c, d, white);
  }
  tri([-0.014, 0.028, 0.31], [0.014, 0.028, 0.31], [0, 0.016, 0.385], beak); tri([0, 0.04, 0.31], [-0.014, 0.022, 0.31], [0, 0.016, 0.385], beak);
  tri([-0.02, 0.022, -0.22], [0.02, 0.022, -0.22], [0.095, 0.02, -0.41], white); tri([-0.02, 0.022, -0.22], [0.095, 0.02, -0.41], [-0.095, 0.02, -0.41], white);
  // Wings: leading and trailing edge at stations out to the tip; swept back past the wrist
  const st: [number, number, number][] = [[0.045, 0.125, -0.085], [0.18, 0.155, -0.075], [0.32, 0.165, -0.05], [0.46, 0.115, -0.065], [0.58, 0.035, -0.095], [0.70, -0.085, -0.125]];
  for (const s of [-1, 1]) for (let i = 0; i < st.length - 1; i++) {
    const [x0, l0, t0] = st[i], [x1, l1, t1] = st[i + 1], c = i > 3 ? black : grey, y = 0.045, arch = (x: number) => y + 0.03 * Math.sin((x / 0.7) * 3.1);
    const a: V = [s * x0, arch(x0), l0], b: V = [s * x0, arch(x0) - 0.012, t0], d: V = [s * x1, arch(x1), l1], e: V = [s * x1, arch(x1) - 0.012, t1], w0 = s * x0, w1 = s * x1;
    if (s > 0) { tri(a, d, b, c, [w0, w1, w0]); tri(b, d, e, i > 2 ? c : grey, [w0, w1, w1]); } else { tri(a, b, d, c, [w0, w0, w1]); tri(b, e, d, i > 2 ? c : grey, [w0, w1, w1]); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('wing', new THREE.Float32BufferAttribute(W, 1));
  g.computeVertexNormals(); return g;
}
const FLAP_PARS = 'attribute float wing; attribute vec3 pose;\n'; // pose: flap phase, flap size, 0 flying to 1 folded
const FLAP = /* glsl */ `
if(abs(wing)>0.05){
  float w=abs(wing), sd=sign(wing), f=pose.z, inner=min(w,0.32), outer=max(w-0.32,0.0);
  float a=(0.13+pose.y*0.85*sin(pose.x))*(1.0-f), b=a+(0.02+pose.y*0.75*sin(pose.x-1.1))*(1.0-f); // the hand lags behind the arm
  vec3 open=vec3(sd*(cos(a)*inner+cos(b)*outer),position.y+sin(a)*inner+sin(b)*outer,position.z);
  float chord=clamp((0.16-position.z)/0.27,0.0,1.0); // folded, the wing lies back along the body like a roof
  vec3 fold=vec3(sd*(0.012+0.085*chord*(1.0-0.9*w)),0.088-0.055*chord-0.05*w,0.13-w*0.62);
  transformed=mix(open,fold,f);
}`;

type State = 'ground' | 'fly' | 'land';
interface Bird { p: THREE.Vector3; v: THREE.Vector3; yaw: number; bank: number; pitch: number; state: State; timer: number; phase: number; flap: number; fold: number; ring: number; high: number; spin: number; spot: THREE.Vector3; kite: boolean; scale: number; /** 1 while it is gone for the night */ away: number }

export class Birds {
  mesh: THREE.InstancedMesh; list: Bird[] = []; private pose: THREE.InstancedBufferAttribute; private t = 0; private M = new THREE.Matrix4(); private Q = new THREE.Quaternion(); private E = new THREE.Euler(0, 0, 0, 'YXZ'); private S = new THREE.Vector3(); private want = new THREE.Vector3();
  private centre = new THREE.Vector3(); private flock = new THREE.Vector3();
  constructor(car: THREE.Vector3) {
    const g = birdGeometry(); this.pose = new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3).setUsage(THREE.DynamicDrawUsage); g.setAttribute('pose', this.pose);
    const patch = (m: THREE.Material) => { m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${FLAP_PARS}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${FLAP}`); }; return m; };
    this.mesh = new THREE.InstancedMesh(g, patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, side: THREE.DoubleSide })), N);
    this.mesh.customDepthMaterial = patch(new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }));
    this.mesh.castShadow = true; this.mesh.frustumCulled = false;
    this.pickSpot(car, 20);
    for (let i = 0; i < N; i++) {
      const kite = i >= GULLS, rest = i < RESTING, b: Bird = { p: new THREE.Vector3(), v: new THREE.Vector3(), yaw: Math.random() * 6.28, bank: 0, pitch: 0, state: rest ? 'ground' : 'fly', timer: 0, phase: Math.random() * 6.28, flap: 0, fold: rest ? 1 : 0, ring: kite ? 13 + Math.random() * 9 : 9 + Math.random() * 15, high: kite ? 8 + Math.random() * 5 : 3.5 + Math.random() * 5, spin: Math.random() < 0.7 ? 1 : -1, spot: new THREE.Vector3(), kite, scale: kite ? 1.0 + Math.random() * 0.15 : 0.62 + Math.random() * 0.13, away: 0 };
      if (kite) b.spin = 1; this.seat(b);
      if (rest) b.p.copy(b.spot); else { const a = Math.random() * 6.28; b.p.set(car.x + Math.cos(a) * 26, groundAt(car.x, car.z) + b.high, car.z + Math.sin(a) * 26); b.v.set(-Math.sin(a) * 8, 0, Math.cos(a) * 8); }
      this.list.push(b); this.mesh.setColorAt(i, new THREE.Color().setRGB(...(kite ? [0.20, 0.125, 0.075] : [1, 1, 1]) as [number, number, number]));
    }
  }
  /** Choose the next stretch of beach for the flock to rest on, clear of the car. */
  private pickSpot(car: THREE.Vector3, away = 34 + Math.random() * 26) { const x = clamp(car.x + (Math.random() < 0.5 ? -1 : 1) * away, -285, 285); this.flock.set(x, 0, shoreZ(x) - 15); }
  private seat(b: Bird) { const x = this.flock.x + (Math.random() - 0.5) * 17, z = shoreZ(x) - 11.5 - Math.random() * 8; b.spot.set(x, groundAt(x, z) + 0.07, z); }

  /** At dusk the six on the beach settle down to sleep; the rest fly off along the coast and come back at dawn. */
  update(dt: number, car: THREE.Vector3, speed: number, gust: number, dark: number) {
    this.t += dt; if (dt <= 0) return;
    const inland = car.z - shoreZ(car.x), beach = clamp((inland + 150) / 90, 0, 1);
    // Gulls wheel over the surf near the car and stay behind when it heads deep into the desert.
    this.centre.set(car.x, 0, shoreZ(car.x) - 6 - 0.35 * clamp(-inland, 0, 70));
    if (Math.abs(this.flock.x - car.x) > 110) this.pickSpot(car);
    const scare = this.list.some((b) => b.state === 'ground' && b.p.distanceToSquared(car) < (7 + Math.abs(speed) * 0.75) ** 2 && Math.abs(speed) > 1.2);
    if (scare) this.pickSpot(car);
    this.list.forEach((b, i) => {
      const leave = i >= RESTING && dark > 0.3 + (0.6 * i) / N;
      if (b.away === 1) {
        if (leave) { this.mesh.setMatrixAt(i, this.M.compose(b.p, this.Q, this.S.setScalar(0))); return; }
        const s = i % 2 ? 1 : -1; b.p.set(car.x + s * 85, 15 + (i % 4), shoreZ(car.x + s * 85) + 8); b.v.set(-s * 8, 0, 0); b.away = 0.99;
      }
      b.away = leave ? (Math.hypot(b.p.x - car.x, b.p.z - car.z) > 75 ? Math.min(1, b.away + dt * 0.8) : b.away) : Math.max(0, b.away - dt * 0.8);
      if (b.state === 'ground') {
        const d = Math.hypot(b.p.x - car.x, b.p.z - car.z);
        if ((d < 7 + Math.abs(speed) * 0.75 && Math.abs(speed) > 1.2) || d < 4 || (scare && Math.random() < dt * 5) || d > 125) { // panic spreads through the flock
          b.state = 'fly'; b.timer = 9 + Math.random() * 12; const k = Math.max(d, 0.5); b.v.set(((b.p.x - car.x) / k) * 5 + (Math.random() - 0.5) * 3, 4.2 + Math.random() * 1.6, ((b.p.z - car.z) / k) * 5 + (Math.random() - 0.5) * 3); b.flap = 1;
        } else { // face the wind; take a few steps now and then
          b.timer -= dt; if (b.timer < 0) { b.timer = (1.5 + Math.random() * 5) * (1 + 5 * dark); b.yaw = Math.atan2(-WIND.x, -WIND.y) + (Math.random() - 0.5) * 1.5; }
          if (b.timer < 0.5 && i % 3 && dark < 0.5) { b.p.x += Math.sin(b.yaw) * 0.7 * dt; b.p.z += Math.cos(b.yaw) * 0.7 * dt; } b.p.y = groundAt(b.p.x, b.p.z) + 0.07;
          b.v.set(0, 0, 0); b.fold = damp(b.fold, 1, 5, dt); b.bank = b.pitch = b.flap = 0;
        }
      }
      if (b.state !== 'ground') {
        const cruise = b.kite ? 6.5 : 8.5, w = this.want; let climb = 0;
        if (b.state === 'land') {
          w.copy(b.spot).sub(b.p); const d = Math.hypot(w.x, w.z), sp = clamp(d * 0.75, 1.0, cruise); w.y = clamp(-(b.p.y - b.spot.y - d * 0.28) * 1.4, -3.4, 1.5); const k = sp / Math.max(d, 0.01); w.x *= k; w.z *= k;
          if (d < 0.5 && b.p.y - b.spot.y < 0.35) { b.state = 'ground'; b.p.copy(b.spot); b.timer = 1 + Math.random() * 3; }
          else if (Math.hypot(b.spot.x - car.x, b.spot.z - car.z) < 12) { b.state = 'fly'; b.timer = 6 + Math.random() * 8; }
        } else {
          // Circle a slowly drifting centre: head for a point further round the ring.
          const cx = (b.kite ? car.x + 10 * Math.sin(this.t * 0.05 + i) : this.centre.x + 22 * Math.sin(this.t * 0.07 + i * 0.9)), cz = (b.kite ? Math.min(car.z + 8 * Math.cos(this.t * 0.04 + i), shoreZ(car.x) - 45) : this.centre.z + 9 * Math.sin(this.t * 0.11 + i * 1.7));
          const a = Math.atan2(b.p.z - cz, b.p.x - cx) + b.spin * 0.75; const tx = cx + Math.cos(a) * b.ring, tz = cz + Math.sin(a) * b.ring, ty = Math.max(groundAt(b.p.x, b.p.z), 0) + b.high + 1.6 * Math.sin(this.t * 0.4 + i * 2.1);
          w.set(tx - b.p.x, 0, tz - b.p.z).normalize().multiplyScalar(cruise); climb = clamp((ty - b.p.y) * 0.6, -2, 3); w.y = climb;
          if (leave) w.set((i % 2 ? 1 : -1) * cruise * 1.1, clamp((13 + (i % 4) - b.p.y) * 0.5, -1, 2.2), clamp((shoreZ(b.p.x) + 8 - b.p.z) * 0.1, -3, 3)); else if (dark > 0.4 && b.timer > 6) b.timer = 6;
          b.timer -= dt; if (!b.kite && b.timer < 0) { if (i < RESTING && beach > 0.6 && Math.hypot(this.flock.x - car.x, this.flock.z - car.z) > 20) { b.state = 'land'; this.seat(b); } else b.timer = 5; }
        }
        for (const o of this.list) if (o !== b && o.state !== 'ground') { const dx = b.p.x - o.p.x, dy = b.p.y - o.p.y, dz = b.p.z - o.p.z, q = dx * dx + dy * dy + dz * dz; if (q < 5 && q > 1e-4) { const k = (5 - q) * 0.5; w.x += dx * k; w.y += dy * k * 0.5; w.z += dz * k; } }
        const turn = b.state === 'land' ? 2.6 : b.kite ? 0.9 : 1.5, ox = b.v.x, oz = b.v.z; b.v.lerp(w, 1 - Math.exp(-turn * dt));
        const h = Math.hypot(b.v.x, b.v.z) || 1, side = ((b.v.x - ox) * b.v.z - (b.v.z - oz) * b.v.x) / h / dt; // sideways pull sets the bank
        b.p.addScaledVector(b.v, dt); b.p.y += (gust - 0.4) * Math.sin(this.t * 3.1 + i * 1.3) * 0.5 * dt;
        const floor = Math.max(groundAt(b.p.x, b.p.z), 0.4) + (b.state === 'land' ? 0.12 : 0.5); if (b.p.y < floor) { b.p.y = floor; b.v.y = Math.max(b.v.y, 0.5); }
        b.yaw = Math.atan2(b.v.x, b.v.z); b.bank = damp(b.bank, clamp(-side * 0.13, -0.95, 0.95), 4, dt); b.pitch = damp(b.pitch, clamp(-b.v.y * 0.07, -0.5, 0.35), 4, dt);
        const beat = Math.sin(this.t * 0.8 + i * 4.7) > 0.45 ? 0.55 : 0; // bursts of flapping between glides
        const effort = b.state === 'land' ? (h < 4 ? 0.85 : 0.1) : clamp(b.v.y * 0.32, 0, 1) + (b.kite ? beat * 0.25 : beat); b.flap = damp(b.flap, clamp(effort, 0, 1), 5, dt); b.fold = damp(b.fold, 0, 9, dt);
      }
      b.phase += dt * (b.kite ? 9 : 15 + b.flap * 9);
      this.E.set(b.pitch, b.yaw, b.bank); this.mesh.setMatrixAt(i, this.M.compose(b.p, this.Q.setFromEuler(this.E), this.S.setScalar(b.scale * (1 - b.away)))); this.pose.setXYZ(i, b.phase, b.flap, b.fold);
    });
    this.mesh.instanceMatrix.needsUpdate = true; this.pose.needsUpdate = true;
  }
}
