import RAPIER from '@dimforge/rapier3d-compat';
import type { Solid } from '../world/makings';
import * as THREE from 'three';
import type { Scatter } from '../world/scatter';
import { shoreZ, waterDepth } from '../world/surf';
import { FOREST, SNOW } from '../world/place';
import { deck, footing } from '../world/forestland';
import { surface } from '../world/snowland';
import { field, groundAt, SIZE, softness, X0, Z0 } from '../world/terrain';
import type { CarSpec } from './cars';
import type { Look } from './model';

export interface Input { throttle: number; steer: number; brake: boolean }
export interface WheelState { contact: boolean; pos: THREE.Vector3; vel: THREE.Vector3; side: number; spin: number; load: number; water: number; wet: number; /** loose sand under it, 0-1 */ soft: number; /** how far it has sunk in, metres */ sink: number; /** in the mountains: on ice, and on the trail, 0-1 */ ice: number; packed: number; /** in the forest: how muddy it is, and 1 on the planks of the bridge */ mud: number; wood: number }

let engine: Promise<void> | undefined;
const STEP = 1 / 60, /** grip on the frozen lake; dry sand is about 1 */ ICE = 0.34;
const clamp = THREE.MathUtils.clamp, damp = THREE.MathUtils.damp;

export class Vehicle {
  group = new THREE.Group(); wheels: WheelState[] = [];
  pos = new THREE.Vector3(); vel = new THREE.Vector3(); quat = new THREE.Quaternion(); speed = 0; /** brakes on by themselves, in the parking place */ hold = false; private rest: { x: number; z: number } | null = null; /** push of the air on the body, m/s2 */ air = new THREE.Vector3(); forward = new THREE.Vector3(0, 0, 1);
  private world: RAPIER.World; private body!: RAPIER.RigidBody; private ctl!: RAPIER.DynamicRayCastVehicleController; spec!: CarSpec; private look!: Look;
  private acc = 0; private steer = 0; private throttle = 0; private rot = [0, 0, 0, 0]; private flipped = 0; private dug = [0, 0, 0, 0];
  private p0 = new THREE.Vector3(); private q0 = new THREE.Quaternion(); private susp = [0.3, 0.3, 0.3, 0.3];

  /** Unpack the physics engine ahead of time. */
  static prepare() { return (engine ??= RAPIER.init()); }
  static async create(loading: Promise<Look>, scatter: Scatter, solids: Solid[], x: number, z: number, yaw: number) { const [look] = await Promise.all([loading, Vehicle.prepare()]); return new Vehicle(look, scatter, solids, x, z, yaw); }

  private constructor(look: Look, scatter: Scatter, solids: Solid[], private sx: number, private sz: number, private syaw: number) {
    this.world = new RAPIER.World({ x: 0, y: -9.81, z: 0 }); this.world.timestep = STEP;
    // Rapier wants heights column by column: rows run along z, columns along x.
    const n = SIZE + 1, h = new Float32Array(n * n);
    for (let c = 0; c < n; c++) for (let r = 0; r < n; r++) h[c * n + r] = field[r * n + c];
    this.world.createCollider(RAPIER.ColliderDesc.heightfield(SIZE, SIZE, h, { x: SIZE, y: 1, z: SIZE }).setTranslation(X0 + SIZE / 2, 0, Z0 + SIZE / 2).setFriction(0.7));
    for (const r of scatter.rocks) {
      const g = scatter.corners[r.variant], p = new Float32Array(g.length);
      for (let i = 0; i < g.length; i += 3) { p[i] = g[i] * r.scale.x; p[i + 1] = g[i + 1] * r.scale.y; p[i + 2] = g[i + 2] * r.scale.z; }
      const d = RAPIER.ColliderDesc.convexHull(p); if (!d) continue;
      this.world.createCollider(d.setTranslation(r.x, r.y, r.z).setRotation({ x: 0, y: Math.sin(r.yaw / 2), z: 0, w: Math.cos(r.yaw / 2) }).setFriction(0.6));
    }
    for (const p of scatter.palms) this.world.createCollider(RAPIER.ColliderDesc.cylinder(3, p.r ?? 0.27).setTranslation(p.x, p.y + 2.5, p.z));

    for (const s of solids) this.world.createCollider((s.r ? RAPIER.ColliderDesc.cylinder(s.hy, s.r) : RAPIER.ColliderDesc.cuboid(s.hx, s.hy, s.hz)).setTranslation(s.x, s.y, s.z).setRotation({ x: 0, y: Math.sin(s.yaw / 2), z: 0, w: Math.cos(s.yaw / 2) }).setFriction(0.5));

    for (let i = 0; i < 4; i++) this.wheels.push({ contact: false, pos: new THREE.Vector3(), vel: new THREE.Vector3(), side: 0, spin: 0, load: 0, water: 0, wet: 0, soft: 0, sink: 0, ice: 0, packed: 0, mud: 0, wood: 0 });
    this.fit(look); this.reset(true);
  }

