import * as THREE from 'three';
import { fbm, noise2 } from './noise';
import { shared } from './shared';
import { SURF_GLSL, shoreZ } from './surf';
import { WIND_GLSL } from './shared';

/** The detailed play area: SIZE x SIZE metres, one height sample per metre. */
export const SIZE = 640, X0 = -320, Z0 = -470;
export const WIND = new THREE.Vector2(0.8, -0.6);

const ss = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Where the crest sits in one dune wavelength, and how each side curves. The shader uses the same numbers. */
const CREST = 0.78, STOSS = 1.5, LEE1 = 1.32, LEE2 = 2.1;
/** Ground split into parts: [everything but dunes, dune 1 phase, dune 1 height, dune 2 phase, dune 2 height]. */
const PARTS = 5, part = new Float32Array(PARTS);
export function heightParts(x: number, z: number, out: Float32Array, o = 0) {
  const s = z - shoreZ(x), p = -s; let h: number;
  if (s >= 0) h = s < 110 ? -0.05 * s - 0.0002 * s * s : Math.max(-22, -7.92 - (s - 110) * 0.09);
  else {
    h = 1.55 * (1 - Math.exp(-p * 0.05 / 1.55)) + 0.10 * noise2(x * 0.05, z * 0.05) * ss(12, 26, p);
    // Hummocks of blown sand behind the beach, where the grass grows.
    if (p < 110) h += Math.exp(-(((p - 50) / 15) ** 2)) * Math.max(0, 0.35 + 1.5 * noise2(x * 0.055 + 9, z * 0.075)) * 1.7;
  }
  const dune = ss(44, 135, p);
  if (dune > 0) h += dune * (2.2 + 2.8 * noise2(x * 0.007 + 3, z * 0.007) + 0.05 * fbm(x * 0.35, z * 0.35, 2));
  out[o] = h;
  duneTrain(x, z, 104, 12, 0, dune, out, o + 1); duneTrain(x + 40, z, 38, 1.15, 5, dune, out, o + 3);
}
/** Wind-driven dunes: long gentle windward side, knife-edge crest, slip face near sand's 32 degree limit. */
function duneTrain(x: number, z: number, L: number, H: number, seed: number, mask: number, out: Float32Array, o: number) {
  const u = x * WIND.x + z * WIND.y, v = -x * WIND.y + z * WIND.x;
  // Beaches and sea carry no dunes; the margin keeps the phase smooth where they begin.
  if (mask === 0 && z - shoreZ(x) > -34) { out[o] = out[o + 1] = 0; return; }
  out[o] = u / L + 0.62 * noise2(u * 0.36 / L + seed, v * 0.60 / L + 1.7) + 0.10 * noise2(u * 0.9 / L, v * 1.5 / L + seed);
  out[o + 1] = mask > 0 ? mask * H * Math.min(1, Math.max(0.04, 0.52 + 0.8 * noise2(u * 0.33 / L + 11, v * 0.45 / L + seed))) : 0;
}
const profile = (c: number, lee: number) => { const f = c - Math.floor(c); return f < CREST ? Math.pow(f / CREST, STOSS) : Math.pow(1 - (f - CREST) / (1 - CREST), lee); };
const total = (p: Float32Array, o: number) => p[o] + p[o + 2] * profile(p[o + 1], LEE1) + p[o + 4] * profile(p[o + 3], LEE2);
export function heightFn(x: number, z: number): number { heightParts(x, z, part); return total(part, 0); }

