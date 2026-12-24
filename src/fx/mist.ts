import * as THREE from 'three';
import { FALL, level, MEADOW, river, shore, trail, woods } from '../world/forestland';
import { SIZE, X0, Z0 } from '../world/land';
import { rng } from '../world/noise';
import { LAMP_GLSL, shared } from '../world/shared';
import { groundAt } from '../world/terrain';

const quads = (data: number[], name: string) => { const q = new THREE.PlaneGeometry(1, 1), g = new THREE.InstancedBufferGeometry(); g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(data), 4)); g.instanceCount = data.length / 4; return g; };
const LAND = `uniform sampler2D uHeight; float groundH(vec2 p){ return textureLod(uHeight,(p-vec2(${X0.toFixed(1)},${Z0.toFixed(1)})+0.5)/${(SIZE + 1).toFixed(1)},0.0).r; }`;
/** Morning mist lying low over the river, the meadow and the hollows, and shafts of sun coming down between the trees. */
export class Mist {
  group = new THREE.Group(); private thick = { value: 0 }; private shine = { value: 0 }; private veil: THREE.Mesh; private beams: THREE.Mesh; private n = [0, 0];
  constructor() {
    const r = rng(613), low: number[] = [], rays: number[] = [];
    for (let z = FALL.z + 14; z < 150; z += 9) { const q = river(z); low.push(q.x + (r() - 0.5) * 6, level(z) + 0.7, z, 9 + 8 * r()); }
    for (let i = 0; i < 34; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * MEADOW.r * 1.1, x = MEADOW.x + Math.cos(a) * d, z = MEADOW.z + Math.sin(a) * d; low.push(x, groundAt(x, z) + 0.9, z, 11 + 9 * r()); }
    for (let i = 0; i < 4000 && low.length < 4 * 190; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * 215, x = Math.cos(a) * d, z = -150 + Math.sin(a) * d; if (Math.abs(trail(x, z)) < 45 && woods(x, z) > 0.3) low.push(x, groundAt(x, z) + 0.8 + r(), z, 10 + 9 * r()); }
    for (let i = 0; i < 20000 && rays.length < 4 * 420; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * 215, x = Math.cos(a) * d, z = -150 + Math.sin(a) * d, t = Math.abs(trail(x, z)), w = woods(x, z); if (t < 34 && w > 0.05 && w < 0.97 && shore(x, z) > -2) rays.push(x, groundAt(x, z), z, r()); }
    this.n = [low.length / 4, rays.length / 4]; const look = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor } as const;
    this.veil = new THREE.Mesh(quads(low, 'at'), new THREE.ShaderMaterial({ uniforms: { ...shared, uThick: this.thick }, ...look,
      vertexShader: /* glsl */ `attribute vec4 at; uniform float uTime; uniform vec3 uWind; varying vec2 u; varying vec3 vW; varying float vA,vS;
void main(){ u=position.xy*2.0; vS=fract(at.w*7.31); float T=uTime*0.05+vS*40.0; vec3 p=at.xyz+vec3(sin(T)*4.0,0.25*sin(T*1.7),cos(T*0.8)*4.0), e=cameraPosition-p; float d=length(e); vA=smoothstep(5.0,16.0,d)*(1.0-smoothstep(120.0,170.0,d)); vec3 X=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]), Y=normalize(mix(vec3(0.0,1.0,0.0),vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]),0.55)); vW=p+X*position.x*at.w+Y*position.y*at.w*0.42; gl_Position=vA<0.01?vec4(2.0,2.0,2.0,1.0):projectionMatrix*viewMatrix*vec4(vW,1.0); }`,
      fragmentShader: /* glsl */ `uniform sampler2D uNoise; uniform float uTime,uThick; uniform vec3 uSunCol,uAmb,uSunDir; ${LAND} ${LAMP_GLSL} varying vec2 u; varying vec3 vW; varying float vA,vS;
void main(){ float r=length(u); if(r>1.0) discard; float n=texture2D(uNoise,u*vec2(0.075,0.035)+vS*vec2(5.3,3.7)+vec2(uTime*0.0025,0.0)).g*0.65+texture2D(uNoise,u*vec2(0.19,0.08)-vS*3.1+vec2(uTime*0.004,0.0)).g*0.35; float a=smoothstep(1.0,0.05,r+(n-0.48)*1.5)*(1.0-r*r)*vA*uThick*smoothstep(-0.05,1.3,vW.y-groundH(vW.xz))*0.34; if(a<0.004) discard;
  float g=pow(max(0.0,dot(normalize(vW-cameraPosition),uSunDir)),4.0); gl_FragColor=vec4((uSunCol*(0.050+0.20*g)+uAmb*vec3(0.40,0.45,0.44)+lampLight(vW)*0.6)*a,a); }` }));
    this.beams = new THREE.Mesh(quads(rays, 'at'), new THREE.ShaderMaterial({ uniforms: { ...shared, uShine: this.shine }, ...look, side: THREE.DoubleSide,
      vertexShader: /* glsl */ `attribute vec4 at; uniform float uTime,uShine; uniform vec3 uSunDir,uSunCol; varying vec2 u; varying vec3 vC; varying float vA,vS;
void main(){ u=vec2(position.x*2.0,position.y+0.5); vS=at.w; vec3 A=normalize(uSunDir+vec3(0.0,0.10,0.0)), p=at.xyz-A*0.6, e=cameraPosition-at.xyz; float L=(9.0+7.0*fract(at.w*13.7))/max(A.y,0.35), w=1.1+3.2*pow(fract(at.w*5.3),2.0), d=length(e.xz); vec3 q=p+A*u.y*L, s=normalize(cross(A,cameraPosition-q));
  vec3 V=normalize(q-cameraPosition); float g=0.05+1.0*pow(max(0.0,dot(V,uSunDir)),4.0); vA=uShine*g*(0.35+0.65*sin(uTime*(0.10+0.12*fract(at.w*3.1))+at.w*50.0)*0.5+0.3)*smoothstep(6.0,22.0,length(cameraPosition-q))*(1.0-smoothstep(60.0,95.0,d)); vC=uSunCol; gl_Position=vA<0.004?vec4(2.0,2.0,2.0,1.0):projectionMatrix*viewMatrix*vec4(q+s*position.x*w*(1.0+0.5*(1.0-u.y)),1.0); }`,
      fragmentShader: /* glsl */ `uniform sampler2D uNoise; uniform float uTime; varying vec2 u; varying vec3 vC; varying float vA,vS;
void main(){ float e=1.0-u.x*u.x, n=texture2D(uNoise,vec2(u.x*0.05+vS*7.0,u.y*0.06+vS*3.0-uTime*0.004)).g; float a=e*e*e*smoothstep(0.0,0.45,u.y)*smoothstep(1.0,0.45,u.y)*(0.45+0.9*n)*vA*0.050; if(a<0.0015) discard; gl_FragColor=vec4(vC*vec3(1.0,0.97,0.86)*a,a*0.25); }` }));
    this.veil.frustumCulled = this.beams.frustumCulled = false; this.veil.renderOrder = 5.8; this.beams.renderOrder = 5.9; this.group.add(this.veil, this.beams);
  }
  quality(k: number) { (this.veil.geometry as THREE.InstancedBufferGeometry).instanceCount = Math.ceil(this.n[0] * (0.35 + 0.65 * k)); (this.beams.geometry as THREE.InstancedBufferGeometry).instanceCount = Math.ceil(this.n[1] * (0.4 + 0.6 * k)); }
  /** Returns how misty it is, 0 to 1. */
  update(hour: number, rain: number, storm: number) {
    const s = THREE.MathUtils.smoothstep, dawn = s(hour, 4.5, 7) * (1 - s(hour, 9.5, 12.5)), dusk = s(hour, 18.2, 20.5) * (1 - 0.35 * s(hour, 22, 24)) + (hour < 6 ? 0.65 * (1 - s(hour, 4.5, 6)) : 0), m = Math.min(1, dawn + 0.60 * dusk + 0.12 + 0.45 * rain) * (1 - 0.5 * storm); this.thick.value = m; this.veil.visible = m > 0.02;
    const sun = Math.min(1, shared.uSunCol.value.g / 2.2), night = shared.uNight.value; this.shine.value = sun * (0.45 + 0.75 * dawn) * (1 - 0.85 * rain) * (1 - 0.35 * night); this.beams.visible = this.shine.value > 0.01; return m;
  }
}