  /** Put another car in this one's place. */
  fit(look: Look) {
    if (this.look) { this.world.removeVehicleController(this.ctl); this.world.removeRigidBody(this.body); this.group.remove(this.look.car, ...this.look.wheels); }
    this.look = look; const s = (this.spec = look.spec), W = s.wheel, [hw, hh, hl, hy, hz] = s.hull, [cw, ch, cl, cy, cz] = s.cabin, k = s.mass / 1450;
    this.body = this.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setCanSleep(false).setLinearDamping(0.02).setAngularDamping(0.9).setCcdEnabled(true));
    // Mass sits low, as in a real 4x4 with its engine and axles, so it leans but does not trip over.
    this.world.createCollider(RAPIER.ColliderDesc.cuboid(hw, hh, hl).setTranslation(0, hy, hz).setFriction(0.35)
      .setMassProperties(s.mass, { x: 0, y: -0.42, z: (W.front + W.rear) / 2 }, { x: 2500 * k, y: 2700 * k, z: 950 * k }, { x: 0, y: 0, z: 0, w: 1 }), this.body);
    this.world.createCollider(RAPIER.ColliderDesc.cuboid(cw, ch, cl).setTranslation(0, cy, cz).setFriction(0.35).setDensity(0), this.body);

    this.ctl = this.world.createVehicleController(this.body); this.ctl.indexUpAxis = 1; this.ctl.setIndexForwardAxis = 2;
    for (let i = 0; i < 4; i++) {
      const front = i < 2, e = i % 2 ? -1 : 1;
      this.ctl.addWheel({ x: e * (front ? W.xf : W.xr), y: W.y + 0.32, z: front ? W.front : W.rear }, { x: 0, y: -1, z: 0 }, { x: -1, y: 0, z: 0 }, 0.42, W.radius);
      this.ctl.setWheelSuspensionStiffness(i, 30); this.ctl.setWheelSuspensionCompression(i, 4.2); this.ctl.setWheelSuspensionRelaxation(i, 5.0);
      this.ctl.setWheelMaxSuspensionTravel(i, 0.32); this.ctl.setWheelMaxSuspensionForce(i, 45000);
    }
    this.group.add(look.car, ...look.wheels);
  }

  reset(home = false) {
    const x = home ? this.sx : clamp(this.pos.x, X0 + 15, X0 + SIZE - 15), z = home ? this.sz : Math.min(this.pos.z, shoreZ(this.pos.x) - 3, Z0 + SIZE - 15);
    const yaw = home ? this.syaw : Math.atan2(this.forward.x, this.forward.z), floor = FOREST ? Math.max(groundAt(x, z), deck(x, z)) : groundAt(x, z);
    this.body.setTranslation({ x, y: floor + 1.1, z }, true); this.body.setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }, true);
    this.body.setLinvel({ x: 0, y: 0, z: 0 }, true); this.body.setAngvel({ x: 0, y: 0, z: 0 }, true); this.steer = 0; this.throttle = 0; this.flipped = 0; this.dug.fill(0);
    this.p0.set(x, floor + 1.1, z); this.q0.set(0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2));
  }

  private tick(inp: Input) {
    const c = this.ctl, b = this.body, S = this.spec, fwd = this.forward, v = this.vel;
    const t = b.translation(), q = b.rotation(); this.p0.set(t.x, t.y, t.z); this.q0.set(q.x, q.y, q.z, q.w);
    fwd.set(0, 0, 1).applyQuaternion(this.q0); v.copy(b.linvel() as THREE.Vector3); const sp = v.dot(fwd), abs = Math.abs(sp);
    this.speed = sp;
    this.steer = damp(this.steer, inp.steer * (0.56 / (1 + abs * 0.065)), inp.steer ? 5.5 : 8, STEP);
    this.throttle = damp(this.throttle, inp.throttle, 6, STEP);
    const braking = inp.throttle !== 0 && Math.sign(inp.throttle) !== Math.sign(sp) && abs > 1.2;
    const loose = this.wheels.reduce((n, w) => n + (w.contact ? w.soft : 0) / 4, 0), limit = (this.throttle > 0 ? S.top : 9) * (1 - (SNOW ? Math.min(0.42, 0.18 + S.loose * 0.75) : FOREST ? Math.min(0.36, 0.14 + S.loose * 0.7) : S.loose) * loose), push = braking ? 0 : this.throttle * S.push * Math.max(0, 1 - (sp * Math.sign(this.throttle) / limit) ** 2);
    const sunk = Math.max(...this.wheels.map((w) => w.water)), flood = 1 - 0.6 * THREE.MathUtils.smoothstep(sunk, 0.45, 1.3); // the engine labours in deep water
    let contacts = 0, deepest = 0, bog = 0;
    for (let i = 0; i < 4; i++) {
      const w = this.wheels[i], front = i < 2, hand = inp.brake && !front;
      const hold = SNOW ? THREE.MathUtils.lerp(S.grip[0] * 0.92 + 0.24 * w.packed, front ? ICE : ICE * 0.55, w.ice) : FOREST ? S.grip[0] * (1 - 0.40 * w.mud) * (1 - 0.10 * w.wet) : THREE.MathUtils.lerp(S.grip[0], S.grip[1], w.wet), grip = hold * (1 - 0.14 * w.soft) * (w.water > 0.12 ? 0.75 : 1) * (front ? 1.06 : 1);
      c.setWheelFrictionSlip(i, hand ? grip * 0.5 : grip); c.setWheelSideFrictionStiffness(i, hand ? 0.35 : 0.85);
      c.setWheelSteering(i, front ? this.steer : 0);
      c.setWheelEngineForce(i, push * flood * (front ? S.frontDrive : 1 - S.frontDrive) * 0.5);
      c.setWheelBrake(i, (braking ? 75 * (1 - 0.72 * w.ice) : inp.throttle === 0 ? (this.hold ? 60 : 5) : 0) + (hand ? 95 : 0));
      if (w.contact) { contacts++; bog += w.sink * (SNOW ? 15500 : 11400); } deepest = Math.max(deepest, w.water);
    }
    b.resetForces(true); b.resetTorques(true);
    // Soft sand and water both steal speed.
    let drag = bog + contacts * (24 - 16 * this.wheels[2].ice) * (1 - this.wheels[2].wet * 0.6) + 0.9 * abs; if (deepest > 0.05) drag += Math.min(deepest, 1.3) * (500 + 620 * abs);
    const h = Math.hypot(v.x, v.z); if (h > 0.05) b.addForce({ x: -v.x / h * drag * Math.min(h, 1) * 1.0 - v.x * drag * 0.12, y: 0, z: -v.z / h * drag * Math.min(h, 1) - v.z * drag * 0.12 }, true);
    // On ice the tail swings out and the car drifts. The swing eases off as the slide gets wide, and straightens when the wheel is let go, so it never spins.
    const icy = SNOW ? this.wheels.reduce((n, w) => n + (w.contact ? w.ice : 0) / 4, 0) : 0;
    if (icy > 0) {
      const wide = h > 2 && sp > 0 ? Math.atan2(v.z * fwd.x - v.x * fwd.z, v.x * fwd.x + v.z * fwd.z) : 0, out = wide * Math.sign(inp.steer); // how far the nose points away from the way the car is going
      const swing = inp.steer * Math.sign(sp || 1) * Math.min(1, h / 6) * (inp.brake ? 1.7 : 1.15) * (1 - THREE.MathUtils.smoothstep(out, 0.20, inp.brake ? 0.95 : 0.55)) - wide * (inp.steer && out > 0 ? 0.25 : 1.3);
      const carry = 1.3 * S.mass * icy * Math.max(0, this.throttle) * THREE.MathUtils.smoothstep(Math.abs(wide), 0.1, 0.3) / Math.max(h, 1); b.addForce({ x: v.x * carry, y: 0, z: v.z * carry }, true); // a slide under power keeps going
      b.addTorque({ x: 0, y: (swing - b.angvel().y) * S.mass * 7 * icy, z: 0 }, true);
    }
    // In the parking place: settle where the driver lets go, and stay there even on a slope.
    if (!this.hold || inp.throttle !== 0 || h > 1.5) this.rest = null; else if (!this.rest && h < 0.45) this.rest = { x: t.x, z: t.z };
    if (this.hold && inp.throttle === 0) { const px = this.rest ? this.rest.x - t.x : 0, pz = this.rest ? this.rest.z - t.z : 0; b.addForce({ x: (px * 14 - v.x * 5) * S.mass, y: 0, z: (pz * 14 - v.z * 5) * S.mass }, true); }
    b.addForce({ x: this.air.x * S.mass, y: 0, z: this.air.z * S.mass }, true);
    if (deepest > 0.8) { const k = Math.min(1, deepest - 0.8); b.addForce({ x: 0, y: 9000 * k - v.y * 1500 * k, z: FOREST ? 0 : -9000 * k }, true); }
    // The edges of the map push back gently.
    const ex = Math.max(0, Math.abs(t.x) - 296), ez = Math.max(0, Z0 + 24 - t.z) - (SNOW || FOREST ? Math.max(0, t.z - (Z0 + SIZE - 24)) : 0); if (ex || ez) b.addForce({ x: -Math.sign(t.x) * ex * 2600, y: 0, z: ez * 2600 }, true);
    c.updateVehicle(STEP); this.world.step();
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(this.q0).y; this.flipped = up < 0.3 && v.length() < 2 ? this.flipped + STEP : 0; if (this.flipped > 1.6 || t.y < -30) this.reset();

    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(this.q0), av = b.angvel();
    for (let i = 0; i < 4; i++) {
      const w = this.wheels[i], cp = c.wheelContactPoint(i); w.contact = c.wheelIsInContact(i) && !!cp;
      this.susp[i] = c.wheelSuspensionLength(i) ?? 0.42;
      if (cp) {
        w.pos.set(cp.x, cp.y, cp.z);
        w.vel.set(v.x + av.y * (cp.z - t.z), 0, v.z - av.y * (cp.x - t.x));
        w.side = Math.abs(w.vel.dot(right)) * (i < 2 ? 0.6 : 1); w.load = c.wheelSuspensionForce(i) ?? 0;
        const s = cp.z - shoreZ(cp.x); w.water = waterDepth(cp.x, cp.z, groundAt(cp.x, cp.z)); w.wet = THREE.MathUtils.smoothstep(s, -11, -6); w.soft = softness(cp.x, cp.z); if (SNOW) Object.assign(w, surface(cp.x, cp.z)); else if (FOREST) Object.assign(w, footing(cp.x, cp.z, cp.y));
      }
      // Tyres sink into loose sand. They ride higher at speed, and dig themselves in when they spin without getting anywhere.
      const stuck = w.contact && Math.abs(this.throttle) > 0.5 && abs < 1.6; this.dug[i] = clamp(this.dug[i] + STEP * (stuck ? 0.045 * w.soft : -0.01 - abs * 0.012), 0, 0.05 * w.soft);
      w.sink = damp(w.sink, w.contact ? 0.006 + 0.052 * S.sinks * w.soft * (1 - 0.5 * THREE.MathUtils.smoothstep(abs, 5, 17)) + this.dug[i] : 0, 5, STEP); c.setWheelRadius(i, S.wheel.radius - w.sink);
      // Wheels spin up on loose sand under power, and lock under the handbrake.
      const slip = w.contact ? Math.abs(this.throttle) * Math.max(0, 1 - abs / (15 + 14 * w.ice)) * (1 - 0.6 * w.wet) * (0.85 + 0.4 * w.soft) : Math.abs(this.throttle) * 1.5;
      w.spin = braking || (inp.brake && i > 1) ? abs * 0.35 : slip * 7;
      const roll = inp.brake && i > 1 ? 0 : sp + slip * 7 * Math.sign(this.throttle); this.rot[i] += (roll / S.wheel.radius) * STEP;
    }
  }

  update(dt: number, inp: Input) {
    this.acc = Math.min(this.acc + dt, 0.1); while (this.acc >= STEP) { this.tick(inp); this.acc -= STEP; }
    const a = this.acc / STEP, t = this.body.translation(), q = this.body.rotation();
    this.pos.set(t.x, t.y, t.z).lerp(this.p0, 1 - a); this.quat.set(q.x, q.y, q.z, q.w).slerp(this.q0, 1 - a);
    this.group.position.copy(this.pos); this.group.quaternion.copy(this.quat);
    for (let i = 0; i < 4; i++) {
      const m = this.look.wheels[i], W = this.spec.wheel, s = i % 2 ? -1 : 1, f = i < 2; m.position.set(s * (f ? W.xf : W.xr), damp(m.position.y, W.y + 0.32 - this.susp[i], 30, dt), f ? W.front : W.rear);
      m.rotation.set(this.rot[i], f ? this.steer : 0, 0); const b = this.look.still[i]; if (b) b.rotation.x = -this.rot[i];
    }
  }
}