const W1 = SIZE + 1, parts = new Float32Array(W1 * W1 * PARTS);
export const field = new Float32Array(W1 * W1);
export function buildField() {
  for (let j = 0, k = 0; j < W1; j++) for (let i = 0; i < W1; i++, k++) { heightParts(X0 + i, Z0 + j, parts, k * PARTS); field[k] = total(parts, k * PARTS); }
  const tex = new THREE.DataTexture(field, W1, W1, THREE.RedFormat, THREE.FloatType);
  tex.magFilter = tex.minFilter = THREE.LinearFilter; tex.needsUpdate = true;
  shared.uHeight.value = tex;
}
export function groundAt(x: number, z: number): number {
  const u = x - X0, v = z - Z0;
  if (u < 0 || v < 0 || u >= SIZE || v >= SIZE) return heightFn(x, z);
  const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, W = SIZE + 1, k = j * W + i;
  return (field[k] * (1 - a) + field[k + 1] * a) * (1 - b) + (field[k + W] * (1 - a) + field[k + W + 1] * a) * b;
}
export function groundNormal(x: number, z: number, out = new THREE.Vector3(), e = 0.8) {
  return out.set(groundAt(x - e, z) - groundAt(x + e, z), 2 * e, groundAt(x, z - e) - groundAt(x, z + e)).normalize();
}

function chunk(x0: number, z0: number, size: number, step: number): THREE.BufferGeometry {
  const n = size / step, W = n + 1, E = W + 2, near = step === 1, v = new THREE.Vector3();
  const pos = new Float32Array(W * W * 3), nor = new Float32Array(W * W * 3), d1 = new Float32Array(W * W * 4), d2 = new Float32Array(W * W * 4), sl = new Float32Array(W * W * 4), sb = new Float32Array(W * W * 2);
  // One extra ring of samples so slopes match across chunk borders.
  const P = new Float32Array(E * E * PARTS), H = new Float32Array(E * E);
  for (let j = 0, k = 0; j < E; j++) for (let i = 0; i < E; i++, k++) {
    const x = x0 + (i - 1) * step, z = z0 + (j - 1) * step, a = x - X0, b = z - Z0;
    if (near && a >= 0 && b >= 0 && a <= SIZE && b <= SIZE) { const q = (b * W1 + a) * PARTS; for (let m = 0; m < PARTS; m++) P[k * PARTS + m] = parts[q + m]; }
    else heightParts(x, z, P, k * PARTS);
    H[k] = total(P, k * PARTS);
  }
  const i2 = 1 / (2 * step), dx = (e: number, m: number) => (P[(e + 1) * PARTS + m] - P[(e - 1) * PARTS + m]) * i2, dz = (e: number, m: number) => (P[(e + E) * PARTS + m] - P[(e - E) * PARTS + m]) * i2;
  for (let j = 0, k = 0; j <= n; j++) for (let i = 0; i <= n; i++, k++) {
    const e = (j + 1) * E + i + 1, q = e * PARTS;
    pos[k * 3] = x0 + i * step; pos[k * 3 + 1] = near ? H[e] : H[e] - 0.25; pos[k * 3 + 2] = z0 + j * step;
    v.set(H[e - 1] - H[e + 1], 2 * step, H[e - E] - H[e + E]).normalize().toArray(nor, k * 3);
    // Phase, height and phase gradient of each dune train; slopes of the heights and of the smooth base.
    const f = k * 4;
    d1[f] = P[q + 1]; d1[f + 1] = P[q + 2]; d1[f + 2] = dx(e, 1); d1[f + 3] = dz(e, 1);
    d2[f] = P[q + 3]; d2[f + 1] = P[q + 4]; d2[f + 2] = dx(e, 3); d2[f + 3] = dz(e, 3);
    sl[f] = dx(e, 2); sl[f + 1] = dz(e, 2); sl[f + 2] = dx(e, 4); sl[f + 3] = dz(e, 4); sb[k * 2] = dx(e, 0); sb[k * 2 + 1] = dz(e, 0);
  }
  const idx = new Uint32Array(n * n * 6);
  let q = 0;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const a = j * W + i, b = a + 1, c = a + W, d = c + 1;
    // Split each square along its flatter diagonal so crests do not turn into saw teeth.
    if (Math.abs(pos[a * 3 + 1] - pos[d * 3 + 1]) < Math.abs(pos[b * 3 + 1] - pos[c * 3 + 1])) { idx[q++] = a; idx[q++] = c; idx[q++] = d; idx[q++] = a; idx[q++] = d; idx[q++] = b; }
    else { idx[q++] = a; idx[q++] = c; idx[q++] = b; idx[q++] = b; idx[q++] = c; idx[q++] = d; }
  }
  const g = new THREE.BufferGeometry(), at = (name: string, a: Float32Array, k: number) => g.setAttribute(name, new THREE.BufferAttribute(a, k));
  at('position', pos, 3); at('normal', nor, 3); at('d1', d1, 4); at('d2', d2, 4); at('dsl', sl, 4); at('dsb', sb, 2);
  g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeBoundingSphere(); g.computeBoundingBox();
  return g;
}

