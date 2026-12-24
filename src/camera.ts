import * as THREE from 'three';
import type { Vehicle } from './car/vehicle';
import { groundAt } from './world/terrain';

export type View = 'high' | 'chase' | 'bonnet';
export const VIEWS: View[] = ['high', 'chase', 'bonnet'];
const damp = THREE.MathUtils.damp, clamp = THREE.MathUtils.clamp, UP = new THREE.Vector3(0, 1, 0);
const turn = (from: number, to: number) => { const q = to - from; return q - 6.28319 * Math.round(q / 6.28319); };

/** The two cameras that travel with the car, and the glide from one view to the next. The high view is placed in main.ts. */
export class Rig {
  mode: View = 'high'; /** direction the camera looks */ yaw = 0; dist = 7.4;
  private side = 0; private tilt = 0; private idle = 9; private y = NaN; private q = new THREE.Quaternion(); private at = new THREE.Vector3(); private e = new THREE.Euler(0, 0, 0, 'YXZ'); private look = new THREE.Quaternion();
  private k = 0; private p0 = new THREE.Vector3(); private q0 = new THREE.Quaternion(); private f0 = 34;
  /** Glide from wherever the camera is now. */
  switch(mode: View, cam: THREE.PerspectiveCamera) { this.mode = mode; this.k = 1; this.p0.copy(cam.position); this.q0.copy(cam.quaternion); this.f0 = cam.fov; this.side = this.tilt = 0; this.y = NaN; }
  drag(dx: number, dy: number) { this.side = clamp(this.side - dx * 0.005, -3.1, 3.1); this.tilt = clamp(this.tilt + dy * 0.003, -0.3, 0.9); this.idle = 0; }
  zoom(k: number) { this.dist = clamp(this.dist * k, 5, 16); }
  /** Place the camera on or behind the car. */
  place(dt: number, cam: THREE.PerspectiveCamera, car: Vehicle, tall: number) {
    const heading = Math.atan2(car.forward.x, car.forward.z); this.idle += dt; if (this.idle > 1.4 && Math.abs(car.speed) > 2) { this.side = damp(this.side, 0, 2.2, dt); this.tilt = damp(this.tilt, 0, 2.2, dt); }
    if (Number.isNaN(this.y) || Math.abs(this.y - car.pos.y) > 6) { this.y = car.pos.y; this.yaw = heading; this.q.copy(car.quat); }
    if (this.mode === 'chase') {
      this.y = damp(this.y, car.pos.y, 6, dt); this.yaw += turn(this.yaw, heading) * (1 - Math.exp(-3.4 * dt));
      const a = this.yaw + this.side, t = clamp(0.21 + this.tilt, 0.02, 1.2), d = this.dist * (1 + 0.25 * (tall - 1)) + Math.min(1.6, Math.abs(car.speed) * 0.055), c = Math.cos(t) * d; // falls back a little at speed
      cam.position.set(car.pos.x - Math.sin(a) * c, this.y + 0.9 + Math.sin(t) * d, car.pos.z - Math.cos(a) * c); cam.position.y = Math.max(cam.position.y, Math.max(0, groundAt(cam.position.x, cam.position.z)) + 0.7);
      this.at.set(car.pos.x + Math.sin(a) * 2, this.y + 1.15, car.pos.z + Math.cos(a) * 2); cam.up.copy(UP); cam.lookAt(this.at); return 50 * Math.min(1.3, tall);
    }
    // Just ahead of the windscreen, softening the sharpest bumps.
    this.q.slerp(car.quat, 1 - Math.exp(-16 * dt)); this.yaw = heading; cam.position.set(...car.spec.eye).applyQuaternion(car.quat).add(car.pos);
    cam.quaternion.copy(this.q).multiply(this.look.setFromEuler(this.e.set(0.075 + this.tilt * 0.6, Math.PI + this.side, 0))); return 56 * Math.min(1.3, tall);
  }
  /** Finish the frame: blend from the last view, and set the lens. */
  finish(dt: number, cam: THREE.PerspectiveCamera, fov: number, near: number) {
    if (this.k > 0) { this.k = Math.max(0, this.k - dt / 0.9); const s = this.k * this.k * (3 - 2 * this.k); cam.position.lerp(this.p0, s); cam.quaternion.slerp(this.q0, s); fov += (this.f0 - fov) * s; near = Math.min(near, 0.5); }
    if (Math.abs(cam.fov - fov) > 0.01 || cam.near !== near) { cam.fov = fov; cam.near = near; cam.updateProjectionMatrix(); }
  }
}
