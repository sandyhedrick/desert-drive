import * as THREE from 'three';
import type { Wind } from '../world/wind';
import { LAMP_GLSL, shared } from '../world/shared';

const N = 9000, BOX = new THREE.Vector3(44, 26, 44), damp = THREE.MathUtils.damp, ss = THREE.MathUtils.smoothstep;
/** Rain in a box of air in front of the camera: a light shower now and then, and a downpour in a storm. */
export class Rain {
  mesh: THREE.Mesh; /** 0 dry, about 0.5 in a shower, 1 in a storm */ now = 0; private t = 0; private next = 95; private spell = 0; private drift = { value: new THREE.Vector3() }; private at = { value: new THREE.Vector3() }; private speed = { value: new THREE.Vector3(0, -1, 0) }; private look = { value: 0 }; private px = { value: 0.001 }; private geo = new THREE.InstancedBufferGeometry(); private share = 1;
  constructor() {
    const q = new THREE.PlaneGeometry(1, 1), s = new Float32Array(N * 4); for (let i = 0; i < s.length; i++) s[i] = Math.random(); this.geo.index = q.index; this.geo.setAttribute('position', q.attributes.position); this.geo.setAttribute('seed', new THREE.InstancedBufferAttribute(s, 4));
    this.mesh = new THREE.Mesh(this.geo, new THREE.ShaderMaterial({
      uniforms: { uSunCol: shared.uSunCol, uAmb: shared.uAmb, uCarInv: shared.uCarInv, uHead: shared.uHead, uTail: shared.uTail, uDrift: this.drift, uAt: this.at, uSpeed: this.speed, uLook: this.look, uPx: this.px }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: /* glsl */ `attribute vec4 seed; uniform vec3 uDrift,uAt,uSpeed; uniform float uPx; uniform mat4 uCarInv; varying vec2 u; varying vec3 vW; varying float vA;
void main(){
  vec3 B=vec3(${BOX.x.toFixed(1)},${BOX.y.toFixed(1)},${BOX.z.toFixed(1)}), p=mod(seed.xyz*B+uDrift*(0.8+0.4*seed.w)-uAt,B)-0.5*B, e=smoothstep(0.5*B,0.34*B,abs(p)); p+=uAt; vW=p; u=position.xy*2.0;
  vec3 q=abs((uCarInv*vec4(p,1.0)).xyz-vec3(0.0,0.55,0.0))-vec3(0.9,1.0,2.3); vec4 v=viewMatrix*vec4(p,1.0); float d=-v.z, r=0.006, w=max(r,d*uPx*0.55); vA=e.x*e.y*e.z*min(1.0,r/w*2.2)*smoothstep(0.6,2.2,d)*step(0.0,max(q.x,max(q.y,q.z)));
  vec2 go=(viewMatrix*vec4(uSpeed,0.0)).xy*0.036; float l=length(go); vec2 a=l>1e-4?go/l:vec2(0.0,1.0); v.xy+=a*position.y*(w*2.0+l)+vec2(-a.y,a.x)*position.x*w*2.0; gl_Position=projectionMatrix*v;
}`,
      fragmentShader: `uniform vec3 uSunCol,uAmb; uniform float uLook; ${LAMP_GLSL} varying vec2 u; varying vec3 vW; varying float vA; void main(){ float a=vA*uLook*(1.0-u.x*u.x)*(1.0-u.y*u.y)*0.85; if(a<0.003) discard; vec3 c=vec3(0.80,0.87,0.92)*(dot(uSunCol,vec3(0.33))*0.12+uAmb*0.55)+lampLight(vW)*1.4; gl_FragColor=vec4(c*a,a); }`,
    })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 6.5;
    this.mesh.onBeforeRender = (r, _s, cam) => { const t = r.getRenderTarget(), h = t ? t.height : r.domElement.height; this.at.value.set(0, 0, -16).applyMatrix4(cam.matrixWorld); this.px.value = 1 / ((cam as THREE.PerspectiveCamera).projectionMatrix.elements[5] * h); };
  }
  quality(k: number) { this.share = 0.4 + 0.6 * k; }
  /** Start a shower now. */
  begin(seconds = 60) { this.spell = seconds; }
  update(dt: number, wind: Wind, going: boolean) {
    this.t += dt; if (going) { if (this.spell > 0) { this.spell -= dt; if (this.spell <= 0) this.next = 130 + Math.random() * 130; } else if ((this.next -= dt) < 0) this.begin(45 + Math.random() * 35); }
    const storm = wind.inStorm; this.now = damp(this.now, Math.max(this.spell > 0 ? 0.45 : 0, storm), storm > this.now ? 1.2 : 0.35, dt); const v = this.speed.value, blow = 0.5 + 1.6 * wind.gust + 4.5 * storm;
    v.set(0.8 * blow, -8.2 - 2.4 * storm, -0.6 * blow); this.drift.value.addScaledVector(v, dt); for (const c of ['x', 'y', 'z'] as const) this.drift.value[c] %= BOX[c] * 5; // the 0.8 to 1.2 spread repeats after five boxes
    this.look.value = ss(this.now, 0, 0.3) * (0.75 + 0.25 * this.now); this.geo.instanceCount = Math.ceil(N * this.share * (0.12 + 0.88 * this.now)); this.mesh.visible = this.now > 0.01 || this.t < 1; shared.uRain.value = this.now;
  }
}