const nrm = new THREE.Vector3();
/** How soft the sand is under a wheel, 0 firm to 1 deep. Damp sand is firm; slip faces, crests and wind-blown patches are loose. */
export function softness(x: number, z: number) {
  const s = z - shoreZ(x), damp = THREE.MathUtils.smoothstep(s, -15, -8); if (damp === 1) return 0; groundNormal(x, z, nrm); const steep = Math.hypot(nrm.x, nrm.z) / Math.max(nrm.y, 0.2);
  return Math.min(1, 0.28 + 0.42 * THREE.MathUtils.smoothstep(steep, 0.16, 0.42) + 0.38 * THREE.MathUtils.smoothstep(noise2(x * 0.045 + 31, z * 0.045), 0, 0.45)) * (1 - damp);
}

export function buildTerrain(): THREE.Group {
  const group = new THREE.Group(), mat = sandMaterial(), C = 80;
  for (let z = 0; z < SIZE; z += C) for (let x = 0; x < SIZE; x += C) {
    const m = new THREE.Mesh(chunk(X0 + x, Z0 + z, C, 1), mat);
    m.receiveShadow = true; m.castShadow = Z0 + z < 50; group.add(m);
  }
  // Coarser surroundings so the desert never visibly ends.
  const B = 320;
  for (let z = -3; z < 3; z++) for (let x = -3; x < 3; x++) {
    const bx = X0 + (x + 1) * B, bz = Z0 + z * B + B;
    if (bx >= X0 && bx < X0 + SIZE && bz >= Z0 && bz < Z0 + SIZE) continue;
    const m = new THREE.Mesh(chunk(bx, bz, B, 5), mat); m.receiveShadow = true; group.add(m);
  }
  return group;
}

function sandMaterial() {
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, metalness: 0 });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, shared);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 d1,d2,dsl; attribute vec2 dsb; varying vec3 vW; varying vec4 v1,v2,vSl; varying vec2 vSb;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=position; v1=d1; v2=d2; vSl=dsl; vSb=dsb;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', /* glsl */ `#include <common>
varying vec3 vW; varying vec4 v1,v2,vSl; varying vec2 vSb;
uniform sampler2D uRipple, uTracks; uniform vec4 uTrackWin; uniform vec3 uSunDir;
${SURF_GLSL}
${WIND_GLSL}
float gWet, gDepth; vec3 gN;
/** How far wave m wets the sand, y: the same edge once the water has soaked in and spread, without the small wiggles. */
vec2 soak(float m,float x){ float a=waveAmp(m,x), n=n1(vec2(x*0.21,m*1.93)), b=8.0*a*a; return vec2(1.5+b*(0.8+0.4*n)+1.1*(n1(vec2(x*0.75,m*2.3))-0.5),1.5+b*(0.94+0.12*n)); }
vec4 trackAt(vec2 p){ return texture2D(uTracks,p/uTrackWin.z); }
/** Tracks fade with age: about two minutes when dry, seconds where the waves reach. */
/** The dune profile and its slope, worked out per pixel so the crest is a true edge. Returns height 0-1, d/dphase, lee side 0-1. */
vec3 dune(float c,float le,float round_){
  float f=fract(c), w=max(clamp(fwidth(c)*1.2,0.004,0.08),round_), a=f/${CREST}, b=max(1.0-(f-${CREST})/${(1 - CREST).toFixed(2)},0.0001);
  float lee=smoothstep(${CREST}-w,${CREST}+w,f), foot=1.0-smoothstep(1.0-max(w,0.06),1.0,f);
  float t=f<${CREST}?pow(a,${STOSS.toFixed(2)}):pow(b,le);
  return vec3(t,mix(${(STOSS / CREST).toFixed(4)}*pow(min(a,1.0),${(STOSS - 1).toFixed(2)}),-le*${(1 / (1 - CREST)).toFixed(4)}*pow(b,le-1.0),lee)*foot,lee*foot);
}
float trackDepth(vec2 p,float life){ vec4 t=trackAt(p); return t.r*(1.0-smoothstep(0.55,1.0,(uTime-t.g)/life)); }
`)
      .replace('#include <color_fragment>', /* glsl */ `
