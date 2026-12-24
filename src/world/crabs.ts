import * as THREE from 'three';
import { crowd, Shape, type P3 } from './shape';
import { shoreZ } from './surf';
import { groundAt, groundNormal } from './terrain';

const N = 12, damp = THREE.MathUtils.damp, clamp = THREE.MathUtils.clamp;

/** A beach crab, shell about 16 cm across, facing +z. It walks along x. limb: step phase, how far out along the leg, side, 1 for a claw. */
function crabGeometry() {
  const s = new Shape(), red: P3 = [0.60, 0.17, 0.055], pale: P3 = [0.74, 0.46, 0.26], black: P3 = [0.012, 0.010, 0.010], still = (): [number, number, number, number] => [0, 0, 0, 0];
  s.tube([[0, 0.062, -0.062, 0.035, 0.014], [0, 0.066, -0.048, 0.060, 0.027], [0, 0.070, -0.015, 0.082, 0.037], [0, 0.071, 0.020, 0.088, 0.037], [0, 0.068, 0.048, 0.074, 0.028], [0, 0.064, 0.060, 0.050, 0.013]], (x, y, z) => { const k = clamp((y - 0.045) / 0.045, 0, 1) * (0.85 + 0.3 * Math.abs(Math.sin(x * 60) * Math.cos(z * 55))); return [pale[0] + (red[0] - pale[0]) * k, pale[1] + (red[1] - pale[1]) * k, pale[2] + (red[2] - pale[2]) * k]; }, still, 14);
  for (const e of [-1, 1]) {
    s.tube([[e * 0.030, 0.085, 0.050, 0.006, 0.006], [e * 0.036, 0.120, 0.058, 0.005, 0.005]], pale, still, 5); s.tube([[e * 0.036, 0.116, 0.058, 0.006, 0.006], [e * 0.037, 0.127, 0.059, 0.011, 0.011], [e * 0.038, 0.138, 0.060, 0.006, 0.006]], black, still, 6);
    for (let i = 0; i < 4; i++) { // each leg rises to a knee, then comes down to a point
      const z0 = 0.034 - i * 0.026, z1 = 0.075 - i * 0.058, ph = (i % 2 ? 0.5 : 0) + (e > 0 ? 0.25 : 0) + i * 0.06, reach = i === 1 || i === 2 ? 1 : 0.88;
      s.tube([[e * 0.066, 0.060, z0, 0.012, 0.012], [e * 0.120 * reach, 0.096, z0 * 0.5 + z1 * 0.5, 0.013, 0.011], [e * 0.165 * reach, 0.104, z1, 0.010, 0.009], [e * 0.205 * reach, 0.056, z1 * 1.12, 0.008, 0.007], [e * 0.232 * reach, 0.002, z1 * 1.2, 0.002, 0.002]], (x) => (Math.abs(x) > 0.18 ? pale : red), (_x, _y, _z, t) => [ph, t, e, 0], 6, [0, 0, 1]);
    }
    const big = e > 0 ? 1.25 : 0.85, claw = (): [number, number, number, number] => [0, 1, e, 1]; // one claw is always the larger
    s.tube([[e * 0.060, 0.062, 0.045, 0.012, 0.012], [e * 0.105, 0.070, 0.080, 0.015, 0.013], [e * 0.090, 0.066, 0.115, 0.012, 0.011]], red, claw, 6, [0, 1, 0]);
    s.tube([[e * 0.094, 0.066, 0.108, 0.010, 0.010], [e * 0.082, 0.068, 0.130, 0.019 * big, 0.024 * big], [e * 0.062, 0.070, 0.150, 0.015 * big, 0.019 * big], [e * 0.038, 0.074, 0.166, 0.003, 0.004]], (_x, _y, z) => (z > 0.148 ? [0.80, 0.66, 0.50] : red), claw, 7, [0, 1, 0]);
    s.tube([[e * 0.070, 0.062, 0.128, 0.007, 0.007], [e * 0.050, 0.056, 0.146, 0.007 * big, 0.006 * big], [e * 0.034, 0.062, 0.160, 0.002, 0.002]], [0.80, 0.66, 0.50], claw, 5, [0, 1, 0]);
  }
  return s.build();
}
/** The mouth of a burrow, with the sand the crab has thrown out. */
function burrowGeometry() {
  const P: number[] = [], C: number[] = [], I: number[] = [], R = [0, 0.045, 0.062, 0.10, 0.17], Y = [-0.004, 0.0, 0.020, 0.013, -0.012], col: P3[] = [[0.03, 0.02, 0.012], [0.05, 0.033, 0.02], [0.50, 0.37, 0.235], [0.70, 0.545, 0.36], [0.76, 0.60, 0.40]], S = 14;
  R.forEach((r, i) => { for (let k = 0; k < S; k++) { const a = (k / S) * 6.2832, b = 1 + 0.16 * Math.sin(k * 2.4 + i); P.push(Math.cos(a) * r * b, Y[i] * b, Math.sin(a) * r * b); C.push(...col[i]); if (i) { const p = (i - 1) * S + k, q = (i - 1) * S + ((k + 1) % S); I.push(p, q, p + S, q, q + S, p + S); } } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeVertexNormals(); return g;
}

type State = 'feed' | 'run' | 'dig' | 'gone' | 'rise';
interface Crab { x: number; z: number; hx: number; hz: number; tx: number; tz: number; vx: number; vz: number; yaw: number; state: State; timer: number; sunk: number; phase: number; claw: number; size: number }

/** Crabs feed along the damp sand, and bolt sideways for their burrows when the car comes near. */
export class Crabs {
  mesh = new THREE.Group(); list: Crab[] = []; private body; private holes: THREE.InstancedMesh; private t = 0; private M = new THREE.Matrix4(); private Q = new THREE.Quaternion(); private T = new THREE.Quaternion(); private S = new THREE.Vector3(); private P = new THREE.Vector3(); private n = new THREE.Vector3(); private up = new THREE.Vector3(0, 1, 0);
  constructor(car: THREE.Vector3) {
    this.body = crowd(crabGeometry(), N, { roughness: 0.45 }, '', /* glsl */ `
if(limb.w>0.5){ transformed.y+=pose.z*(0.030+0.35*max(position.z-0.07,0.0)); }
else if(limb.y>0.0){ float a=6.2832*(pose.x+limb.x); transformed.x+=pose.y*limb.y*0.055*sin(a); transformed.y+=pose.y*limb.y*limb.y*0.045*max(cos(a),0.0); }`); // pose: step phase, stride, claws raised
    this.holes = new THREE.InstancedMesh(burrowGeometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 }), N); this.holes.receiveShadow = true; this.holes.frustumCulled = false; this.mesh.add(this.body.mesh, this.holes);
    for (let i = 0; i < N; i++) {
      const c: Crab = { x: 0, z: 0, hx: 0, hz: 0, tx: 0, tz: 0, vx: 0, vz: 0, yaw: Math.random() * 6.28, state: 'feed', timer: Math.random() * 3, sunk: 0, phase: Math.random(), claw: 0, size: 0.62 + Math.random() * 0.36 }; this.list.push(c); this.settle(c, i, car.x + (Math.random() - 0.5) * 90); this.wander(c); c.x = c.tx; c.z = c.tz;
      this.body.mesh.setColorAt(i, new THREE.Color().setRGB(0.8 + Math.random() * 0.4, 0.75 + Math.random() * 0.6, 0.8 + Math.random() * 0.5));
    }
  }
  /** Give a crab a new burrow. They come in loose groups. */
  private settle(c: Crab, i: number, near: number) {
    const x = clamp(near + 7 * Math.sin(i * 2.4) + (Math.random() - 0.5) * 7, -300, 300); c.hx = c.x = x; c.hz = c.z = shoreZ(x) - 13 - Math.random() * 6;
    groundNormal(c.hx, c.hz, this.n); this.holes.setMatrixAt(i, this.M.compose(this.P.set(c.hx, groundAt(c.hx, c.hz) + 0.006, c.hz), this.T.setFromUnitVectors(this.up, this.n), this.S.setScalar(0.62 + 0.35 * c.size))); this.holes.instanceMatrix.needsUpdate = true;
  }
  private wander(c: Crab) { const a = Math.random() * 6.28, r = 0.5 + Math.random() * 4.5; c.tx = c.hx + Math.cos(a) * r; c.tz = Math.min(c.hz + 1.5 + Math.sin(a) * r + Math.random() * 3, shoreZ(c.tx) - 6.5); }

  update(dt: number, car: THREE.Vector3, speed: number) {
    if (dt <= 0) return; this.t += dt; const sp = Math.abs(speed);
    this.list.forEach((c, i) => {
      const dx = c.x - car.x, dz = c.z - car.z, d = Math.hypot(dx, dz), far = Math.abs(c.hx - car.x); let vx = 0, vz = 0;
      if (far > 75) { const side = c.hx > car.x ? -1 : 1; this.settle(c, i, car.x + side * (40 + Math.random() * 28)); this.wander(c); c.x = c.tx; c.z = c.tz; c.state = 'feed'; c.sunk = 0; c.timer = Math.random() * 3; }
      const close = 3.4 + sp * 0.32, scared = sp > 0.8 && d < 5 + sp * 0.55, home = Math.hypot(c.hx - c.x, c.hz - c.z); c.timer -= dt;
      if (c.state === 'feed') {
        const gx = c.tx - c.x, gz = c.tz - c.z, g = Math.hypot(gx, gz); if (g > 0.08 && c.timer < 1.6) { vx = (gx / g) * 0.55; vz = (gz / g) * 0.55; } // short walks between mouthfuls
        if (c.timer < 0) { c.timer = 1.6 + Math.random() * 4; if (g < 0.15 || Math.random() < 0.3) this.wander(c); }
        c.claw = damp(c.claw, Math.max(0, Math.sin(this.t * 5 + i * 2.1)) * (Math.sin(this.t * 0.7 + i) > 0 ? 1 : 0), 14, dt); if (scared) c.state = 'run';
      } else if (c.state === 'run') {
        const k = 1 / Math.max(home, 0.01), a = Math.max(d, 0.1); let ux = (c.hx - c.x) * k, uz = (c.hz - c.z) * k; if (ux * dx + uz * dz < -0.2 * a) { ux = ux * 0.35 + (dx / a) * 1.1; uz = uz * 0.35 + (dz / a) * 1.1; } // never home past the wheels
        const l = Math.hypot(ux, uz) || 1, v = 2.6 + (i % 5) * 0.28; vx = (ux / l) * v; vz = (uz / l) * v; c.claw = damp(c.claw, 1, 8, dt);
        if (home < 0.16 || d < close) { c.state = 'dig'; vx = vz = 0; } else if (!scared && d > 16 + sp) { c.state = 'feed'; this.wander(c); }
      } else if (c.state === 'dig') { c.sunk = Math.min(1, c.sunk + dt * (d < close ? 6 : 3)); if (c.sunk === 1) { c.state = 'gone'; c.timer = 4 + Math.random() * 7; } }
      else if (c.state === 'gone') { if (c.timer < 0 && (d > 9 || sp < 0.3) && d > 3.5) { c.x = c.hx; c.z = c.hz; c.state = 'rise'; } }
      else { c.sunk = Math.max(0, c.sunk - dt * 0.8); if (scared) c.state = 'dig'; else if (c.sunk === 0) { c.state = 'feed'; this.wander(c); c.timer = 1.5; } }

      c.vx = damp(c.vx, vx, 14, dt); c.vz = damp(c.vz, vz, 14, dt); const v = Math.hypot(c.vx, c.vz); c.x += c.vx * dt; c.z = Math.min(c.z + c.vz * dt, shoreZ(c.x) - 4);
      if (v > 0.12) { const want = Math.atan2(-c.vz, c.vx); let q = want - c.yaw; q -= Math.PI * Math.round(q / Math.PI); c.yaw += clamp(q, -9 * dt, 9 * dt); } // either side can lead
      c.phase += dt * v * 5.2 * Math.sign(c.vx * Math.cos(c.yaw) - c.vz * Math.sin(c.yaw)) / c.size;
      groundNormal(c.x, c.z, this.n); this.Q.setFromUnitVectors(this.up, this.n).multiply(this.T.setFromAxisAngle(this.up, c.yaw + (c.sunk > 0 ? c.sunk * 0.9 : 0)));
      this.body.mesh.setMatrixAt(i, this.M.compose(this.P.set(c.x, groundAt(c.x, c.z) - c.sunk * 0.16 * c.size, c.z), this.Q, this.S.setScalar(c.sunk === 1 ? 0 : c.size))); this.body.pose.setXYZW(i, c.phase, clamp(v * 1.4, 0, 1), c.claw, 0);
    });
    this.body.mesh.instanceMatrix.needsUpdate = this.body.pose.needsUpdate = true;
  }
}
