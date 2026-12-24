import * as THREE from 'three';
import { MEADOW, path, shore, trail, woods } from './forestland';
import { glowworms } from './nightlife';
import { rng } from './noise';
import { shared } from './shared';
import { groundAt } from './terrain';
import { carAt } from './trees';

type P3 = [number, number, number];
/** Fireflies around the treehouse, over the meadow and along the track. */
export class Fireflies {
  mesh: THREE.Mesh;
  constructor(spots: { x: number; z: number }[]) {
    const r = rng(88), at: number[] = [], put = (x: number, z: number) => at.push(x, groundAt(x, z) + 0.35 + r() * 1.9, z, r()), round = (x: number, z: number, n: number, d0: number, d1: number) => { for (let i = 0; i < n; i++) { const a = r() * 6.283, d = d0 + (d1 - d0) * Math.sqrt(r()); put(x + Math.cos(a) * d, z + Math.sin(a) * d); } };
    for (const s of spots) round(s.x, s.z, 20, 3, 15); round(MEADOW.x, MEADOW.z, 80, 2, MEADOW.r); for (let i = 0; i < 9000 && at.length < 4 * 420; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * 210, x = Math.cos(a) * d, z = -150 + Math.sin(a) * d, t = Math.abs(trail(x, z)); if (t > 3 && t < 22 && shore(x, z) > 0.5) put(x, z); }
    this.mesh = glowworms(at);
  }
  update() { this.mesh.visible = shared.uNight.value > 0.5; }
}

/** Small butterflies over the flowers. They keep away from the car and sit out the rain and the night. */
export class Butterflies {
  mesh: THREE.Mesh; private show = { value: 0 };
  constructor() {
    const r = rng(99), at: number[] = [], hue: number[] = [], hues: P3[] = [[0.80, 0.78, 0.66], [0.78, 0.36, 0.05], [0.22, 0.36, 0.72], [0.80, 0.66, 0.10]];
    for (let i = 0; i < 46; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * (MEADOW.r + 3); let x = MEADOW.x + Math.cos(a) * d, z = MEADOW.z + Math.sin(a) * d; if (i > 37) { x = 40 + r() * 16; z = -358 - r() * 16; } at.push(x, groundAt(x, z) + 0.55 + r() * 0.8, z, r()); hue.push(...hues[Math.floor(r() * 4)]); }
    // Two wings, hinged at x = 0, each a fan with a scalloped edge.
    const P: number[] = [], edge: [number, number][] = [[0, 0.30], [0.35, 0.78], [0.85, 0.95], [1.0, 0.62], [0.72, 0.18], [0.80, -0.22], [0.62, -0.72], [0.25, -0.66], [0, -0.25]]; for (const s of [-1, 1]) for (let i = 0; i + 1 < edge.length; i++) P.push(0, 0, 0, s * edge[i][0], 0, edge[i][1], s * edge[i + 1][0], 0, edge[i + 1][1]);
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('at', new THREE.InstancedBufferAttribute(new Float32Array(at), 4)); g.setAttribute('hue', new THREE.InstancedBufferAttribute(new Float32Array(hue), 3)); g.instanceCount = at.length / 4;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { uTime: shared.uTime, uSunCol: shared.uSunCol, uAmb: shared.uAmb, uCarAt: carAt, uShow: this.show }, side: THREE.DoubleSide,
      vertexShader: /* glsl */ `attribute vec4 at; attribute vec3 hue; uniform float uTime,uShow; uniform vec3 uCarAt; varying vec3 vC; varying vec2 v;
vec3 way(float t,float s){ return vec3(sin(t*0.62+s)*2.6+sin(t*1.7+s*2.0)*0.8,0.30*sin(t*1.3+s*3.0)+0.12*sin(t*6.0+s),cos(t*0.55+s*1.7)*2.6+cos(t*1.9+s)*0.8); }
void main(){ float s=at.w*61.0; vec3 a=way(uTime,s), b=way(uTime+0.12,s), f=b-a; f.y=0.0; f=normalize(f+vec3(1e-4)); vec3 c=at.xyz+a, away=c-uCarAt; float d=length(away.xz); c+=vec3(away.x/max(d,0.1),0.7,away.z/max(d,0.1))*(1.0-smoothstep(2.0,7.0,d))*3.2;
  float glide=smoothstep(0.2,0.6,sin(uTime*0.9+s)), w=mix(0.25+1.0*sin(uTime*19.0+s),0.45,glide*0.8); vec3 p=vec3(position.x*cos(w),abs(position.x)*sin(w),position.z)*0.052*uShow; vec3 r=vec3(f.z,0.0,-f.x); vC=hue; v=position.xz; gl_Position=projectionMatrix*viewMatrix*vec4(c+r*p.x+vec3(0.0,p.y,0.0)+f*p.z,1.0); }`,
      fragmentShader: 'uniform vec3 uSunCol,uAmb; varying vec3 vC; varying vec2 v; void main(){ float r=length(v), rim=smoothstep(0.78,0.95,r+0.05*sin(atan(v.y,v.x)*14.0)); gl_FragColor=vec4(mix(vC,vec3(0.03,0.02,0.015),max(rim,1.0-smoothstep(0.03,0.09,abs(v.x))))*(uSunCol*0.13+uAmb*0.42),1.0); }' })); this.mesh.frustumCulled = false;
  }
  update(dt: number, _car: THREE.Vector3, dark: number, rain: number) { this.show.value = THREE.MathUtils.damp(this.show.value, dark < 0.35 && rain < 0.15 ? 1 : 0, 1.2, dt); this.mesh.visible = this.show.value > 0.02; }
}

