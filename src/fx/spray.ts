import * as THREE from 'three';
import type { WheelState } from '../car/vehicle';
import { LAMP_GLSL, shared } from '../world/shared';
import { shoreZ } from '../world/surf';
import { FOREST, SNOW } from '../world/place';
import { groundAt, SIZE, WIND, X0, Z0 } from '../world/terrain';

/**
 * Sand, dust and water thrown up by the wheels. Each particle is written once, when it is born; the graphics card
 * works out where it is from its age, so thousands cost the processor almost nothing.
 */
const DUST = 0, GRAIN = 1, DROP = 2, MIST = 3, SHEET = 4, /** a torn sheet of water, forest only */ WATER = 5;
const ss = THREE.MathUtils.smoothstep, clamp = THREE.MathUtils.clamp;

/** A ring of particles sharing one draw call. Only the part written since the last frame is sent to the graphics card. */
class Pool {
  geo = new THREE.InstancedBufferGeometry(); private a: Float32Array; private b: Float32Array; private c: Float32Array; private at: THREE.InstancedBufferAttribute[]; private head = 0; private fresh = 0;
  private flats: THREE.InstancedBufferGeometry[] = [];
  /** Use only part of the ring, for slower devices. */
  limit(n: number) { this.max = n; this.head %= n; this.fresh = Math.min(this.fresh, n); this.geo.instanceCount = n; for (const g of this.flats) g.instanceCount = n; }
  share(g: THREE.InstancedBufferGeometry) { this.flats.push(g); g.instanceCount = this.max; }
  constructor(private max: number) {
    const q = new THREE.PlaneGeometry(1, 1); this.geo.index = q.index; this.geo.setAttribute('position', q.attributes.position);
    this.a = new Float32Array(max * 4).fill(-1e4); this.b = new Float32Array(max * 4); this.c = new Float32Array(max * 4);
    this.at = [this.a, this.b, this.c].map((d, i) => { const t = new THREE.InstancedBufferAttribute(d, 4).setUsage(THREE.DynamicDrawUsage); this.geo.setAttribute(['pa', 'pb', 'pc'][i], t); return t; }); this.geo.instanceCount = max;
  }
  add(x: number, y: number, z: number, born: number, vx: number, vy: number, vz: number, life: number, size: number, kind: number, beach: number, wet: number) {
    const i = this.head * 4, { a, b, c } = this; a[i] = x; a[i + 1] = y; a[i + 2] = z; a[i + 3] = born; b[i] = vx; b[i + 1] = vy; b[i + 2] = vz; b[i + 3] = life; c[i] = size; c[i + 1] = kind + Math.random() * 0.999; c[i + 2] = beach; c[i + 3] = wet;
    this.head = (this.head + 1) % this.max; this.fresh = Math.min(this.fresh + 1, this.max);
  }
  send() {
    if (!this.fresh) return; const from = this.head - this.fresh;
    for (const t of this.at) { t.clearUpdateRanges(); if (from >= 0) t.addUpdateRange(from * 4, this.fresh * 4); else { t.addUpdateRange((from + this.max) * 4, -from * 4); t.addUpdateRange(0, this.head * 4); } t.needsUpdate = true; } this.fresh = 0;
  }
}

