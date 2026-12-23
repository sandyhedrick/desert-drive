import * as THREE from 'three';
import { rng } from './noise';
import { TENT } from './camp';
import { shoreZ } from './surf';
import { groundAt, groundNormal, WIND } from './terrain';

/** A ball of dry twigs: arcs wound at random angles, thinning towards the ends. */
function weedGeometry() {
  const r = rng(77), P: number[] = [], N: number[] = [], C: number[] = [], a = new THREE.Vector3(), b = new THREE.Vector3(), u = new THREE.Vector3(), v = new THREE.Vector3(), w = new THREE.Vector3();
  for (let i = 0; i < 120; i++) {
    u.set(r() - 0.5, r() - 0.5, r() - 0.5).normalize(); v.set(r() - 0.5, r() - 0.5, r() - 0.5).cross(u).normalize();
    const R = 0.45 + r() * 0.55, len = 1.2 + r() * 2.2, st = r() * 6.283, sh = 0.7 + r() * 0.6, wob = r() * 6;
    const pt = (k: number, o: THREE.Vector3) => { const t = st + (k / 6) * len, q = R * (0.88 + 0.16 * Math.sin(k * 1.7 + wob)); return o.copy(u).multiplyScalar(Math.cos(t) * q).addScaledVector(v, Math.sin(t) * q); };
    for (let k = 0; k < 6; k++) {
      pt(k, a); pt(k + 1, b); w.copy(b).sub(a).cross(a).normalize().multiplyScalar(0.013 * (1 - k / 8));
      for (const [p, s] of [[a, 1], [a, -1], [b, 1], [b, 1], [a, -1], [b, -1]] as [THREE.Vector3, number][]) { P.push(p.x + w.x * s, p.y + w.y * s, p.z + w.z * s); const l = p.length() || 1; N.push(p.x / l, p.y / l, p.z / l); C.push(0.40 * sh, 0.27 * sh, 0.145 * sh); }
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); return g;
}
interface Weed { p: THREE.Vector3; v: THREE.Vector3; q: THREE.Quaternion; r: number; live: boolean }

export class Tumbleweeds {
  mesh: THREE.InstancedMesh; list: Weed[] = []; private M = new THREE.Matrix4(); private S = new THREE.Vector3(); private ax = new THREE.Vector3(); private n = new THREE.Vector3(); private dq = new THREE.Quaternion();
  constructor(count = 11) {
    this.mesh = new THREE.InstancedMesh(weedGeometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide }), count);
    this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false;
    for (let i = 0; i < count; i++) this.list.push({ p: new THREE.Vector3(), v: new THREE.Vector3(), q: new THREE.Quaternion(), r: 0.3 + Math.random() * 0.32, live: false });
  }
  update(dt: number, car: THREE.Vector3, carVel: THREE.Vector3, gust: number) {
    this.list.forEach((w, i) => {
      if (!w.live) { // appear upwind, out of sight
        const a = (Math.random() - 0.5) * 95, u = -48 - Math.random() * 45; w.p.set(car.x + WIND.x * u - WIND.y * a, 0, car.z + WIND.y * u + WIND.x * a);
        if (w.p.z - shoreZ(w.p.x) < -30) { w.p.y = groundAt(w.p.x, w.p.z) + w.r; w.v.set(0, 0, 0); w.live = true; }
      }
      const g = groundAt(w.p.x, w.p.z), on = w.p.y <= g + w.r + 0.03, air = 1.5 + gust * gust * 9.5;
      const k = (on ? 0.9 : 0.5) * dt; w.v.x += (WIND.x * air - w.v.x) * k; w.v.z += (WIND.y * air - w.v.z) * k; w.v.y -= 7 * dt;
      if (on) {
        groundNormal(w.p.x, w.p.z, this.n); w.v.x += this.n.x * 6 * dt; w.v.z += this.n.z * 6 * dt; w.p.y = g + w.r;
        const into = w.v.dot(this.n); if (into < 0) w.v.addScaledVector(this.n, -into * (into < -1.2 ? 1.5 : 1));
        const sp = Math.hypot(w.v.x, w.v.z); if (sp > 2.5 && Math.random() < dt * 1.6) w.v.y += 0.8 + Math.random() * sp * 0.32; // light and lumpy, so it hops
      }
      const dx = w.p.x - car.x, dz = w.p.z - car.z, d = Math.hypot(dx, dz);
      if (d < 1.9 + w.r && Math.abs(w.p.y - car.y) < 2) { const sp = Math.hypot(carVel.x, carVel.z); w.v.x = carVel.x * 1.1 + (dx / d) * (2 + sp * 0.35); w.v.z = carVel.z * 1.1 + (dz / d) * (2 + sp * 0.35); w.v.y = 1.5 + sp * 0.22; w.p.x = car.x + (dx / d) * (1.95 + w.r); w.p.z = car.z + (dz / d) * (1.95 + w.r); }
      const tx = w.p.x - TENT.x, tz = w.p.z - TENT.z, t = Math.hypot(tx, tz), R = TENT.r + w.r; // roll round the tent, not through it
      if (t < R && t > 0.01) { const nx = tx / t, nz = tz / t, into = w.v.x * nx + w.v.z * nz; if (into < 0) { w.v.x -= 1.4 * into * nx; w.v.z -= 1.4 * into * nz; } w.p.x = TENT.x + nx * R; w.p.z = TENT.z + nz * R; }
      w.p.addScaledVector(w.v, dt);
      const h = Math.hypot(w.v.x, w.v.z); if (h > 0.02) w.q.premultiply(this.dq.setFromAxisAngle(this.ax.set(w.v.z / h, 0, -w.v.x / h), (h / w.r) * dt)).normalize();
      if (d > 105 || w.p.z - shoreZ(w.p.x) > -6) w.live = false;
      this.mesh.setMatrixAt(i, this.M.compose(w.p, w.q, this.S.setScalar(w.live ? w.r : 0)));
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