vec2 P=vW.xz; float s=P.y-shoreZ(P.x);
vec3 da=dune(v1.x,${LEE1.toFixed(2)},0.007+0.016*n1(P*0.03)), db=dune(v2.x,${LEE2.toFixed(2)},0.10);
vec2 grad=vSb+v1.y*da.y*v1.zw+da.x*vSl.xy+v2.y*db.y*v2.zw+db.x*vSl.zw; // real slope of the ground, dh/dx and dh/dz
float steep=length(grad), big=smoothstep(1.0,5.0,v1.y);
float lee=da.z*big, crest=big*da.x*da.x, flat_=1.0-smoothstep(0.05,0.35,da.x*big+0.25*db.x*smoothstep(0.3,1.2,v2.y));
vec4 nA=texture2D(uNoise,P*0.0035), nB=texture2D(uNoise,P*0.037+0.31), nC=texture2D(uNoise,P*0.41);
gWet=0.0; gDepth=0.0; float foamLine=0.0;
if(s>-24.0){
  float ph=(uTime+arrival(P.x))/PERIOD, mm=floor(ph), aa=(ph-mm)*PERIOD, up=-s;
  gWet=0.75*smoothstep(8.0,-1.0,up+3.0*(nB.g-0.5));
  for(int i=0;i<5;i++){
    vec2 rr=soak(mm-float(i),P.x); float a=aa+float(i)*PERIOD, R=mix(rr.x,rr.y,smoothstep(2.0,9.0,a));
    if(up<R){
      float q=0.5+0.5*sqrt(max(0.0,1.0-max(up,0.0)/R)), leave=SWASH*pow(q,1.389), enter=SWASH*pow(1.0-q,1.389);
      if(a>enter){ float age=max(0.0,a-leave); float wet=exp(-age/14.0)*(1.0-smoothstep(12.0,27.5,age))*smoothstep(0.0,0.35+0.16*age,R-up+0.45*(nC.g-0.5));
        gWet=1.0-(1.0-gWet)*(1.0-wet); // add up rather than take the largest, so crossing edges melt together
        foamLine=max(foamLine,exp(-age/4.5)*smoothstep(1.5,0.1,R-up)*step(0.01,age)); }
    }
  }
  float w=waterEdge(P.x);
  if(s>-w){ gDepth=max(surfAt(s,P.x).x-vW.y,0.015+0.10*smoothstep(0.0,5.0,s+w)); gWet=1.0; }
}
// Wind sorts sand: pale fine grains collect on the crests, darker coarse ones are left behind in the hollows.
float open=smoothstep(-20.0,-46.0,s), desert=smoothstep(-40.0,-95.0,s);
float along=dot(P,vec2(0.8,-0.6)), across=dot(P,vec2(0.6,0.8));
float streak=texture2D(uNoise,vec2(along*0.0045,across*0.021)).g;
vec3 sand=mix(vec3(0.700,0.465,0.262),vec3(0.745,0.510,0.298),smoothstep(0.25,0.75,streak));
sand=mix(sand,vec3(0.800,0.570,0.348),0.55*crest);
sand=mix(sand,vec3(0.610,0.395,0.225),0.30*flat_*desert*smoothstep(0.35,0.65,nB.a*0.5+streak*0.5));
sand=mix(sand,vec3(0.80,0.63,0.42),smoothstep(-75.0,-18.0,s)*0.85);
vec4 nF=texture2D(uNoise,P*1.7);
sand*=0.95+0.10*nB.g; sand*=0.93+0.14*nC.a; sand*=0.90+0.20*nF.a;
// Ripples: two layers, turned slightly, so the tiling does not show. Slip faces are avalanched smooth.
float smoothFace=1.0-smoothstep(0.30,0.46,steep);
float rs=open*smoothFace*mix(1.0,0.45,crest)*smoothstep(0.30,0.72,nA.a*0.75+nB.r*0.25);
// The wind bends around the dunes, and the ripples turn with it.
vec2 bend=(texture2D(uNoise,P*0.0045+0.6).ra-0.5)*3.0;
vec2 ru=vec2(along,across)+bend, rv=vec2(dot(P,vec2(0.70,-0.714)),dot(P,vec2(0.714,0.70)))+bend;
vec4 r1=texture2D(uRipple,ru/3.3), r2=texture2D(uRipple,rv/4.2+0.37), r3=texture2D(uRipple,ru/39.0+0.2);
float rm=smoothstep(0.42,0.58,nB.r); vec4 rp=mix(r1,r2,rm);
vec2 g1=mix(vec2(0.8,-0.6),vec2(0.70,-0.714),rm), g2=mix(vec2(0.6,0.8),vec2(0.714,0.70),rm);
float mega=open*smoothFace*(0.35+0.65*flat_)*(1.0-0.7*crest);
vec2 slopeXZ=(g1*(rp.x-0.5)+g2*(rp.y-0.5))*0.30*rs+(vec2(0.8,-0.6)*(r3.x-0.5)+vec2(0.6,0.8)*(r3.y-0.5))*0.06*mega;
sand*=mix(1.0,0.94+0.11*rp.z,rs)*mix(1.0,0.98+0.04*r3.z,mega);
// Slip faces: tongues of sand that slid from the crest and fanned out towards the foot.
float slide=lee*smoothstep(0.34,0.55,steep);
// Trace each point back up the slope to the crest it slid from, so a tongue runs the whole way down.
vec2 hill=grad/max(steep,0.02), side=vec2(-hill.y,hill.x), from=P+hill*min(v1.y*(1.0-da.x)/max(steep,0.15),24.0)+side*(nB.g-0.5)*0.8;
float t1=texture2D(uNoise,from*0.040).a, t2=texture2D(uNoise,(from+side*0.25)*0.040).a;
slopeXZ+=slide*side*(t2-t1)*0.22*(0.3+0.7*da.x); sand*=1.0+slide*(t1-0.5)*0.10;
sand*=1.0+0.10*lee*smoothstep(0.16,0.0,da.x);
// Loose sand streaming low over the ground in gusts, spilling over the crests.
float gust=(0.35+0.9*uWind.x)*smoothstep(0.62-0.24*uWind.x,0.80-0.14*uWind.x,texture2D(uNoise,vec2(along*0.0022-uTime*0.011,across*0.0035)).g);
float s1=texture2D(uNoise,vec2(along*0.0075-uTime*0.060,(across+bend.x)*0.058)).a, s2=texture2D(uNoise,vec2(along*0.016-uTime*0.105,(across+bend.y)*0.105+0.4)).g;
float blow=desert*gust*smoothstep(0.50,0.80,s1*0.6+s2*0.4+0.10*crest)*(0.55+0.9*crest+0.5*lee*smoothstep(0.55,1.0,da.x));
sand=mix(sand,vec3(0.90,0.70,0.46),min(blow*0.30,0.4)); slopeXZ*=1.0-0.45*min(blow,1.0);
sand*=1.0-0.30*stormBand(P,(nA.r-0.5)*46.0); // the cloud's own shadow
// Small stones left lying in the hollows.
float stones=desert*flat_*smoothstep(0.70,0.80,nF.g)*smoothstep(0.50,0.66,nB.a); sand=mix(sand,vec3(0.27,0.18,0.12),stones*0.6);
// Beach: fine pebbles and shell grit in bands left by earlier tides.
float grit=smoothstep(0.62,0.80,nC.g)*smoothstep(0.45,0.7,nB.a)*smoothstep(-34.0,-20.0,s)*(1.0-smoothstep(-12.0,-5.0,s));
sand=mix(sand,vec3(0.36,0.28,0.20),grit*0.55);
slopeXZ+=(nC.ra-0.5)*0.10*(1.0-gWet);
// Tyre tracks.
vec2 td=P-uTrackWin.xy; float tin=1.0-smoothstep(0.46,0.495,max(abs(td.x),abs(td.y))/uTrackWin.z);
if(tin>0.0){
  float life=mix(120.0,9.0,smoothstep(-13.0,-7.0,s)), e=uTrackWin.w;
  float d0=trackDepth(P,life);
  float dx=trackDepth(P+vec2(e,0.0),life)-trackDepth(P-vec2(e,0.0),life), dz=trackDepth(P+vec2(0.0,e),life)-trackDepth(P-vec2(0.0,e),life);
  float press=tin*(1.0-smoothstep(0.02,0.12,gDepth));
  // The groove walls throw their own small shadow, which is what makes the track read as pressed in.
  vec2 sd=normalize(uSunDir.xz); float up=uSunDir.y/length(uSunDir.xz);
  float sh1=(trackDepth(P+sd*0.07,life)-d0)*0.11-0.07*up, sh2=(trackDepth(P+sd*0.15,life)-d0)*0.11-0.15*up;
  sand*=1.0-press*0.50*smoothstep(0.0,0.045,max(sh1,sh2));
  slopeXZ*=1.0-0.85*press*smoothstep(0.0,0.5,-d0);
  slopeXZ+=vec2(dx,dz)*0.95*press;
  sand*=1.0+press*(d0<0.0?0.36*d0:0.12*d0);
}
sand=mix(sand,vec3(0.86,0.84,0.78),foamLine*0.55*smoothstep(0.40,0.12,texture2D(uNoise,P*0.16).b)*(1.0-step(0.02,gDepth)));
// Water fills the gaps between grains, so wet sand is darker and more saturated.
sand=mix(sand,pow(sand,vec3(1.28))*0.50,gWet);
diffuseColor.rgb=sand;
gN=normalize(vec3(-grad.x-slopeXZ.x,1.0,-grad.y-slopeXZ.y));
`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(0.96,0.24,smoothstep(0.55,1.0,gWet)); roughnessFactor=mix(roughnessFactor,0.9,step(0.02,gDepth));')
      .replace('#include <normal_fragment_maps>', 'normal=normalize((viewMatrix*vec4(gN,0.0)).xyz);')
      .replace('#include <opaque_fragment>', /* glsl */ `
if(gDepth>0.0){
  // Light is absorbed on the way down and back up: red goes first. Caustics shimmer on the bottom.
  float c1=texture2D(uNoise,P*0.11+vec2(uTime*0.021,uTime*0.013)).b, c2=texture2D(uNoise,P*0.13-vec2(uTime*0.017,-uTime*0.019)).b;
  float ca=pow(1.0-min(1.0,min(c1,c2)*1.7),4.0)*smoothstep(0.05,0.5,gDepth)*exp(-gDepth*0.5);
  outgoingLight*=(1.0+1.1*ca)*exp(-gDepth*vec3(1.25,0.24,0.20)*1.5);
}
#include <opaque_fragment>`);
  };
  return mat;
}