const MOVE = /* glsl */ `
attribute vec4 pa,pb,pc; uniform float uTime; uniform vec3 uWind; uniform sampler2D uHeight;
float groundH(vec2 p){ return textureLod(uHeight,(p-vec2(${X0.toFixed(1)},${Z0.toFixed(1)})+0.5)/${(SIZE + 1).toFixed(1)},0.0).r; }
/** Where a particle is at age t. Light dust is soon carried by the wind; grains and drops fly like thrown stones. */
vec3 flight(float kind,float t){
  if(kind==0.0){ vec3 w=vec3(${WIND.x.toFixed(2)},0.0,${WIND.y.toFixed(2)})*(0.35+3.2*uWind.x*uWind.x+3.0*uWind.z); float k=2.1; vec3 p=pa.xyz+w*max(t-0.35,0.0)*smoothstep(0.35,1.6,t)+pb.xyz*(1.0-exp(-k*t))/k; p.y+=0.10*t; return p; }
  if(kind==3.0){ float k=2.3, e=(1.0-exp(-k*t))/k; return pa.xyz+pb.xyz*e+vec3(1.2,-2.5,-0.9)*(t-e)/k; }
  float k=kind==4.0?1.3:kind==5.0?0.9:0.5, e=(1.0-exp(-k*t))/k; return vec3(pa.x+pb.x*e,pa.y+pb.y*t-4.9*t*t,pa.z+pb.z*e);
}`;
const TINT = /* glsl */ `
uniform vec3 uSunCol,uAmb; uniform float uLit;
${LAMP_GLSL}
/** Sunlight as this dust shows it. Snow scatters it about inside, so a cloud of powder looks white even in warm light. */
vec3 sunTone(){ return ${SNOW ? 'mix(uSunCol,vec3(0.94,0.98,1.06)*dot(uSunCol,vec3(0.34,0.40,0.26)),0.62)*0.74' : 'uSunCol'}; }
const float SHADE=${SNOW ? '1.75' : '1.0'};
/** The colour of the sand it came from: golden in the dunes, paler by the sea, dark when damp. */
vec3 sandTint(float beach,float wet){ vec3 c=${SNOW ? 'vec3(0.86,0.90,0.96)' : FOREST ? 'vec3(0.158,0.120,0.084)' : 'mix(vec3(0.76,0.52,0.305),vec3(0.80,0.625,0.41),beach)'}; return mix(c,pow(c,vec3(1.28))*0.52,wet); }`;
const BLEND = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor } as const;

export class Spray {
  mesh = new THREE.Group(); private solid: Pool; private haze: Pool; private carry = new Float32Array(16); private air = [0, 0, 0, 0]; /** in the forest: metres each wheel has rolled since it last left a ring on the water, whether it was in water, and how long it still drips */ private rings = [9, 9, 9, 9]; private inWater = [false, false, false, false]; private drip = [0, 0, 0, 0]; private wake = 0; private px = { value: 0.001 }; private lit = { value: 1 };

