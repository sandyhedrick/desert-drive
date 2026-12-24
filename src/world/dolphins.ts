import * as THREE from 'three';
import { crowd, Shape, type P3 } from './shape';
import { shoreZ, waterDepth } from './surf';
import { groundAt } from './terrain';

const N = 5, clamp = THREE.MathUtils.clamp, damp = THREE.MathUtils.damp;

/** A bottlenose dolphin 2.4 m long, facing +z. */
function dolphinGeometry() {
  const s = new Shape(), still = (): [number, number, number, number] => [0, 0, 0, 0], grey = (_x: number, y: number, z: number): P3 => { const k = clamp((y + 0.06 + 0.05 * Math.sin(z * 2.2)) / 0.17, 0, 1), q = k * k * (3 - 2 * k); return [0.66 - 0.515 * q, 0.65 - 0.465 * q, 0.65 - 0.420 * q]; }, fin: P3 = [0.115, 0.150, 0.190];
  s.tube([[0, 0.0, -1.12, 0.020, 0.030], [0, 0.0, -0.95, 0.034, 0.075], [0, 0.0, -0.70, 0.070, 0.120], [0, 0.0, -0.35, 0.145, 0.185], [0, 0.0, 0.05, 0.205, 0.235], [0, 0.0, 0.40, 0.215, 0.240], [0, 0.0, 0.68, 0.185, 0.205], [0, 0.005, 0.88, 0.145, 0.165], [0, 0.005, 0.99, 0.110, 0.125], [0, -0.030, 1.04, 0.060, 0.055], [0, -0.042, 1.13, 0.046, 0.036], [0, -0.045, 1.22, 0.030, 0.022]], grey, still, 16);
  s.tube([[0, 0.17, 0.08, 0.028, 0.17], [0, 0.26, 0.00, 0.020, 0.115], [0, 0.34, -0.08, 0.012, 0.066], [0, 0.39, -0.16, 0.005, 0.026], [0, 0.40, -0.20, 0.002, 0.004]], fin, still, 8); // back fin, swept to the rear
  for (const e of [-1, 1]) {
    s.tube([[e * 0.13, -0.10, 0.46, 0.090, 0.022], [e * 0.26, -0.19, 0.36, 0.068, 0.016], [e * 0.38, -0.26, 0.23, 0.036, 0.010], [e * 0.44, -0.29, 0.14, 0.008, 0.004]], fin, still, 8, [0, 0, 1]);
    s.tube([[e * 0.00, 0.0, -1.08, 0.085, 0.020], [e * 0.12, 0.0, -1.13, 0.080, 0.015], [e * 0.24, 0.0, -1.22, 0.048, 0.010], [e * 0.31, 0.0, -1.32, 0.010, 0.004]], fin, still, 8, [0, 0, 1]);
    s.tube([[e * 0.128, 0.01, 0.86, 0.003, 0.003], [e * 0.146, 0.012, 0.86, 0.013, 0.012], [e * 0.152, 0.012, 0.86, 0.003, 0.003]], [0.01, 0.01, 0.012], still, 6, [0, 0, 1]);
  }
  return s.build();
}
interface Dolphin { x: number; y: number; z: number; vy: number; head: number; turn: number; state: 'swim' | 'roll' | 'leap'; t: number; next: number; top: number; pitch: number; beat: number; wet: boolean; size: number }
export type Splash = (x: number, y: number, z: number, vx: number, vz: number, size: number) => void;

/** A pod that follows the coast just behind the breakers, rolling up to breathe and now and then leaping clear. */
export class Dolphins {
  mesh: THREE.InstancedMesh; list: Dolphin[] = []; private body; private dir = 1; private t = 0; private M = new THREE.Matrix4(); private Q = new THREE.Quaternion(); private E = new THREE.Euler(0, 0, 0, 'YXZ'); private P = new THREE.Vector3(); private S = new THREE.Vector3();
  constructor(car: THREE.Vector3) {
    this.body = crowd(dolphinGeometry(), N, { roughness: 0.22 }, '', /* glsl */ `
{ float z=position.z, tail=smoothstep(0.5,-1.1,z); transformed.y+=-pose.y*z*z*0.34+pose.z*tail*tail*0.24*sin(pose.x+z*1.6); }`); // pose: tail beat, curve of the back, strength of the beat
    this.mesh = this.body.mesh;
    for (let i = 0; i < N; i++) this.list.push({ x: 0, y: -1, z: 0, vy: 0, head: Math.PI / 2, turn: 0, state: 'swim', t: 0, next: 1 + i * 0.8, top: 0, pitch: 0, beat: Math.random() * 6, wet: true, size: i === N - 1 ? 0.72 : 0.95 + Math.random() * 0.15 });
    this.gather(car.x + 6, 1);
  }
  private gather(x: number, dir: number) { this.dir = dir; this.list.forEach((d, i) => { d.x = x - dir * (i * 2.6 + Math.random()); d.z = shoreZ(d.x) + 28 + (i % 3) * 2.4; d.y = -1; d.vy = 0; d.state = 'swim'; d.wet = true; d.head = (dir * Math.PI) / 2; }); }