/** Body out of rings along z, for the small birds and the owl. */
function rings(list: number[][], seg: number, col: (x: number, y: number, z: number) => P3) {
  const P: number[] = [], C: number[] = [], I: number[] = []; list.forEach(([z, y, w, h], i) => { for (let k = 0; k <= seg; k++) { const a = k / seg * 6.2832, x = Math.cos(a) * w, Y = y + Math.sin(a) * h; P.push(x, Y, z); C.push(...col(x, Y, z)); if (i && k) { const q = i * (seg + 1) + k; I.push(q - seg - 2, q - seg - 1, q - 1, q - 1, q - seg - 1, q); } } });
  return { P, C, I };
}
interface Tit { p: THREE.Vector3; a: THREE.Vector3; b: THREE.Vector3; t: number; len: number; yaw: number; wait: number; fold: number; phase: number; hop: number }
const BIRDS = 11;
/** Small robins and tits that feed beside the track and flit off as the car comes near. */
export class Songbirds {
  mesh: THREE.InstancedMesh; list: Tit[] = []; private pose: THREE.InstancedBufferAttribute; private t = 0; private M = new THREE.Matrix4(); private Q = new THREE.Quaternion(); private E = new THREE.Euler(0, 0, 0, 'YXZ'); private S = new THREE.Vector3();
  constructor() {
    const { P, C, I } = rings([[-0.095, 0.052, 0.004, 0.004], [-0.055, 0.052, 0.024, 0.022], [-0.01, 0.054, 0.038, 0.036], [0.035, 0.064, 0.034, 0.034], [0.058, 0.086, 0.026, 0.027], [0.082, 0.090, 0.018, 0.018], [0.094, 0.088, 0.005, 0.005], [0.112, 0.085, 0.001, 0.001]], 9, (_x, y, z) => (z > 0.09 ? [0.05, 0.04, 0.035] : z > 0.015 && y < 0.092 ? [0.50, 0.17, 0.045] : y < 0.045 ? [0.44, 0.40, 0.33] : [0.155, 0.125, 0.085])), W: number[] = new Array(P.length / 3).fill(0);
    const flat = (pts: P3[], c: P3, w: number[]) => { const o = P.length / 3; pts.forEach((p, i) => { P.push(...p); C.push(...c); W.push(w[i]); }); for (let i = 2; i < pts.length; i++) I.push(o, o + i - 1, o + i); };
    flat([[-0.012, 0.056, -0.08], [0.012, 0.056, -0.08], [0.020, 0.050, -0.165], [-0.020, 0.050, -0.165]], [0.12, 0.095, 0.065], [0, 0, 0, 0]); for (const s of [-1, 1]) { flat([[s * 0.022, 0.072, 0.034], [s * 0.075, 0.074, 0.040], [s * 0.145, 0.072, 0.0], [s * 0.10, 0.071, -0.036], [s * 0.022, 0.070, -0.042]], [0.135, 0.108, 0.075], [s * 0.022, s * 0.075, s * 0.145, s * 0.10, s * 0.022]); for (const z of [0.0]) flat([[s * 0.012 - 0.002, 0.03, z], [s * 0.012 + 0.002, 0.03, z], [s * 0.014 + 0.002, 0, z + 0.008], [s * 0.014 - 0.002, 0, z + 0.008]], [0.10, 0.07, 0.05], [0, 0, 0, 0]); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('wing', new THREE.Float32BufferAttribute(W, 1)); g.setIndex(I); g.computeVertexNormals(); this.pose = new THREE.InstancedBufferAttribute(new Float32Array(BIRDS * 2), 2).setUsage(THREE.DynamicDrawUsage); g.setAttribute('pose', this.pose);
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide }); m.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float wing; attribute vec2 pose;').replace('#include <begin_vertex>', '#include <begin_vertex>\nif(abs(wing)>0.001){ float w=abs(wing), s=sign(wing), a=sin(pose.x)*1.05; transformed=mix(vec3(s*(0.020+cos(a)*(w-0.022)),position.y+sin(a)*(w-0.022),position.z),vec3(s*(0.037-0.10*w),position.y-0.012*step(0.05,w),position.z*0.35-(w-0.02)*0.72),pose.y); }'); };
    this.mesh = new THREE.InstancedMesh(g, m, BIRDS); this.mesh.castShadow = true; this.mesh.frustumCulled = false;
    for (let i = 0; i < BIRDS; i++) { const o: Tit = { p: new THREE.Vector3(), a: new THREE.Vector3(), b: new THREE.Vector3(), t: 1, len: 1, yaw: i, wait: 2 + i, fold: 1, phase: i, hop: 0 }; this.spot(o.p, 40, -330, 8, 60); this.list.push(o); }
  }
  private spot(out: THREE.Vector3, x0: number, z0: number, near: number, far: number) { for (let i = 0; i < 60; i++) { const a = Math.random() * 6.283, d = near + Math.random() * (far - near), x = x0 + Math.cos(a) * d, z = z0 + Math.sin(a) * d, t = Math.abs(trail(x, z)); if (i < 59 && (t < 1 || t > 9 || shore(x, z) < 1 || (woods(x, z) > 0.7 && path(x, z) > 3))) continue; out.set(x, groundAt(x, z), z); return; } }
  update(dt: number, car: THREE.Vector3, speed: number, dark: number, rain: number) {
    this.t += dt; this.mesh.visible = dark < 0.6; if (!this.mesh.visible) return; const scale = 1.55;
    this.list.forEach((o, i) => {
      const d = Math.hypot(o.p.x - car.x, o.p.z - car.z);
      if (o.t >= 1) {
        o.fold = Math.min(1, o.fold + dt * 6); o.wait -= dt; o.hop = Math.max(0, o.hop - dt * 5); if (o.hop <= 0 && Math.random() < dt * 0.9) { o.hop = 1; o.yaw += (Math.random() - 0.5) * 1.6; } if (o.hop > 0) { o.p.x += Math.sin(o.yaw) * dt * 0.5; o.p.z += Math.cos(o.yaw) * dt * 0.5; o.p.y = groundAt(o.p.x, o.p.z); }
        if (d < 6 + Math.abs(speed) * 0.7 || d > 85 || o.wait < 0) { o.a.copy(o.p); const ahead = 26; this.spot(o.b, car.x + (Math.random() - 0.5) * ahead, car.z + (Math.random() - 0.5) * ahead, d > 85 ? 34 : 20, 62); if (d > 85) o.a.copy(o.b).add(this.S.set((Math.random() - 0.5) * 30, 9, (Math.random() - 0.5) * 30)); o.t = 0; o.len = Math.max(1.6, o.a.distanceTo(o.b) / 9.5); o.wait = 9 + Math.random() * 22 + rain * 10; }
      } else { o.t = Math.min(1, o.t + dt / o.len); o.fold = Math.max(0, o.fold - dt * 9); const f = o.t, e = f * f * (3 - 2 * f), y0 = o.p.y; o.p.lerpVectors(o.a, o.b, e); o.p.y += Math.sin(Math.PI * Math.pow(f, 0.8)) * (3.2 + o.len) + 0.35 * Math.sin(this.t * 3.1 + i) * Math.sin(Math.PI * f); o.yaw = Math.atan2(o.b.x - o.a.x, o.b.z - o.a.z); o.phase += dt * (f > 0.9 ? 30 : 46) * (Math.sin(this.t * 3.1 + i) > -0.3 ? 1 : 0.15); this.E.x = -Math.atan2(o.p.y - y0, 9.5 * Math.max(dt, 0.001)) * 0.6; }
      const fly = o.t < 1; this.E.set(fly ? THREE.MathUtils.clamp(this.E.x, -0.6, 0.6) : 0.35 * Math.max(0, Math.sin(this.t * 1.3 + i * 2)) ** 6, o.yaw, 0); this.M.compose(this.S.set(o.p.x, o.p.y + (fly ? 0.1 : 0.10 * Math.sin(Math.PI * o.hop)), o.p.z), this.Q.setFromEuler(this.E), new THREE.Vector3(scale, scale, scale)); this.mesh.setMatrixAt(i, this.M); this.pose.setXY(i, o.phase, o.fold);
    }); this.mesh.instanceMatrix.needsUpdate = this.pose.needsUpdate = true;
  }
}

