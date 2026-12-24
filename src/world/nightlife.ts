import * as THREE from 'three';
import { CAMP, FIRE } from './camp';
import { rng } from './noise';
import { shared } from './shared';
import { groundAt } from './terrain';

/** Small green lights that drift and blink. `at` holds x, y, z and a random number for each. */
export function glowworms(at: number[]) {
    const q = new THREE.PlaneGeometry(1, 1), g = new THREE.InstancedBufferGeometry(); g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('at', new THREE.InstancedBufferAttribute(new Float32Array(at), 4)); g.instanceCount = at.length / 4;
    const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { uTime: shared.uTime, uNight: shared.uNight, uWind: shared.uWind }, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      vertexShader: /* glsl */ `attribute vec4 at; uniform float uTime,uNight; uniform vec3 uWind; varying vec2 u; varying float vL;
void main(){
  u=position.xy*2.0; float s=at.w*61.0, t=uTime*(0.22+0.16*fract(at.w*7.0));
  // Each one glows for a second or two, then goes dark for longer; in strong wind they stay down.
  float on=pow(max(sin(uTime*(0.9+0.7*fract(at.w*13.0))+s),0.0),3.0); vL=on*smoothstep(0.55,0.95,uNight)*(1.0-smoothstep(0.75,1.0,uWind.x));
  vec3 p=at.xyz+vec3(sin(t*2.3+s)+0.5*sin(t*5.1+s*2.0),0.35*sin(t*3.1+s*3.0),cos(t*1.9+s*1.7)+0.5*cos(t*4.3+s))*0.9;
  vec4 m=viewMatrix*vec4(p,1.0); float z=max(-m.z,0.1); m.xy+=position.xy*max(0.20,z*0.0105); gl_Position=vL<0.01?vec4(2.0,2.0,2.0,1.0):projectionMatrix*m;
}`,
      fragmentShader: 'varying vec2 u; varying float vL; void main(){ float r=length(u); if(r>1.0) discard; float k=1.0-r; gl_FragColor=vec4(vec3(0.60,1.0,0.16)*vL*(0.85*k*k*k+1.5*smoothstep(0.66,0.92,k)),0.0); }',
    }));
    mesh.frustumCulled = false; mesh.renderOrder = 6.5; return mesh;
}

/** Fireflies around the camp and the palm groves, and a shooting star now and then. Everything fades in with the night. */
export class NightLife {
  mesh: THREE.Mesh; private wait = 5; private t = 1; private life = 1; private from = new THREE.Vector3(); private to = new THREE.Vector3(); private a = new THREE.Vector3();
  constructor(palms: { x: number; z: number }[]) {
    const r = rng(77), at: number[] = []; const put = (x: number, z: number) => at.push(x, groundAt(x, z) + 0.35 + r() * 1.5, z, r());
    for (let i = 0; i < 26; i++) { const a = r() * 6.283, d = 4.5 + r() * 9, x = CAMP.x + Math.cos(a) * d, z = CAMP.z + Math.sin(a) * d; if (Math.hypot(x - FIRE.x, z - FIRE.z) > 3) put(x, z); }
    palms.forEach((p) => { if (Math.hypot(p.x - CAMP.x, p.z - CAMP.z) > 14) put(p.x + (r() - 0.5) * 7, p.z + (r() - 0.5) * 7); });
    this.mesh = glowworms(at);
  }
  /** `yaw` is where the camera looks: most shooting stars fall where they can be seen. */
  update(dt: number, yaw: number) {
    const night = shared.uNight.value, m = shared.uMeteor.value; this.mesh.visible = night > 0.5 || dt <= 0;
    if (this.t >= 1) {
      m.w = 0; if (night < 0.9 || (this.wait -= dt) > 0) return; this.wait = 9 + Math.random() * 22; this.t = 0; this.life = 0.5 + Math.random() * 0.5;
      const a = yaw + (Math.random() - 0.5) * 1.1, e = 0.17 + Math.random() * 0.22, s = Math.random() < 0.5 ? -1 : 1, b = a + s * (0.16 + Math.random() * 0.22), f = Math.max(0.06, e - 0.06 - Math.random() * 0.12), dir = (o: THREE.Vector3, y: number, h: number) => o.set(Math.sin(y) * Math.cos(h), Math.sin(h), Math.cos(y) * Math.cos(h));
      dir(this.from, a, e); dir(this.to, b, f);
    }
    this.t = Math.min(1, this.t + dt / this.life); this.a.copy(this.from).lerp(this.to, this.t); m.set(this.a.x, this.a.y, this.a.z, Math.sin(Math.PI * Math.min(1, this.t * 1.02)));
    shared.uMeteorTail.value.copy(this.from).lerp(this.to, Math.max(0, this.t - 0.42));
  }
}
