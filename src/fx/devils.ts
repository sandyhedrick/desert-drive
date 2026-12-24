import * as THREE from 'three';
import { shared } from '../world/shared';
import { shoreZ } from '../world/surf';
import { CAMP } from '../world/camp';
import { groundAt, WIND } from '../world/terrain';

const COUNT = 3, EACH = 300;
interface Devil { x: number; z: number; age: number; life: number; size: number; turn: number; wait: number }

/** Dust devils: spinning columns that wander the dunes for half a minute. The particles are animated entirely on the GPU. */
export class Devils {
  mesh: THREE.Mesh; list: Devil[] = []; private u = Array.from({ length: COUNT }, () => new THREE.Vector4());
  constructor() {
    for (let i = 0; i < COUNT; i++) this.list.push({ x: 0, z: 0, age: 1, life: 0, size: 1, turn: 0, wait: 3 + i * 14 });
    const q = new THREE.PlaneGeometry(1, 1), g = new THREE.InstancedBufferGeometry(); g.index = q.index; g.setAttribute('position', q.attributes.position); g.instanceCount = COUNT * EACH;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { uTime: shared.uTime, uNoise: shared.uNoise, uSunCol: shared.uSunCol, uAmb: shared.uAmb, uD: { value: this.u } }, transparent: true, depthWrite: false,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: /* glsl */ `uniform vec4 uD[${COUNT}]; uniform float uTime; varying vec2 u; varying float vA,vS,vLit;
float h1(float n){ return fract(sin(n*12.9898)*43758.5453); }
void main(){
  int id=gl_InstanceID/${EACH}; float n=float(gl_InstanceID)*0.731+1.0, a=h1(n), b=h1(n+31.7), c=h1(n+77.1); vec4 d=uD[id];
  float S=abs(d.w); bool skirt=c<0.36; float t=fract(uTime*(skirt?0.55:0.20+0.12*b)+a), H=skirt?0.5+1.1*t:t*t*0.3*11.0+t*7.7;
  float R=skirt?0.5+t*3.4:0.28+pow(t,1.35)*2.1*(0.7+0.6*b);
  float ang=a*6.283+uTime*(skirt?3.2:6.4/(0.6+R*0.35))+H*0.7;
  // The column leans and snakes as it climbs.
  vec2 lean=vec2(sin(uTime*0.9+H*0.32+float(id)*2.0),cos(uTime*0.7+H*0.27))*H*0.085+vec2(0.8,-0.6)*H*0.10;
  vec3 p=d.xyz+vec3(lean.x+cos(ang)*R,H,lean.y+sin(ang)*R)*vec3(S,S,S);
  float size=(skirt?0.9+1.5*t:0.55+1.75*t)*S;
  vA=(skirt?0.42*(1.0-t):0.52*smoothstep(0.0,0.08,t)*(1.0-smoothstep(0.55,1.0,t)))*smoothstep(0.0,0.6,S); vS=b;
  vLit=0.86+0.50*cos(ang-2.7); // brighter on the side facing the sun
  float r=b*6.283+uTime*1.5; mat2 m=mat2(cos(r),sin(r),-sin(r),cos(r)); u=position.xy*2.0;
  vec4 v=viewMatrix*vec4(p,1.0); v.xy+=m*position.xy*size; v.z+=0.4; gl_Position=S<0.02?vec4(2.0,2.0,2.0,1.0):projectionMatrix*v;
}`,
      fragmentShader: /* glsl */ `uniform sampler2D uNoise; uniform vec3 uSunCol,uAmb; varying vec2 u; varying float vA,vS,vLit;
void main(){ float r=length(u); if(r>1.0) discard; float n=texture2D(uNoise,u*0.075+vS*vec2(5.3,3.7)).g;
  float a=vA*smoothstep(1.0,0.1,r+(n-0.42)*2.2); vec3 c=vec3(0.90,0.63,0.38)*(uSunCol*0.20*vLit*(0.6+0.8*n)+vec3(0.17,0.19,0.21)*uAmb); gl_FragColor=vec4(c*a,a); }`,
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 5;
  }
  /** `push` receives the sideways shove on the car, in m/s2. */
  update(dt: number, car: THREE.Vector3, gust: number, push: THREE.Vector3) {
    this.list.forEach((d, i) => {
      if (d.wait > 0) {
        d.wait -= dt; this.u[i].w = 0; if (d.wait > 0) return;
        const a = Math.random() * 6.283, r = 22 + Math.random() * 26; d.x = car.x + Math.cos(a) * r; d.z = car.z + Math.sin(a) * r;
        if (d.z - shoreZ(d.x) > -40) { d.wait = 4; return; } // they need hot, dry ground
        d.age = 0; d.life = 24 + Math.random() * 16; d.size = 0.65 + Math.random() * 0.6; d.turn = Math.random() * 6.283;
      }
      d.age += dt; d.turn += (Math.random() - 0.5) * 4 * dt; const v = 2.2 + gust * 2;
      d.x += (WIND.x * v + Math.cos(d.turn) * 2.4) * dt; d.z += (WIND.y * v + Math.sin(d.turn) * 2.4) * dt;
      const s = d.size * Math.min(1, d.age / 4) * Math.min(1, (d.life - d.age) / 5) * THREE.MathUtils.clamp((-32 - (d.z - shoreZ(d.x))) / 12, 0, 1);
      const camp = THREE.MathUtils.clamp((Math.hypot(d.x - CAMP.x, d.z - CAMP.z) - CAMP.r - 2) / 7, 0, 1); // die out before reaching the tent
      if (d.age > d.life || Math.hypot(d.x - car.x, d.z - car.z) > 130) { d.wait = 8 + Math.random() * 22; this.u[i].w = 0; return; }
      this.u[i].set(d.x, groundAt(d.x, d.z), d.z, Math.max(0, s * camp));
      const dx = car.x - d.x, dz = car.z - d.z, r = Math.hypot(dx, dz); if (r < 5 && r > 0.2) { const k = 5 * s * camp * (1 - r / 5); push.x += (-dz / r) * k; push.z += (dx / r) * k; }
    });
  }
}