  private amount = 1; private shadow!: THREE.Mesh;
  /** How many particles, 0-1, and whether the dust throws a shadow. */
  quality(amount: number, shadow: boolean) { this.amount = amount; this.shadow.visible = shadow; this.solid.limit(Math.round(7000 * amount)); this.haze.limit(Math.round(620 * amount)); }
  constructor() {
    this.solid = new Pool(7000); this.haze = new Pool(620);
    const add = (geo: THREE.BufferGeometry, order: number, vertexShader: string, fragmentShader: string, extra = {}) => {
      const { uTime, uWind, uHeight, uNoise, uSunCol, uSunDir, uAmb, uCarInv, uHead, uTail } = shared, m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: { uTime, uWind, uHeight, uNoise, uSunCol, uSunDir, uAmb, uCarInv, uHead, uTail, uPx: this.px, uLit: this.lit }, ...BLEND, vertexShader: MOVE + vertexShader, fragmentShader: TINT + fragmentShader, ...extra }));
      m.frustumCulled = false; m.renderOrder = order; this.mesh.add(m); return m;
    };

    // Sand and water: grains drawn as short streaks along their path, torn sheets of sand, round drops and mist.
    add(this.solid.geo, 5, /* glsl */ `
uniform float uPx; varying vec2 u; varying vec4 vk; varying vec3 vs,vW;
void main(){
  float t=uTime-pa.w, life=pb.w, kind=floor(pc.y), seed=fract(pc.y); u=position.xy*2.0; vk=vec4(kind,seed,t/life,1.0); vs=vec3(pc.zw,0.0); vW=pa.xyz;
  if(t<0.0||t>=life){ gl_Position=vec4(2.0,2.0,2.0,1.0); return; }
  vec3 p=flight(kind,t); vW=p; vec4 m=viewMatrix*vec4(p,1.0);
  if(kind==1.0||kind==4.0${FOREST ? '||kind==2.0||kind==5.0' : ''}){
    vec4 q=viewMatrix*vec4(flight(kind,max(t-(kind==1.0?${FOREST ? '0.008' : '0.020'}:${FOREST ? 'kind==2.0?0.004+0.011*seed:' : ''}0.035),0.0)),1.0); vec2 d=m.xy-q.xy; float l=length(d); d=l>1e-4?d/l:vec2(0.0,1.0); vec2 n=${FOREST ? 'vec2(d.y,-d.x)' : 'vec2(-d.y,d.x)'};
    float w=pc.x, fine=-m.z*uPx*1.15; if(kind==4.0) w*=0.55+1.9*sqrt(t/life); ${FOREST ? 'else if(kind==5.0){ w*=0.40+1.75*sqrt(t/life); }' : ''} else { vk.w=min(1.0,w/fine); w=max(w,fine); } // never thinner than a pixel, only fainter
    m.xy+=d*position.y*(w*(kind==4.0?1.25:${FOREST ? 'kind==5.0?1.9:' : ''}1.0)+l)+n*position.x*w;
  } else {
    float s=kind==3.0?pc.x*(1.0+1.6*sqrt(t/life)):pc.x, a=seed*6.283, c=cos(a), i=sin(a); m.xy+=mat2(c,i,-i,c)*position.xy*s; m.z+=min(s*0.35,0.8);
  }
  gl_Position=projectionMatrix*m;
}`, /* glsl */ `
uniform sampler2D uNoise; varying vec2 u; varying vec4 vk; varying vec3 vs,vW;
void main(){
  float r=length(u), t=vk.z, a, kind=floor(vk.x+0.5); vec3 col, amb=vec3(0.20,0.23,0.27)*uAmb*mix(vec3(1.9,1.55,1.3),vec3(1.0),uLit)+lampLight(vW)*0.8;
  if(kind==1.0){ a=(1.0-smoothstep(0.35,1.0,r))*vk.w*(1.0-0.5*t*t); col=sandTint(vs.x,vs.y)*(vk.y<0.45?0.42+0.5*vk.y:0.75+0.85*vk.y)*(sunTone()*uLit*${FOREST ? '0.13' : '0.24'}+amb*SHADE); }
  else if(kind==4.0){ // a sheet: solid at first, then full of holes, then threads
    vec4 n=texture2D(uNoise,u*vec2(0.13,0.075)+vk.y*vec2(7.3,3.1)), f=texture2D(uNoise,u*vec2(0.42,0.20)+vk.y*vec2(2.7,9.1)); float body=n.g*0.55+f.a*0.45;
    a=smoothstep(0.0,0.16,body-0.12-0.40*t-0.42*r*r)*smoothstep(1.0,0.75,r)*(1.0-t*t)*smoothstep(0.0,0.06,t)*0.70; col=sandTint(vs.x,vs.y)*(sunTone()*uLit*(0.05+0.33*smoothstep(0.30,0.72,f.a*0.6+n.g*0.4)+0.06*u.y)+amb*0.8*SHADE);
  }
${FOREST ? `else if(kind==5.0){ // a sheet of water: whole for a moment, then holes open in it, then only threads and beads are left
    vec2 o=vk.y*vec2(7.3,3.1), q=u*vec2(1.0,0.72); q+=(texture2D(uNoise,q*0.10+o).ga-0.5)*0.55; float n=texture2D(uNoise,q*0.070+o).g, f=texture2D(uNoise,q*0.21+o*2.1).g, g=texture2D(uNoise,q*0.46-o).a, lace=1.0-smoothstep(0.03,0.17+0.05*g,min(texture2D(uNoise,q*0.105+o*1.7).b,texture2D(uNoise,q*0.23-o).b+0.05));
    float body=n*0.40+f*0.36+g*0.24, left=body-0.33-0.40*t-0.26*r*r, film=smoothstep(0.0,0.05,left), rim=film*smoothstep(0.11,0.02,left), web=lace*smoothstep(-0.16,0.02,left)*smoothstep(0.30,0.55,g+0.3*(1.0-t));
    a=max(film*(0.34-0.16*t)+rim*0.34,web*(0.72-0.30*t))*smoothstep(1.0,0.75,r)*(1.0-t*t*t)*smoothstep(0.0,0.05,t);
    vec3 base=mix(mix(vec3(0.62,0.70,0.72),vec3(0.215,0.163,0.112),vs.y),mix(vec3(0.95),vec3(0.56,0.51,0.44),vs.y),clamp(max(web,rim)*0.75+0.35*(g-0.4),0.0,1.0)); col=base*(uSunCol*uLit*0.125*(0.45+0.9*g)+amb*1.05)+uSunCol*uLit*0.05*smoothstep(0.66,0.74,g)*film; }
  else if(kind==2.0){ a=(0.35+0.45*vk.y)*vk.w*(1.0-smoothstep(0.45,1.0,r))*(1.0-t*t); col=mix(vec3(0.90,0.94,0.96),vec3(0.36,0.29,0.215),vs.y)*(uSunCol*uLit*0.120*(0.4+0.9*vk.y)+amb)+vec3(0.10)*uSunCol*uLit*smoothstep(0.35,0.0,length(u-vec2(-0.2,0.35))); }
  ` : ''}else { float n=texture2D(uNoise,u*0.085+vk.y*vec2(7.3,3.1)).g, f=(1.0-t)*min(1.0,t*9.0); bool drop=kind==2.0;
    a=drop?0.85*(1.0-t)*(1.0-smoothstep(0.55,1.0,r)):0.20*f*smoothstep(1.0,0.1,r+(n-0.42)*2.6); col=vec3(0.92,0.955,0.975)*(uSunCol*uLit*0.235*(0.55+0.9*n)+amb); }
  if(r>1.0||a<0.004) discard; gl_FragColor=vec4(col*a,a);
}`);

    const GROW = 'float grow(float t){ return pc.x*(0.55+2.6*pow(t,0.55)); }';
    // Dust: every puff is shaded as a lumpy ball, eaten away from the edges as it ages, and softened where it meets the ground or the car.
    add(this.haze.geo, 5.5, /* glsl */ `
varying vec2 u; varying vec3 vk; varying vec3 vW; varying vec2 vs; varying vec3 vL; varying float vG; varying float vN; uniform vec3 uSunDir; ${GROW}
void main(){
  float t=uTime-pa.w, life=pb.w; u=position.xy*2.0; vk=vec3(fract(pc.y),t/life,t); vs=pc.zw; vG=0.0; vN=0.0; vL=vec3(0.0); vW=pa.xyz;
  if(t<0.0||t>=life){ gl_Position=vec4(2.0,2.0,2.0,1.0); return; }
  float s=grow(t/life); vec3 p=flight(0.0,t); vG=groundH(p.xz); p.y=max(p.y,vG+s*0.20);
  vec3 X=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]), Y=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]);
  vW=p+(X*position.x+Y*position.y*0.82)*s; vL=(viewMatrix*vec4(uSunDir,0.0)).xyz; vec4 m=viewMatrix*vec4(vW,1.0); vN=smoothstep(2.5,8.0,-m.z); gl_Position=projectionMatrix*m;
}`, /* glsl */ `
uniform sampler2D uNoise; varying vec2 u; varying vec3 vk; varying vec3 vW; varying vec2 vs; varying vec3 vL; varying float vG; varying float vN;
float lumps(vec2 p){ vec2 o=vk.x*vec2(7.3,3.1), c=vec2(vk.z*0.012,-vk.z*0.017); vec2 w=texture2D(uNoise,p*0.045+o+c).ga-0.5; return texture2D(uNoise,p*0.075+o+w*0.13).g*0.62+texture2D(uNoise,p*0.16-o+w*0.18-c*2.0).a*0.30+0.04; }
void main(){
  float r2=dot(u,u); if(r2>1.0) discard; float t=vk.y, n=lumps(u);
  float d=smoothstep(0.02,0.62,(1.0-r2)*0.95+(n-0.5)*2.1-0.04-0.40*t*t);
  float a=d*vN*smoothstep(0.0,0.07,t)*pow(1.0-t,1.3)*0.36; if(a<0.003) discard;
  a*=smoothstep(-0.05,0.45,vW.y-vG); vec3 q=abs((uCarInv*vec4(vW,1.0)).xyz-vec3(0.0,0.35,0.0))-vec3(0.80,0.55,1.95); a*=0.35+0.65*smoothstep(0.0,0.35,length(max(q,0.0)));
  // Light: which way this lump faces, how much dust the sun crosses to reach it, and the glow when the sun is behind.
  float to=lumps(u+vL.xy*0.32); vec3 N=normalize(vec3(u*0.85+vL.xy*(n-to)*5.0,sqrt(1.0-r2)*0.9+0.15)); float sun=clamp(dot(N,vL)*0.62+0.42,0.0,1.0), glow=pow(max(-vL.z,0.0),3.0)*(1.0-d*0.6);
  vec3 c=sandTint(vs.x,0.0)*1.04+0.02, light=sunTone()*uLit*(0.05+0.285*sun*sun+0.12*glow)+SHADE*vec3(0.19,0.215,0.26)*uAmb*mix(vec3(1.9,1.55,1.3),vec3(1.0),uLit)*(0.75+0.35*u.y)+lampLight(vW)*(0.45+0.8*n);
  gl_FragColor=vec4(c*light*a,a);
}`);

    // The dust's shadow, laid on the ground along the sun's direction.
    const flat = new THREE.InstancedBufferGeometry(), g = new THREE.PlaneGeometry(1, 1, 4, 4); flat.index = g.index; flat.setAttribute('position', g.attributes.position); for (const n of ['pa', 'pb', 'pc']) flat.setAttribute(n, this.haze.geo.getAttribute(n)); this.haze.share(flat);
    this.shadow = add(flat, 4.5, /* glsl */ `
varying vec2 u; varying vec2 vk; uniform vec3 uSunDir; ${GROW}
void main(){
  float t=uTime-pa.w, life=pb.w; u=position.xy*2.0; vk=vec2(fract(pc.y),t/life); if(t<0.0||t>=life){ gl_Position=vec4(2.0,2.0,2.0,1.0); return; }
  float s=grow(t/life); vec3 p=flight(0.0,t); float h=groundH(p.xz), up=max(p.y-h,s*0.20); vec2 q=p.xz-uSunDir.xz/max(uSunDir.y,0.22)*up+position.xy*s*1.15; gl_Position=projectionMatrix*viewMatrix*vec4(q.x,groundH(q)+0.05,q.y,1.0);
}`, /* glsl */ `
uniform sampler2D uNoise; varying vec2 u; varying vec2 vk;
void main(){ float r2=dot(u,u); if(r2>1.0) discard; float n=texture2D(uNoise,u*0.075+vk.x*vec2(7.3,3.1)).g, a=smoothstep(0.0,0.8,(1.0-r2)+(n-0.5))*smoothstep(0.0,0.07,vk.y)*pow(1.0-vk.y,1.6)*0.11*min(1.0,uSunCol.g*0.3); gl_FragColor=vec4(vec3(0.035,0.03,0.04)*uAmb*a,a); }`, { side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 });
  }

  /** Throw one particle. Heavy ones end where they meet the ground, worked out here from their arc. */
  private fly(x: number, y: number, z: number, born: number, vx: number, vy: number, vz: number, life: number, size: number, kind: number, beach: number, wet: number) {
    if (kind === GRAIN || kind === SHEET || (FOREST && (kind === DROP || kind === WATER))) { const k = kind === SHEET ? 1.3 : kind === WATER ? 0.9 : 0.5; let h = groundAt(x, z), t = life; for (let i = 0; i < 2; i++) { t = (vy + Math.sqrt(Math.max(0, vy * vy + 19.6 * (y - h)))) / 9.8; const e = (1 - Math.exp(-k * t)) / k; h = groundAt(x + vx * e, z + vz * e); } life = Math.min(life, Math.max(t, 0.06)); }
    this.solid.add(x, y, z, born, vx, vy, vz, life, size, kind, beach, wet);
  }

  /** Water thrown up where something breaks the surface. */
  splash(x: number, y: number, z: number, vx: number, vz: number, size: number) {
    const now = shared.uTime.value, U = Math.random, few = this.amount;
    for (let k = 0; k < 46 * size * few; k++) { const a = U() * 6.283, v = (0.4 + 1.9 * U()) * (0.5 + 0.5 * size); this.fly(x + Math.cos(a) * 0.25, y, z + Math.sin(a) * 0.25, now, vx * U() + Math.cos(a) * v, (1.0 + 3.0 * U()) * (0.45 + 0.55 * size), vz * U() + Math.sin(a) * v, 0.9, 0.035 + U() * 0.075, DROP, 0, 0); }
    for (let k = 0; k < 10 * size * few; k++) { const a = U() * 6.283, v = 0.9 * U(); this.fly(x, y + 0.1, z, now, vx * 0.6 + Math.cos(a) * v, 0.9 + 1.2 * U() * size, vz * 0.6 + Math.sin(a) * v, 0.8, 0.5 + 0.5 * U(), MIST, 0, 0); }
  }

  /** Water pushed aside by a tyre: sheets thrown out low to the side that tear into threads, beads flying further, and rings left on the puddle. */
  private wade(i: number, w: WheelState, f: THREE.Vector3, sp: number, dt: number, owed: (slot: number, rate: number, most: number) => number) {
    const U = Math.random, R = () => U() - 0.5, now = shared.uTime.value, few = this.amount, murk = clamp(0.25 + w.mud, 0, 1) * (w.mud > 0.1 ? 1 : 0.15), side = i % 2 ? -1 : 1, sx = f.z * side, sz = -f.x * side, go = Math.min(1, sp / 9), y = w.pos.y + w.water * 0.8, much = Math.min(1, 0.45 + w.water * 4), front = i < 2 ? 1 : 0.55;
    const sheet = (b: number, hard: number) => { const out = (1.0 + (0.20 + 0.20 * U()) * sp) * hard, up = (0.55 + (0.10 + 0.17 * U()) * sp) * hard, on = 0.10 + 0.42 * U(); this.fly(w.pos.x - w.vel.x * b + sx * (0.12 + 0.1 * U()), y, w.pos.z - w.vel.z * b + sz * (0.12 + 0.1 * U()), now - b, w.vel.x * on + sx * out + R() * 0.6, up, w.vel.z * on + sz * out + R() * 0.6, 0.85, (0.16 + 0.22 * U()) * (0.6 + 0.6 * go), WATER, 0, murk); };
    const bead = (b: number, hard: number) => { const q = U(), out = (0.5 + (0.08 + 0.42 * q) * sp) * hard, up = (0.5 + (0.06 + 0.30 * U()) * sp) * hard, on = 0.05 + 0.60 * U(); this.fly(w.pos.x - w.vel.x * b + sx * 0.12, y, w.pos.z - w.vel.z * b + sz * 0.12, now - b, w.vel.x * on + sx * out + R() * 1.3, up, w.vel.z * on + sz * out + R() * 1.3, 1.3, 0.007 + 0.036 * U() ** 3, DROP, 0, murk); };
    if (!this.inWater[i] && sp > 1) { const hard = 1.15 * front; for (let k = 0; k < 26 * go * few; k++) sheet(U() * 0.03, hard * (0.7 + 0.5 * U())); for (let k = 0; k < 110 * go * few; k++) bead(U() * 0.03, hard * (0.7 + 0.6 * U())); this.rings[i] = 9; }
    this.inWater[i] = true; this.drip[i] = 0.7;
    for (let k = owed(0, go * 80 * much * front, 8); k > 0; k--) sheet(U() * dt, 1); for (let k = owed(1, go * 340 * much * front, 50); k > 0; k--) bead(U() * dt, 1);
    for (let k = owed(2, go * go * (w.mud > 0.1 ? 1.5 : 9), 4); k > 0; k--) this.fly(w.pos.x + sx * 0.3, y + 0.2, w.pos.z + sz * 0.3, now, w.vel.x * 0.35 + sx * (1 + 0.2 * sp), 0.5 + 0.12 * sp, w.vel.z * 0.35 + sz * (1 + 0.2 * sp), 0.9, 0.5 + U() * 0.5, MIST, 0, 0);
    this.rings[i] += sp * dt; if (this.rings[i] > 0.75 && w.mud > 0.1) { this.rings[i] = 0; shared.uWake.value[this.wake].set(w.pos.x, w.pos.z, now, 0.25 + 0.75 * go); this.wake = (this.wake + 1) % 16; shared.uWakeLast.value = now; }
  }

  /** How much sun reaches the dust: less when a dune stands in the way or the sun is low. */
  private shade(car: THREE.Object3D, dt: number) {
    const d = shared.uSunDir.value, p = car.position; let open = 1;
    for (let i = 1; i <= 14; i++) { const s = i * i * 0.6; open = Math.min(open, THREE.MathUtils.clamp((p.y + 0.6 + d.y * s - groundAt(p.x + d.x * s, p.z + d.z * s)) / (0.3 + s * 0.03) + 0.5, 0, 1)); }
    this.lit.value = THREE.MathUtils.damp(this.lit.value, open * (0.45 + 0.55 * Math.min(1, d.y / 0.4)), 5, dt);
  }
  update(dt: number, wheels: WheelState[], forward: THREE.Vector3, throttle: number, speed: number, camera: THREE.PerspectiveCamera, car: THREE.Object3D, height: number) {
    this.shade(car, dt); this.px.value = (2 * Math.tan((camera.fov * Math.PI) / 360)) / camera.zoom / Math.max(height, 1);
    if (dt <= 0) return;
    const R = () => Math.random() - 0.5, U = Math.random, now = shared.uTime.value, sp = Math.abs(speed), dir = Math.sign(throttle || speed || 1), few = this.amount;
    const rx = -forward.z, rz = forward.x; // the car's right
    wheels.forEach((w, i) => {
      // Particles owed since last frame, kept as fractions so the flow does not depend on the frame rate.
      const owed = (slot: number, rate: number, most: number) => { const c = i * 4 + slot; this.carry[c] += rate * dt * few; const n = Math.floor(this.carry[c]); this.carry[c] -= n; return Math.min(n, most); };
      if (!w.contact) { this.air[i] += dt; return; }
      const beach = ss(w.pos.z - shoreZ(w.pos.x), -75, -18) * 0.85, damp = w.wet, x0 = w.pos.x, y0 = w.pos.y, z0 = w.pos.z;
      /** A point under the tyre at a random moment within this frame. */
      const back = () => U() * dt;

      const fell = this.air[i]; this.air[i] = 0;
      if (fell > 0.22 && w.water < 0.02) { // landing: sand jumps out in a ring
        const hard = clamp(fell / 0.8, 0.3, 1) * few;
        for (let k = 0; k < 260 * hard; k++) { const a = U() * 6.283, v = 0.8 + 3.6 * U(); this.fly(x0 + Math.cos(a) * 0.2, y0 + 0.04, z0 + Math.sin(a) * 0.2, now, Math.cos(a) * v + w.vel.x * 0.35, 0.7 + 3.0 * U() * U(), Math.sin(a) * v + w.vel.z * 0.35, 1.2, 0.016 + 0.028 * U() * U(), GRAIN, beach, damp); }
        for (let k = 0; k < 26 * hard; k++) { const a = U() * 6.283, v = 1.2 + 2.2 * U(); this.fly(x0 + Math.cos(a) * 0.2, y0 + 0.05, z0 + Math.sin(a) * 0.2, now, Math.cos(a) * v + w.vel.x * 0.35, 0.9 + 1.5 * U(), Math.sin(a) * v + w.vel.z * 0.35, 0.9, 0.40 + 0.40 * U(), SHEET, beach, damp); }
        if (damp < 0.5) for (let k = 0; k < 20 * hard; k++) { const a = U() * 6.283, v = 1.5 + 2.4 * U(); this.haze.add(x0, y0 + 0.15, z0, now, Math.cos(a) * v + w.vel.x * 0.45, 0.35 + 0.5 * U(), Math.sin(a) * v + w.vel.z * 0.45, 1.6 + 1.6 * U(), 0.55 + 0.35 * U(), DUST, beach, 0); }
      }
      if (sp < 0.4 && w.spin < 1) return;

      if (FOREST) {
        if (w.water > 0.02) { this.wade(i, w, forward, sp, dt, owed); return; }
        this.inWater[i] = false; if (this.drip[i] > 0 && sp > 1.5) { this.drip[i] -= dt; for (let k = owed(0, 110 * this.drip[i] * Math.min(1, sp / 8), 8); k > 0; k--) this.fly(x0 - forward.x * 0.3 + R() * 0.2, y0 + 0.12 + 0.3 * U(), z0 - forward.z * 0.3 + R() * 0.2, now, w.vel.x * 0.35 * U() + R(), 0.8 + 0.16 * sp * U(), w.vel.z * 0.35 * U() + R(), 1.1, 0.007 + 0.014 * U() * U(), DROP, 0, 0.7); } // wet tyres fling the rest off behind them
      }
      if (w.water > 0.02) {
        const rate = Math.min(1, sp / 9 + w.spin * 0.05) * 190;
        for (let k = 0, n = owed(0, rate, 30); k < n; k++) {
          const x = x0 + R() * 0.3, z = z0 + R() * 0.3, y = y0 + 0.05 + w.water, out = (i % 2 ? -1 : 1) * (0.8 + U() * 0.30 * sp), ox = forward.z * out, oz = -forward.x * out, up = 0.9 + U() * Math.min(5, 0.36 * sp);
          if (k % 4) this.fly(x, y + 0.1, z, now, w.vel.x * 0.45 + ox + R() * 1.5, up, w.vel.z * 0.45 + oz + R() * 1.5, 0.9, 0.05 + U() * 0.11, DROP, 0, 0);
          else this.fly(x, y + 0.15, z, now, w.vel.x * 0.35 + ox * 0.7, up * 0.55, w.vel.z * 0.35 + oz * 0.7, 0.75, 0.5 + U() * 0.5, MIST, 0, 0);
        }
        return;
      }
      const lat = w.vel.x * rx + w.vel.z * rz, slide = ss(Math.abs(lat), 1.0, 6.5), dig = ss(w.spin, 0.8, 6.5), roll = ss(sp, 1.0, 20), dry = 1 - damp;
      const heavy = (n: number, m: number, kind: number, size: () => number, life: number) => { for (let k = 0; k < n + m; k++) {
        const b = back(), x = x0 - w.vel.x * b + R() * 0.24, z = z0 - w.vel.z * b + R() * 0.24, q = U() * (slide * 1.3 + dig + roll * 0.55 + 0.12); let vx: number, vy: number, vz: number;
        if (q < slide * 1.3) { const o = lat * (0.35 + 0.75 * U()); vx = rx * o + w.vel.x * 0.30 + R() * 1.1; vz = rz * o + w.vel.z * 0.30 + R() * 1.1; vy = 0.6 + (0.7 + 2.1 * U()) * slide * (0.5 + 0.8 * U()); } // a curtain pushed out by the side of the tyre
        else if (q < slide * 1.3 + dig) { const f = -dir * (1.6 + 5.2 * U()) * (0.35 + 0.65 * dig), s = R() * 1.3; vx = forward.x * f + rx * s + w.vel.x * 0.35; vz = forward.z * f + rz * s + w.vel.z * 0.35; vy = (0.7 + 2.9 * U()) * (0.4 + 0.6 * dig); } // a jet dug out by the spinning tread
        else { const s = R() * (0.5 + 1.6 * roll); vx = w.vel.x * (0.10 + 0.32 * U()) + rx * s; vz = w.vel.z * (0.10 + 0.32 * U()) + rz * s; vy = 0.25 + U() * (0.5 + 1.7 * roll); } // sand carried up and dropped by a rolling tyre
        this.fly(x, y0 + 0.03 + U() * 0.10, z, now - b, vx, vy, vz, life, size(), kind, beach, damp);
      } };
      const some = SNOW ? (1 - 0.86 * w.ice) * (1 - 0.6 * w.packed) : FOREST ? (w.wood ? 0 : 0.10 + 0.55 * w.mud) : 1, cloud = SNOW ? some * (0.7 + 0.8 * w.soft) : FOREST ? (w.wood ? 0 : 0.17 * (1 - w.mud) * (1 - shared.uRain.value)) : 1; // ice gives up only shavings, the trail a little, deep snow a great deal
      const work = (0.10 * ss(sp, 0.5, 4) + dig + slide * 1.2 + roll * 0.5) * some;
      heavy(owed(1, work * 900 * (1 - 0.45 * damp), 60), 0, GRAIN, () => 0.014 + 0.030 * U() * U() + damp * 0.012 * U(), 1.4);
      heavy(owed(2, (0.05 * ss(sp, 0.5, 4) + dig * 0.8 + slide * 1.2 + roll * 0.30) * 85 * some * (1 - 0.6 * damp), 12), 0, SHEET, () => 0.22 + 0.34 * U() + 0.20 * Math.max(slide, dig), 0.85);
      // Dust: the finest part, dragged along in the car's wake and left hanging.
      for (let k = owed(3, (roll * 24 + dig * 17 + slide * 24) * dry * cloud, 5); k > 0; k--) {
        const b = back(), f = -dir * dig * (0.6 + 2.2 * U()), o = lat * 0.5 * slide * U(), drag = 0.18 + 0.30 * U();
        this.haze.add(x0 - w.vel.x * b + R() * 0.4, y0 + 0.12 + U() * 0.15, z0 - w.vel.z * b + R() * 0.4, now - b, w.vel.x * drag + forward.x * f + rx * o + R() * 0.9, 0.25 + 0.95 * U() * (0.4 + roll + dig), w.vel.z * drag + forward.z * f + rz * o + R() * 0.9, 1.5 + (1.4 + 1.8 * roll) * U(), 0.50 + 0.40 * U() + 0.30 * roll, DUST, beach, 0);
      }
    });
    this.solid.send(); this.haze.send();
  }
}