  update(dt: number, car: THREE.Vector3, splash: Splash) {
    if (dt <= 0) return; const inland = shoreZ(car.x) - car.z; this.mesh.visible = inland < 150; if (!this.mesh.visible) return;
    this.t += dt; const lead = this.list[0], off = lead.x - car.x;
    if (Math.abs(off) > 120) this.gather(clamp(car.x - Math.sign(off) * 60, -300, 300), Math.sign(off)); // left behind: come up the coast from the other side
    if (off * this.dir > 34) this.dir = -this.dir;
    this.list.forEach((d, i) => {
      const s = d.z - shoreZ(d.x), lane = Math.max(28 + 3 * Math.sin(this.t * 0.11) + (i % 3) * 2.4 - (i > 2 ? 1.2 : 0), -inland + 15 + i), lag = (lead.x - d.x) * this.dir - i * 2.4, v = d.state === 'leap' ? 5 : clamp(3.3 + lag * 0.35, 2.4, 5.4) + (Math.abs(off) > 45 && off * this.dir < 0 ? 2.5 : 0);
      const want = Math.atan2(this.dir, clamp((lane - s) * 0.22, -0.9, 0.9)); let q = want - d.head; q -= 6.28319 * Math.round(q / 6.28319); if (d.state !== 'leap') { d.turn = damp(d.turn, clamp(q * 1.4, -0.85, 0.85), 3, dt); d.head += d.turn * dt; }
      const vx = Math.sin(d.head) * v, vz = Math.cos(d.head) * v; d.x += vx * dt; d.z += vz * dt;
      const g = groundAt(d.x, d.z), top = g + waterDepth(d.x, d.z, g); d.top = damp(d.top, top, 5, dt); const low = Math.max(-0.95, g - d.top + 0.35); let y = d.y - d.top; d.t += dt; d.next -= dt;
      if (d.state === 'swim') {
        d.vy = clamp((low - y) * 2, -1.4, 1.4) + 0.12 * Math.sin(this.t * 2 + i * 1.9);
        if (d.next < 0 && y < -0.5) { d.t = 0; if (Math.random() < 0.34 && Math.abs(q) < 0.6) { d.state = 'leap'; d.vy = 6.3 + Math.random() * 0.9; const o = this.list[(i + 1) % N]; if (o.state === 'swim' && Math.random() < 0.6) o.next = Math.min(o.next, 0.12 + Math.random() * 0.25); } else { d.state = 'roll'; d.vy = 0; } }
      } else if (d.state === 'roll') { d.vy = damp(d.vy, Math.cos((d.t / 1.7) * Math.PI) * 1.75, 12, dt); if (d.t > 1.7) { d.state = 'swim'; d.next = 1.6 + Math.random() * 3.6; } }
      else { d.vy -= (y > -0.1 ? 9.8 : 5) * dt; if (d.vy < 0 && y < -0.7) { d.state = 'swim'; d.next = 2.5 + Math.random() * 4.5; } }
      y += d.vy * dt; d.y = d.top + y;
      const under = y < -0.05; if (under !== d.wet) { d.wet = under; const n = 0.9 * Math.abs(d.vy) * d.size; if (d.state === 'leap') splash(d.x + Math.sin(d.head) * (under ? 0.6 : 0), d.top, d.z + Math.cos(d.head) * (under ? 0.6 : 0), vx * 0.45, vz * 0.45, n / 5); else splash(d.x, d.top, d.z, vx * 0.4, vz * 0.4, 0.16); }
      const old = d.pitch; d.pitch = damp(d.pitch, -Math.atan2(d.vy, v), d.state === 'leap' ? 14 : 7, dt); const bend = clamp(((d.pitch - old) / dt) * 0.32, -0.4, 0.75); d.beat += dt * (d.state === 'leap' ? 7 : 5 + v);
      this.E.set(d.pitch, d.head, -d.turn * 0.5); this.mesh.setMatrixAt(i, this.M.compose(this.P.set(d.x, d.y, d.z), this.Q.setFromEuler(this.E), this.S.setScalar(d.size))); this.body.pose.setXYZW(i, d.beat, damp(this.body.pose.getY(i), bend, 9, dt), d.state === 'leap' && !under ? 0.35 : 1, 0);
    });
    this.mesh.instanceMatrix.needsUpdate = this.body.pose.needsUpdate = true;
  }
}
