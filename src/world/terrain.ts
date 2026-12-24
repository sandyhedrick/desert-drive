import * as THREE from 'three';
import { type Chunk, CREST, heightFn, LEE1, LEE2, SIZE, STOSS, WIND, X0, Z0 } from './land';
import { noise2 } from './noise';
import { FOREST, SNOW } from './place';
import { footing } from './forestland';
import { shared } from './shared';
import { surface } from './snowland';
import { SURF_GLSL, shoreZ } from './surf';
import { WIND_GLSL } from './shared';

export { SIZE, WIND, X0, Z0 };
export let field = new Float32Array(0);
export function setField(f: Float32Array<ArrayBuffer>) {
  const W1 = SIZE + 1, tex = new THREE.DataTexture(field = f, W1, W1, THREE.RedFormat, THREE.FloatType);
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

const nrm = new THREE.Vector3();
/** How soft the ground is under a wheel, 0 firm to 1 deep. Damp sand is firm; slip faces, crests and wind-blown patches are loose. */
export function softness(x: number, z: number) {
  if (SNOW) { const g = surface(x, z); return (1 - g.ice) * (1 - 0.92 * g.packed) * Math.min(1, 0.72 + 0.5 * noise2(x * 0.03 + 31, z * 0.03)); } // deeper where the wind has left it
  if (FOREST) return footing(x, z, groundAt(x, z)).soft;
  const s = z - shoreZ(x), damp = THREE.MathUtils.smoothstep(s, -15, -8); if (damp === 1) return 0; groundNormal(x, z, nrm); const steep = Math.hypot(nrm.x, nrm.z) / Math.max(nrm.y, 0.2);
  return Math.min(1, 0.28 + 0.42 * THREE.MathUtils.smoothstep(steep, 0.16, 0.42) + 0.38 * THREE.MathUtils.smoothstep(noise2(x * 0.045 + 31, z * 0.045), 0, 0.45)) * (1 - damp);
}

export const buildTerrain = (chunks: Chunk[]) => buildGround(chunks, sandMaterial(), (c) => c.z < 50);
/** Turn the worker's numbers into meshes. `shades`: which of the fine squares can throw shadows. */
export function buildGround(chunks: Chunk[], mat: THREE.Material, shades: (c: Chunk) => boolean): THREE.Group {
  const group = new THREE.Group();
  for (const c of chunks) {
    const g = new THREE.BufferGeometry(), at = (name: string, a: Float32Array, k: number) => g.setAttribute(name, new THREE.BufferAttribute(a, k));
    at('position', c.pos, 3); at('normal', c.nor, 3); at('d1', c.d1, 4); at('d2', c.d2, 4); at('dsl', c.sl, 4); at('dsb', c.sb, 2);
    g.setIndex(new THREE.BufferAttribute(c.idx, 1)); g.computeBoundingSphere(); g.computeBoundingBox();
    const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.castShadow = c.near && shades(c); group.add(m);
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