/** A tawny owl that comes to sit on the lookout after dark and watches the car. */
export class Owl {
  mesh = new THREE.Group(); private head: THREE.Mesh; private turn = 0; private look = 0; private wait = 3;
  constructor(private at: { x: number; y: number; z: number; yaw: number }) {
    const speck = (x: number, y: number, z: number, light: P3, dark: P3): P3 => { const k = 0.5 + 0.5 * Math.sin(y * 95 + 2 * Math.sin(x * 60)) * Math.sin(Math.atan2(x, z) * 9); return [light[0] + (dark[0] - light[0]) * k, light[1] + (dark[1] - light[1]) * k, light[2] + (dark[2] - light[2]) * k]; };
    const shape = (pts: number[][], squash: number, col: (x: number, y: number, z: number) => P3) => { const g = new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), 22).toNonIndexed(); g.deleteAttribute('uv'); const p = g.attributes.position, C = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { p.setZ(i, p.getZ(i) * squash); C.set(col(p.getX(i), p.getY(i), p.getZ(i)), i * 3); } g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.computeVertexNormals(); return g; };
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }), body = new THREE.Mesh(shape([[0, 0], [0.05, 0.0], [0.095, 0.05], [0.115, 0.13], [0.105, 0.21], [0.07, 0.27], [0, 0.29]], 0.9, (x, y, z) => (z > 0.03 ? speck(x, y, z, [0.46, 0.38, 0.27], [0.17, 0.11, 0.065]) : speck(x, y, z, [0.25, 0.165, 0.095], [0.10, 0.065, 0.040]))), mat);
    this.head = new THREE.Mesh(shape([[0, -0.075], [0.06, -0.06], [0.098, -0.01], [0.092, 0.045], [0.055, 0.082], [0, 0.092]], 0.86, (x, y, z) => { if (z < 0.03) return speck(x, y, z, [0.24, 0.16, 0.09], [0.11, 0.07, 0.042]); const e = Math.hypot(Math.abs(x) - 0.040, y - 0.006); return e < 0.040 ? [0.50, 0.42, 0.30] : e < 0.050 ? [0.09, 0.055, 0.035] : [0.27, 0.18, 0.10]; }), mat); this.head.position.y = 0.325;
    for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.0185, 12, 10), new THREE.MeshStandardMaterial({ color: 0x050302, roughness: 0.08 })); e.position.set(s * 0.038, 0.008, 0.074); this.head.add(e); } const beak = new THREE.Mesh(new THREE.ConeGeometry(0.011, 0.036, 6).rotateX(2.75), new THREE.MeshStandardMaterial({ color: 0x8a7440, roughness: 0.5 })); beak.position.set(0, -0.022, 0.088); this.head.add(beak);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.17, 0.02), new THREE.MeshStandardMaterial({ color: 0x3a281a, roughness: 0.95 })); tail.position.set(0, -0.03, -0.085); tail.rotation.x = 0.2; this.mesh.add(body, this.head, tail); this.mesh.traverse((o) => { o.castShadow = true; }); this.mesh.position.set(at.x, at.y, at.z); this.mesh.rotation.y = at.yaw; this.mesh.visible = false;
  }
  update(dt: number, car: THREE.Vector3, dark: number) {
    this.mesh.visible = dark > 0.55; if (!this.mesh.visible) return; const to = Math.atan2(car.x - this.at.x, car.z - this.at.z) - this.at.yaw, near = Math.hypot(car.x - this.at.x, car.z - this.at.z) < 45;
    if ((this.wait -= dt) < 0) { this.wait = 2.5 + Math.random() * 5; this.look = near && Math.random() < 0.7 ? THREE.MathUtils.clamp(Math.atan2(Math.sin(to), Math.cos(to)), -2.2, 2.2) : (Math.random() - 0.5) * 3; } this.turn = THREE.MathUtils.damp(this.turn, this.look, 7, dt); this.head.rotation.set(0.08, this.turn, 0.12 * Math.sin(this.turn * 2));
  }
}
