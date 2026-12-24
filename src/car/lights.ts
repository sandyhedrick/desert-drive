import * as THREE from 'three';
import { FOREST } from '../world/place';
import { shared } from '../world/shared';

import type { CarSpec } from './cars';

const damp = THREE.MathUtils.damp;

/** The pattern a pair of dipped headlamps throws: two bright pools side by side, cut off along the top, softer towards the edges. */
function beam() {
  const n = 256, d = new Uint8Array(n * n * 4), ss = THREE.MathUtils.smoothstep;
  for (let j = 0, k = 0; j < n; j++) for (let i = 0; i < n; i++, k += 4) {
    const x = (i + 0.5) / n * 2 - 1, y = (j + 0.5) / n * 2 - 1, pool = (c: number) => Math.exp(-(((x - c) / 0.27) ** 2) - (((y + 0.02) / 0.17) ** 2)), wide = Math.exp(-((x / 0.70) ** 2) - (((y + 0.16) / 0.36) ** 2));
    const streak = 0.92 + 0.08 * Math.sin(x * 46) * Math.sin(x * 17 + 1), v = Math.min(1, (0.72 * (pool(-0.24) + pool(0.24)) + 0.42 * wide) * streak) * (1 - 0.94 * ss(y, 0.05, 0.17)) * (1 - ss(Math.hypot(x, y), 0.80, 0.98));
    d[k] = 255 * v; d[k + 1] = 255 * v * 0.965; d[k + 2] = 255 * v * 0.89; d[k + 3] = 255;
  }
  const t = new THREE.DataTexture(d, n, n); t.magFilter = t.minFilter = THREE.LinearFilter; t.colorSpace = THREE.NoColorSpace; t.needsUpdate = true; return t;
}

