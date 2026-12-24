import * as THREE from 'three';
import type { Wind } from '../world/wind';
import { LAMP_GLSL, shared } from '../world/shared';

const N = 14000, BOX = new THREE.Vector3(46, 28, 46), damp = THREE.MathUtils.damp, ss = THREE.MathUtils.smoothstep;
/** Falling snow in a box of air in front of the camera: clear most of the time, a quiet snowfall now and then, driven sideways in a blizzard. */
export class Snowfall {
  mesh: THREE.Mesh; /** 0 clear, 1 snowing */ now = 0; private t = 0; private next = 75; private spell = 0; private drift = { value: new THREE.Vector3() }; private at = { value: new THREE.Vector3() }; private speed = { value: new THREE.Vector3(0, -1, 0) }; private look = { value: new THREE.Vector2() }; private px = { value: 0.001 }; private geo = new THREE.InstancedBufferGeometry(); private share = 1;
  constructor() {
    const q = new THREE.PlaneGeometry(1, 1), s = new Float32Array(N * 4); for (let i = 0; i < s.length; i++) s[i] = Math.random(); this.geo.index = q.index; this.geo.setAttribute('position', q.attributes.position); this.geo.setAttribute('seed', new THREE.InstancedBufferAttribute(s, 4));
    this.mesh = new THREE.Mesh(this.geo, new THREE.ShaderMaterial({
      uniforms: { uTime: shared.uTime, uSunCol: shared.uSunCol, uAmb: shared.uAmb, uCarInv: shared.uCarInv, uHead: shared.uHead, uTail: shared.uTail, uDrift: this.drift, uAt: this.at, uSpeed: this.speed, uLook: this.look, uPx: this.px }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: /* glsl */ `attribute vec4 seed; uniform vec3 uDrift,uAt,uSpeed; uniform vec2 uLook; uniform float uTime,uPx; uniform mat4 uCarInv; varying vec2 u; varying vec3 vW; varying float vA;
void main(){
  vec3 B=vec3(${BOX.x.toFixed(1)},${BOX.y.toFixed(1)},${BOX.z.toFixed(1)}), p=seed.xyz*B+uDrift*(0.8+0.4*seed.w); p.xz+=vec2(sin(uTime*(0.7+seed.w)+seed.x*40.0),cos(uTime*(0.6+seed.x)+seed.z*40.0))*0.35*(1.0-uLook.y);
  p=mod(p-uAt,B)-0.5*B; vec3 e=smoothstep(0.5*B,0.36*B,abs(p)); p+=uAt; vW=p; u=position.xy*2.0;
  vec3 q=abs((uCarInv*vec4(p,1.0)).xyz-vec3(0.0,0.55,0.0))-vec3(0.9,1.0,2.3); vec4 v=viewMatrix*vec4(p,1.0); float d=-v.z, r=0.026+0.040*seed.w*seed.w, w=max(r,d*uPx*0.9);
  vA=e.x*e.y*e.z*min(1.0,r/w*1.4)*smoothstep(0.7,2.6,d)*step(0.0,max(q.x,max(q.y,q.z)));
  // Fast flakes smear along their path.
  vec2 go=(viewMatrix*vec4(uSpeed,0.0)).xy*0.022*uLook.y; float l=length(go); vec2 a=l>1e-4?go/l:vec2(0.0,1.0); v.xy+=a*position.y*(w*2.0+l)+vec2(-a.y,a.x)*position.x*w*2.0; vA*=w*2.0/(w*2.0+l*0.6); gl_Position=projectionMatrix*v;
}`,
      fragmentShader: `uniform vec3 uSunCol,uAmb; uniform vec2 uLook; ${LAMP_GLSL} varying vec2 u; varying vec3 vW; varying float vA; void main(){ float a=vA*uLook.x*smoothstep(1.0,0.25,length(u))*0.95; if(a<0.004) discard; vec3 c=vec3(0.93,0.96,1.0)*(dot(uSunCol,vec3(0.33))*0.17+uAmb*0.52)+lampLight(vW)*1.6; gl_FragColor=vec4(c*a,a); }`,
    })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 6.5;
    this.mesh.onBeforeRender = (r, _s, cam) => { const t = r.getRenderTarget(), h = t ? t.height : r.domElement.height; this.at.value.set(0, 0, -17).applyMatrix4(cam.matrixWorld); this.px.value = 1 / ((cam as THREE.PerspectiveCamera).projectionMatrix.elements[5] * h); };
  }
  quality(k: number) { this.share = 0.35 + 0.65 * k; }
  /** Start a snowfall now. */
  begin(seconds = 70) { this.spell = seconds; }
  update(dt: number, wind: Wind, scene: THREE.Scene, /** the least snow there may be */ least = 0) {
    this.t += dt; if (this.spell > 0) { this.spell -= dt; if (this.spell <= 0) this.next = 110 + Math.random() * 120; } else if ((this.next -= dt) < 0) this.begin(55 + Math.random() * 50);
    this.now = damp(this.now, Math.max(least, this.spell > 0 ? 1 : 0), 0.28, dt); const storm = wind.inStorm, k = Math.min(1, Math.max(this.now * 0.62, storm)), v = this.speed.value, blow = 0.5 + 2.2 * wind.gust * wind.gust + 15 * storm;
    v.set(0.8 * blow, -1.15 - 1.5 * storm, -0.6 * blow); this.drift.value.addScaledVector(v, dt); for (const c of ['x', 'y', 'z'] as const) this.drift.value[c] %= BOX[c] * 5; // the 0.8 to 1.2 spread repeats after five boxes
this.look.value.set(ss(k, 0, 0.12), ss(storm, 0.1, 0.7)); this.geo.instanceCount = Math.ceil(N * this.share * (0.15 + 0.85 * k)); this.mesh.visible = k > 0.01 || this.t < 1;
    // Snow in the air hides the far mountains a little.
    const fog = scene.fog as THREE.FogExp2; fog.density += 0.0017 * Math.max(0, this.now - 0.35) + 0.004 * storm; shared.uFogDen.value = fog.density;
  }
}
