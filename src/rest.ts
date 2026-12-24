import * as THREE from 'three';
import type { Vehicle } from './car/vehicle';
import { FIRE, PARK, type Solid } from './world/camp';
import { groundAt } from './world/terrain';

const damp = THREE.MathUtils.damp, NEAR = 14;
interface Post { x: number; z: number; r: number }

/** The film view from the parking place: the camera glides from one point to the other and back. For a wide screen, then an upright one. */
const SHOTS = [{ from: [71.6, 1.35, 14.6], to: [67.0, 1.75, 13.6], look: [69.0, 1.45, 29.5], fov: 35 }, { from: [70.4, 2.2, 6.5], to: [67.6, 2.5, 6.0], look: [68.5, 1.7, 29.5], fov: 44 }];

/** Stop beside the fire and the camera settles into a low, quiet view of the camp. Driving on, or turning the view, ends it. */
export class Rest {
  /** 0 driving, 1 settled */ k = 0; on = false; /** parked in the marked place */ film = false;
  private still = 0; private wait = 0; private yaw = 0; private far = 10; private t = 0; private tall = false; private mid = new THREE.Vector3(); private p = new THREE.Vector3(); private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private posts: Post[];
  constructor(solids: Solid[], palms: { x: number; z: number }[], private motion: boolean) {
    this.posts = [...solids.filter((s) => s.hy > 0.5).map((s) => ({ x: s.x, z: s.z, r: s.r ?? Math.hypot(s.hx, s.hz) })), ...palms.map((p) => ({ x: p.x, z: p.z, r: 0.5 }))].filter((s) => Math.hypot(s.x - FIRE.x, s.z - FIRE.z) > 0.1 && Math.hypot(s.x - FIRE.x, s.z - FIRE.z) < 40);
  }
  leave(wait = 0) { this.on = false; this.still = 0; this.wait = Math.max(this.wait, wait); }
  update(dt: number, car: Vehicle, busy: boolean, aspect: number) {
    const d = Math.hypot(car.pos.x - FIRE.x, car.pos.z - FIRE.z), quiet = !busy && d < NEAR && Math.abs(car.speed) < 0.5; this.wait = Math.max(0, this.wait - dt);
    if (!quiet) this.leave(); else if (!this.on && this.wait === 0 && (this.still += dt) > (this.parked(car) ? 0.9 : 1.8)) { this.on = true; this.film = this.parked(car); this.tall = aspect < 0.8; if (this.k < 0.02) this.frame(car, aspect); }
    this.t += dt; this.k = this.on ? Math.min(1, this.k + dt / 4.5) : damp(this.k, 0, 3.5, dt); if (!this.on && this.k < 0.002) this.k = 0;
  }
  private parked(car: Vehicle) { return Math.hypot(car.pos.x - PARK.x, car.pos.z - PARK.z) < 2.1 && Math.abs(car.forward.x * Math.sin(PARK.yaw) + car.forward.z * Math.cos(PARK.yaw)) > 0.8; }
  /** Pick the side with the clearest sight of both the fire and the car, and with the sea behind them if possible. */
  private frame(car: Vehicle, aspect: number) {
    const cx = car.pos.x, cz = car.pos.z, gap = Math.hypot(cx - FIRE.x, cz - FIRE.z); this.far = 9.5 + gap * 0.62; this.t = 0;
    this.mid.set((cx + FIRE.x) / 2, 0, (cz + FIRE.z) / 2); this.mid.y = (groundAt(FIRE.x, FIRE.z) + car.pos.y) / 2 + 0.9;
    const across = Math.atan2(cx - FIRE.x, cz - FIRE.z); let best = -1e9;
    const wide = THREE.MathUtils.clamp(aspect * 0.75 - 0.05, 0.3, 1), hood = { x: cx, z: cz, r: 1.7 }; // on an upright screen, look along the line from car to fire so both fit
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * Math.PI * 2, x = this.mid.x - Math.sin(a) * this.far, z = this.mid.z - Math.cos(a) * this.far; let s = -1.8 * Math.abs(Math.abs(Math.sin(a - across)) - wide) - 1.2 * THREE.MathUtils.smoothstep(hood.r + 0.9 - this.miss(x, z, FIRE.x, FIRE.z, hood), 0, 0.9) + 0.8 * Math.cos(a);
      for (const [tx, tz] of [[FIRE.x, FIRE.z], [cx, cz]]) for (const o of this.posts) s -= 1.4 * THREE.MathUtils.smoothstep(o.r + 0.9 - this.miss(x, z, tx, tz, o), 0, 0.9);
      for (const o of this.posts) if (Math.hypot(o.x - x, o.z - z) < o.r + 1.6) s -= 4;
      s -= 0.7 * Math.max(0, groundAt(x, z) - this.mid.y); if (s > best) { best = s; this.yaw = a; }
    }
  }
  /** How far a post stands from the line of sight. */
  private miss(x: number, z: number, tx: number, tz: number, o: Post) { const dx = tx - x, dz = tz - z, u = THREE.MathUtils.clamp(((o.x - x) * dx + (o.z - z) * dz) / (dx * dx + dz * dz), 0, 0.95); return Math.hypot(x + dx * u - o.x, z + dz * u - o.z); }
  /** Blend the camera, already placed for driving, towards the quiet view. */
  apply(cam: THREE.PerspectiveCamera, tall: number) {
    if (!this.k) return; const s = this.k * this.k * this.k * (this.k * (this.k * 6 - 15) + 10), a = this.yaw + (this.motion ? 0.07 * Math.sin(this.t * 0.13) : 0), far = this.far * (1 + 0.25 * (tall - 1));
    let fov = 42 * Math.min(1.45, tall);
    if (this.film) {
      const h = SHOTS[this.tall ? 1 : 0], u = this.motion ? 0.5 - 0.5 * Math.cos(Math.max(0, this.t - 3) * 0.075) : 0.35, g = groundAt(FIRE.x, FIRE.z);
      this.p.set(h.from[0] + (h.to[0] - h.from[0]) * u, 0, h.from[2] + (h.to[2] - h.from[2]) * u); this.p.y = Math.max(g + h.from[1] + (h.to[1] - h.from[1]) * u, groundAt(this.p.x, this.p.z) + 0.9); this.mid.set(h.look[0], g + h.look[1], h.look[2]); fov = h.fov;
    } else { this.p.set(this.mid.x - Math.sin(a) * far, 0, this.mid.z - Math.cos(a) * far); this.p.y = Math.max(this.mid.y + 0.75, groundAt(this.p.x, this.p.z) + 1.15); }
    this.m.lookAt(this.p, this.mid, cam.up.set(0, 1, 0)); this.q.setFromRotationMatrix(this.m); cam.position.lerp(this.p, s); cam.quaternion.slerp(this.q, s);
    const high = Math.max(0, groundAt(cam.position.x, cam.position.z)) + 0.9; if (cam.position.y < high) cam.position.y = high;
    cam.fov += (fov - cam.fov) * s; cam.near = Math.min(cam.near, 0.5); cam.updateProjectionMatrix();
  }
}