/** Headlights and tail lights. They come on by themselves at dusk and in sandstorms. */
export class CarLights {
  /** null: automatic */ wish: boolean | null = null; on = false; /** dimmer when seen from close by, as eyes adjust */ glare = 1; private level = 0; private stop = 0; private spot: THREE.SpotLight; private lens: THREE.ShaderMaterial; private rays: THREE.ShaderMaterial; private red: THREE.MeshStandardMaterial[] = [];
  private lean = false; private pattern = beam();
  /** The full beam has a pattern and throws shadows; the simple one is for slower devices. */
  quality(full: boolean) { this.lean = !full; this.spot.map = full ? this.pattern : null; this.spot.castShadow = full; }
  private white: THREE.MeshStandardMaterial[] = []; private shafts: THREE.Mesh[] = []; private at!: THREE.BufferAttribute; private kind!: THREE.BufferAttribute;
  constructor(private car: THREE.Group, spec: CarSpec) {
    const s = (this.spot = new THREE.SpotLight(0xffffff, 0, 75, 0.78, 1, 1.05)); s.target.position.set(0, -0.30, 13); car.add(s, s.target);
    s.map = this.pattern; s.castShadow = true; s.shadow.mapSize.set(1024, 1024); s.shadow.camera.near = 0.3; s.shadow.camera.far = 60; s.shadow.bias = -0.004; s.shadow.normalBias = 0.06; s.shadow.autoUpdate = false;
    // Lenses, with a glow around each one that shows when they face the camera.
    const g = new THREE.BufferGeometry(), P: number[] = [], U: number[] = [], C: number[] = [], I: number[] = [];
    for (const e of [-1, 1]) for (const kind of [0, 1, 2]) { const o = P.length / 3; for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { P.push(e, 0, 0); U.push(a, b); C.push(0, kind); } I.push(o, o + 1, o + 2, o, o + 2, o + 3); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('kind', new THREE.Float32BufferAttribute(C, 2)); g.setIndex(I); this.at = g.attributes.position as THREE.BufferAttribute; this.kind = g.attributes.kind as THREE.BufferAttribute;
    const add = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor } as const;
    this.lens = new THREE.ShaderMaterial({ uniforms: { uOn: { value: 0 }, uStop: { value: 0 } }, ...add, vertexShader: /* glsl */ `attribute vec2 kind; varying vec2 u; varying float vK,vF;
void main(){ u=uv; vK=kind.y; vec4 m=modelViewMatrix*vec4(position,1.0); vec3 n=normalize(mat3(modelViewMatrix)*vec3(0.0,0.0,kind.y>1.5?-1.0:1.0)); vF=max(dot(n,normalize(-m.xyz)),0.0);
  if(kind.y<0.5) m=modelViewMatrix*vec4(position+vec3(uv*kind.x,0.0),1.0); else { m.xy+=uv*kind.x; m.xyz*=1.0-0.35/length(m.xyz); } gl_Position=projectionMatrix*m; }`,
    fragmentShader: /* glsl */ `varying vec2 u; varying float vK,vF; uniform float uOn,uStop;
void main(){ float r=length(u); if(r>1.0) discard; vec3 c; if(vK<0.5) c=vec3(5.5,5.1,4.4)*uOn*(1.0-0.45*r*r)*smoothstep(1.0,0.9,r); else if(vK<1.5) c=vec3(1.0,0.92,0.76)*uOn*vF*vF*(0.75*pow(1.0-r,3.0)+1.4*pow(1.0-r,12.0)); else c=vec3(1.0,0.05,0.02)*(0.22*uOn+0.75*uStop)*vF*pow(1.0-r,3.0); gl_FragColor=vec4(c,0.0); }` });
    const lens = new THREE.Mesh(g, this.lens); lens.frustumCulled = false; lens.renderOrder = 7; car.add(lens);
    // Faint shafts of light in the haze, stronger when the air is full of sand.
    const cone = new THREE.CylinderGeometry(0.10, 1, 1, 28, 12, true).rotateX(-Math.PI / 2).translate(0, 0, 0.5), a = cone.attributes.position; for (let i = 0; i < a.count; i++) { const z = a.getZ(i), k = 0.10 + 2.7 * z, l = Math.hypot(a.getX(i), a.getY(i)) || 1; a.setXYZ(i, (a.getX(i) / l) * k, (a.getY(i) / l) * k * 0.42 - 0.95 * z, z * 15); } cone.computeVertexNormals();
    this.rays = new THREE.ShaderMaterial({ uniforms: { uOn: { value: 0 }, uTime: shared.uTime, uNoise: shared.uNoise }, ...add, side: THREE.DoubleSide, vertexShader: 'varying vec3 vN,vV,vW; varying float vZ; void main(){ vZ=position.z/15.0; vec4 w=modelMatrix*vec4(position,1.0), m=viewMatrix*w; vW=w.xyz; vN=normalMatrix*normal; vV=-m.xyz; gl_Position=projectionMatrix*m; }',
      fragmentShader: 'varying vec3 vN,vV,vW; varying float vZ; uniform float uOn,uTime; uniform sampler2D uNoise; void main(){ float f=abs(dot(normalize(vN),normalize(vV))), n=texture2D(uNoise,vW.xz*0.035+uTime*vec2(-0.05,0.038)).g; float a=uOn*pow(f,3.4)*pow(clamp(1.0-vZ,0.0,1.0),2.2)*smoothstep(0.0,0.03,vZ)*(0.35+1.3*n); gl_FragColor=vec4(vec3(1.0,0.90,0.72)*a,0.0); }' });
    for (let k = 0; k < 2; k++) { const m = new THREE.Mesh(cone, this.rays); m.frustumCulled = false; m.renderOrder = 5.8; car.add(m); this.shafts.push(m); }
    this.fit(spec);
  }
  /** Move the lamps to where this car has them. */
  fit({ lamp, tail }: CarSpec) {
    this.spot.position.set(0, lamp.y + 0.275, lamp.z + 0.125); this.shafts.forEach((m, k) => m.position.set((k ? 1 : -1) * lamp.x, lamp.y, lamp.z));
    for (let i = 0; i < this.at.count; i++) { const e = i < this.at.count / 2 ? -1 : 1, k = this.kind.getY(i), p = k === 2 ? tail : lamp; this.at.setXYZ(i, e * p.x, p.y, p.z + (k === 1 ? 0.05 : 0)); this.kind.setX(i, [lamp.r, 0.85, 0.55][k]); } this.at.needsUpdate = this.kind.needsUpdate = true;
    this.red = []; this.white = [];
    this.car.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined; if (m?.name === 'back' && !this.red.includes(m)) { m.emissive.setRGB(1, 0.02, 0.01); m.emissiveIntensity = 0; this.red.push(m); } if (m?.name === 'lamp' && !this.white.includes(m)) this.white.push(m); });
  }
  /** L key: on or off by hand. The automatic setting comes back when the hand setting and the time of day agree again. */
  toggle() { this.wish = !this.on; }
  update(dt: number, dark: number, storm: number, braking: boolean, car: THREE.Object3D) {
    const auto = dark > (this.on ? 0.25 : 0.4) || storm > (this.on ? 0.35 : 0.5); if (this.wish === auto) this.wish = null; this.on = this.wish ?? auto;
    this.level = damp(this.level, this.on ? 1 : 0, this.on ? 9 : 14, dt); if (this.level < 0.002) this.level = 0; this.stop = damp(this.stop, braking ? 1 : 0, 18, dt); const l = this.level, dim = 0.45 + 0.55 * dark; // lamps look weaker by daylight
    this.spot.intensity = (FOREST ? 4 : 1) * (this.lean ? 30 : 95) * l * this.glare; if (!this.lean) this.spot.shadow.autoUpdate = l > 0; this.lens.uniforms.uOn.value = l * dim; this.lens.uniforms.uStop.value = this.stop * dim; this.rays.uniforms.uOn.value = l * (0.045 * dark + 0.17 * storm);
    for (const m of this.white) m.emissiveIntensity = 2.6 * l * dim; for (const m of this.red) m.emissiveIntensity = 0.55 * l + 2.6 * this.stop; shared.uHead.value.setRGB(1, 0.92, 0.76).multiplyScalar(l * 1.15); shared.uTail.value.setRGB(1, 0.05, 0.02).multiplyScalar(0.10 * l + 0.42 * this.stop * dim); shared.uCarInv.value.copy(car.matrixWorld).invert();
  }
}
