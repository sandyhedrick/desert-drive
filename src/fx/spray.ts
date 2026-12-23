import * as THREE from 'three';
import type { WheelState } from '../car/vehicle';
import { shared } from '../world/shared';
import { groundAt } from '../world/terrain';

const MAX = 4200;
/** kinds: 0 drifting dust, 1 thrown sand grains, 2 water droplets, 3 water mist */
export class Spray {
  mesh: THREE.Mesh; private p = new Float32Array(MAX * 4); private c = new Float32Array(MAX * 4); private v = new Float32Array(MAX * 3);
  private life = new Float32Array(MAX); private age = new Float32Array(MAX).fill(99); private size = new Float32Array(MAX); private kind = new Uint8Array(MAX); private head = 0; private carry = [0, 0, 0, 0]; private geo = new THREE.InstancedBufferGeometry();
  constructor() {
    const q = new THREE.PlaneGeometry(1, 1); this.geo.index = q.index; this.geo.setAttribute('position', q.attributes.position);
    this.geo.setAttribute('ip', new THREE.InstancedBufferAttribute(this.p, 4).setUsage(THREE.DynamicDrawUsage)); this.geo.setAttribute('ic', new THREE.InstancedBufferAttribute(this.c, 4).setUsage(THREE.DynamicDrawUsage)); this.geo.instanceCount = MAX;
    this.mesh = new THREE.Mesh(this.geo, new THREE.ShaderMaterial({
      uniforms: { uNoise: shared.uNoise, uSunCol: shared.uSunCol }, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: /* glsl */ `attribute vec4 ip,ic; varying vec2 u; varying vec4 vc; varying float seed;
void main(){ u=position.xy*2.0; vc=ic; seed=fract(float(gl_InstanceID)*0.618034);
  float a=seed*6.283, c=cos(a), s=sin(a); vec4 m=viewMatrix*vec4(ip.xyz,1.0); m.xy+=mat2(c,s,-s,c)*position.xy*ip.w; m.z+=min(ip.w*0.35,0.8);
  gl_Position=ip.w<=0.0?vec4(2.0,2.0,2.0,1.0):projectionMatrix*m; }`,
      fragmentShader: /* glsl */ `varying vec2 u; varying vec4 vc; varying float seed; uniform sampler2D uNoise; uniform vec3 uSunCol;
void main(){ float r=length(u); if(r>1.0) discard; float k=vc.a;
  float n=texture2D(uNoise,u*0.085+seed*vec2(7.3,3.1)).g; bool fine=vc.b<0.0;
  float a=fine?k*(1.0-smoothstep(0.55,1.0,r)):k*smoothstep(1.0,0.1,r+(n-0.42)*2.6); vec3 col=vec3(vc.r,vc.g,abs(vc.b))*(uSunCol*0.235*(0.55+0.9*n)+vec3(0.20,0.23,0.27));
  gl_FragColor=vec4(col*a,a); }`,
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 5;
  }
  private emit(x: number, y: number, z: number, vx: number, vy: number, vz: number, kind: number, size: number, life: number) {
    const i = this.head; this.head = (i + 1) % MAX; this.p.set([x, y, z, size], i * 4); this.v.set([vx, vy, vz], i * 3); this.kind[i] = kind; this.size[i] = size; this.life[i] = life; this.age[i] = 0;
  }
  update(dt: number, wheels: WheelState[], forward: THREE.Vector3, throttle: number, speed: number, gust: number) {
    const R = () => Math.random() - 0.5, sp = Math.abs(speed), dir = Math.sign(throttle || speed || 1);
    wheels.forEach((w, i) => {
      if (!w.contact || dt <= 0) return;
      const wetness = w.water > 0.02 ? 2 : w.wet > 0.6 ? 1 : 0;
      const power = Math.min(1.6, w.side * 0.17 + w.spin * 0.13 + (sp > 4 ? (sp - 4) * 0.045 : 0));
      if (sp < 0.4 && w.spin < 1) return;
      const rate = wetness === 2 ? Math.min(1, sp / 9 + w.spin * 0.05) * 190 : wetness === 1 ? power * 45 : power * 260;
      this.carry[i] += rate * dt; let n = Math.floor(this.carry[i]); this.carry[i] -= n; n = Math.min(n, 30);
      const L = Math.max(sp, 1), sx = w.vel.x / L, sz = w.vel.z / L;
      for (let k = 0; k < n; k++) {
        const x = w.pos.x + R() * 0.3, z = w.pos.z + R() * 0.3, y = w.pos.y + 0.05 + w.water, back = -dir * (w.spin * 0.62 + sp * 0.10) * (0.5 + Math.random() * 0.8);
        const slide = w.side * 0.55, hvx = forward.x * back + sx * slide + w.vel.x * 0.22, hvz = forward.z * back + sz * slide + w.vel.z * 0.22, up = 0.8 + power * 2.6 * Math.random();
        if (wetness === 2) {
          const out = (i % 2 ? -1 : 1) * (0.8 + Math.random() * 0.30 * sp), ox = forward.z * out, oz = -forward.x * out, u2 = 0.9 + Math.random() * Math.min(5, 0.36 * sp);
          if (k % 4) this.emit(x, y + 0.1, z, w.vel.x * 0.45 + ox + R() * 1.5, u2, w.vel.z * 0.45 + oz + R() * 1.5, 2, 0.05 + Math.random() * 0.11, 0.9);
          else this.emit(x, y + 0.15, z, w.vel.x * 0.35 + ox * 0.7, u2 * 0.55, w.vel.z * 0.35 + oz * 0.7, 3, 0.5 + Math.random() * 0.5, 0.75);
        } else if (wetness === 1 || k % 5 < 2) this.emit(x, y, z, hvx * 1.25 + R() * 1.6, up * 1.35, hvz * 1.25 + R() * 1.6, 1, 0.035 + Math.random() * 0.065, 1.1);
        else this.emit(x, y + 0.1, z, hvx * 0.75 + R() * 1.1, up * 0.55, hvz * 0.75 + R() * 1.1, 0, 0.5 + Math.random() * 0.7, 1.0 + Math.random() * 1.9);
      }
    });
    for (let i = 0; i < MAX; i++) {
      const j = i * 4, t = this.age[i] / this.life[i]; if (t >= 1) { this.p[j + 3] = 0; continue; }
      this.age[i] += dt; const k = this.kind[i], a = i * 3, grain = k === 1 || k === 2;
      const drag = Math.exp(-dt * (grain ? 0.5 : 2.3)); this.v[a] *= drag; this.v[a + 2] *= drag;
      if (!grain) { const push = (k ? 1.5 : 1 + 9 * gust) * dt; this.v[a] += 0.8 * push; this.v[a + 2] -= 0.6 * push; this.v[a + 1] *= drag; } this.v[a + 1] -= (grain ? 9.8 : k === 3 ? 2.5 : 0.25) * dt;
      this.p[j] += this.v[a] * dt; this.p[j + 1] += this.v[a + 1] * dt; this.p[j + 2] += this.v[a + 2] * dt;
      if (grain && this.v[a + 1] < 0 && this.p[j + 1] < groundAt(this.p[j], this.p[j + 2])) this.age[i] = 99;
      this.p[j + 3] = grain ? this.size[i] : this.size[i] * (1 + (k === 3 ? 1.6 : 3.4) * Math.sqrt(t));
      const f = (1 - t) * Math.min(1, t * 9);
      if (k === 0) this.c.set([0.98, 0.72, 0.46, 0.27 * f], j); else if (k === 1) this.c.set([0.80, 0.54, -0.30, 0.95 * (1 - t * t)], j); else if (k === 2) this.c.set([0.92, 0.96, -0.98, 0.85 * (1 - t)], j); else this.c.set([0.92, 0.95, 0.97, 0.20 * f], j);
    }
    this.geo.attributes.ip.needsUpdate = this.geo.attributes.ic.needsUpdate = true;
  }
}
