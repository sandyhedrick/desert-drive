import * as THREE from 'three';
import { buildCabin } from './cabin';
import { Pines } from './pines';
import { Snowfall } from '../fx/snowfall';
import { Deer, Eagles } from './wild';
import { rockGeometry } from './scatter';
import { shared, WIND_GLSL } from './shared';
import { buildRoad } from './road';
import { snowRocks } from './boulders';
import { BAY, CABIN, fromCabin, HEARTH, ROAD_GLSL } from './snowland';
import { buildGround } from './terrain';
import type { World } from './world';

let cabin: ReturnType<typeof buildCabin>, pines: Pines, fall: Snowfall | null = null;
/** A camera path given from the cabin's door, with heights above the fire. */
const shot = (from: number[], to: number[], look: number[], fov: number) => { const p = ([x, y, z]: number[]) => { const q = fromCabin(x, z); return [q.x, y, q.z]; }; return { from: p(from), to: p(to), look: p(look), fov }; };
/** A quiet valley between high peaks, with a frozen lake. */
export const snow: World = {
  words: ['Raising the mountains', 'Letting the snow fall', 'Freezing the lake'],
  home: { x: -47.5, z: 51.7, yaw: 1.42 }, yaw: 2.62,
  low: { pitch: 0.105, dist: 17.5, aim: 2.35 },
  // Across the lake, to where the peaks catch the light.
  scenic: (hour) => (hour < 12 ? 3.12 : hour < 20 ? 2.98 : 3.05),
  stop: {
    fire: HEARTH, park: BAY, tip: 'Park by the fire at the cabin for the best view.', place: { x: CABIN.x, z: CABIN.z, name: 'cabin' }, face: CABIN.yaw + Math.PI,
    shots: [shot([9.4, 2.0, 24], [3.6, 2.5, 25], [4.9, 1.8, 4], 37), shot([6.6, 8.2, 35], [4.6, 8.8, 36], [5.4, 0.6, 5], 56)],
  },
  async plant(scene, work) {
    const shapes = await work.rocks, stones = shapes.pebbles.map(rockGeometry); cabin = buildCabin(stones); pines = new Pines(); const way = buildRoad(), stony = snowRocks(shapes); scene.add(cabin.group, pines.group, way.group, stony.group);
    return { scatter: { group: pines.group, density: (k, shadows) => { fall?.quality(k); pines.density(k, shadows); stony.density(k); }, rocks: stony.rocks, corners: shapes.rocks.map((r) => r.corners), pebbles: stones, palms: pines.trunks }, solids: [...cabin.solids, ...way.solids] };
  },
  async land(scene, work) { scene.add(buildGround(await work.chunks, snowMaterial(), (c) => Math.hypot(c.pos[0] + 40, c.z + 190) < 190)); },
  live(scene, car) {
    const deer = new Deer(pines.trunks), eagles = new Eagles(car.pos), flakes = new Snowfall(), tint = new THREE.Color(); scene.add(deer.mesh, eagles.mesh, flakes.mesh); fall = flakes;
    return {
    birds: null, parts: { pines, cabin, deer, eagles, flakes },
    before(dt, { car, started, resting }) { cabin.update(dt, started && !resting ? 1 - THREE.MathUtils.smoothstep(Math.hypot(car.pos.x - BAY.x, car.pos.z - BAY.z), 22, 34) : 0); },
    after(dt, { car, wind, day, started }) {
      pines.update(car.pos.x, car.pos.z); deer.update(dt, car.pos, car.speed); eagles.update(dt, car.pos, day.dark, wind.inStorm); flakes.update(dt, wind, scene, started ? 0 : 0.35);
      // The northern lights come and go through the night and colour the snow a little.
      const t = shared.uTime.value, glow = THREE.MathUtils.smoothstep(shared.uNight.value, 0.55, 1) * (0.72 + 0.28 * Math.sin(t * 0.045 + 1)) * (1 - 0.85 * flakes.now) * (1 - wind.inStorm); shared.uAurora.value = glow; shared.uAmb.value.add(tint.setRGB(0.010, 0.075, 0.050).multiplyScalar(glow));
    },
    };
  },
};

function snowMaterial() {
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, metalness: 0 });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, shared);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 d1,d2; attribute vec2 dsb; varying vec3 vW; varying vec2 vEdge,vSb;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=position; vEdge=vec2(d1.x,d2.x); vSb=dsb;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', /* glsl */ `#include <common>
varying vec3 vW; varying vec2 vEdge,vSb; // vEdge: metres to the lake's edge, and to the middle of the side track
uniform sampler2D uNoise,uRipple,uTracks; uniform vec4 uTrackWin; uniform vec3 uSunDir; uniform float uTime;
${WIND_GLSL}
${ROAD_GLSL}
float gIce,gSpark,gTar; vec3 gN;
/** Slope of the finest noise layer, for roughening rock and snow. */
vec2 bumps(vec2 p){ const float e=0.004; vec2 a=texture2D(uNoise,p).ga; return vec2(a.y-texture2D(uNoise,p+vec2(e,0.0)).a,a.y-texture2D(uNoise,p+vec2(0.0,e)).a); }
float trackDepth(vec2 p){ vec4 t=texture2D(uTracks,p/uTrackWin.z); return t.r*(1.0-smoothstep(0.6,1.0,(uTime-t.g)/420.0)); }
vec2 spot(vec2 c){ return fract(sin(vec2(dot(c,vec2(127.1,311.7)),dot(c,vec2(269.5,183.3))))*43758.5453); }
/** Distance to the nearest border between scattered plates. Ice splits along straight lines like these. */
float plates(vec2 p){
  vec2 n=floor(p), f=p-n, best=vec2(0.0), at=vec2(0.0); float d=9.0;
  for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){ vec2 g=vec2(float(i),float(j)), r=g+spot(n+g)-f; float q=dot(r,r); if(q<d){ d=q; best=r; at=g; } }
  d=9.0; for(int j=-2;j<=2;j++) for(int i=-2;i<=2;i++){ vec2 g=at+vec2(float(i),float(j)), r=g+spot(n+g)-f, k=r-best; if(dot(k,k)>1e-5) d=min(d,dot(0.5*(best+r),normalize(k))); }
  return d;
}
/** A crack w metres wide between plates of the given size: never thinner than a pixel, only fainter. */
float crack(vec2 p,float size,float w){ float d=plates(p/size)*size, px=max(fwidth(p.x)+fwidth(p.y),1e-4), a=max(w,px); return (1.0-smoothstep(0.35*a,a,d))*min(1.0,w/px*1.6); }
`)
      .replace('#include <color_fragment>', /* glsl */ `
vec2 P=vW.xz, grad=vSb; float steep=length(grad); vec3 toEye=cameraPosition-vW; float dist=length(toEye), near=1.0-smoothstep(25.0,90.0,dist);
vec4 nA=texture2D(uNoise,P*0.0035), nB=texture2D(uNoise,P*0.037+0.31), nC=texture2D(uNoise,P*0.41), nF=texture2D(uNoise,P*1.7);
float along=dot(P,vec2(0.8,-0.6)), across=dot(P,vec2(0.6,0.8));
vec2 slopeXZ=vec2(0.0);

// Snow: carved by the wind in open places, smooth in sheltered ones.
vec3 c=mix(vec3(0.84,0.88,0.945),vec3(0.915,0.935,0.965),smoothstep(0.30,0.70,nB.g*0.5+nA.g*0.5));
c*=0.975+0.05*nC.a;
vec2 bend=(texture2D(uNoise,P*0.0045+0.6).ra-0.5)*5.0;
vec4 r1=texture2D(uRipple,(vec2(along,across)+bend)/27.0), r2=texture2D(uRipple,(vec2(along,across*0.8)+bend.yx)/8.5+0.3);
float carved=smoothstep(0.40,0.66,nA.a*0.6+nB.r*0.4)*(1.0-smoothstep(0.5,0.9,steep));
slopeXZ+=(vec2(0.8,-0.6)*(r1.x-0.5)+vec2(0.6,0.8)*(r1.y-0.5))*0.115*carved+(vec2(0.8,-0.6)*(r2.x-0.5)+vec2(0.6,0.8)*(r2.y-0.5))*0.055*carved*near;
slopeXZ+=bumps(P*0.021)*0.55*(1.0-carved*0.5)+(nC.ra-0.5)*0.018*near;

// Rock shows where the mountainside is too steep to hold snow; ledges and gullies stay white.
float high=smoothstep(10.0,55.0,vW.y), gully=texture2D(uNoise,P*0.0125+0.17).g*0.6+texture2D(uNoise,P*0.031).a*0.4;
float ledge=texture2D(uNoise,vec2(vW.y*0.021+nA.r*0.5,(P.x+P.y)*0.0021)).a;
float rock=high*smoothstep(0.90,1.08,steep+(gully-0.5)*1.5+(ledge-0.5)*0.9);
float layer=texture2D(uNoise,vec2(vW.y*0.055+nB.r*0.4,(P.x-P.y)*0.004)).g;
vec3 stone=mix(vec3(0.095,0.095,0.105),vec3(0.255,0.235,0.225),smoothstep(0.3,0.7,layer*0.6+nB.a*0.4)); stone=mix(stone,vec3(0.62,0.66,0.72),0.35*smoothstep(0.55,0.75,nB.g));
c=mix(c,stone,rock);
slopeXZ+=(bumps(P*0.009)*2.6+bumps(P*0.031+0.5)*1.5)*(0.22+0.78*rock)*high;

// The side track: snow pressed flat by many wheels.
float tr=vEdge.y, lane=1.0-smoothstep(2.5,3.9,tr+(nB.g-0.5)*1.4), worn=lane*(0.55+0.45*smoothstep(0.9,0.2,abs(tr-1.0)));
c=mix(c,vec3(0.665,0.715,0.785)*(0.94+0.12*nC.a),worn*0.75); slopeXZ*=1.0-0.75*lane; slopeXZ+=(nC.ga-0.5)*0.07*lane*near;

// The road: ploughed snow, worn through to the tar where the wheels run, with rough banks along both sides.
gTar=0.0; vec2 way=roadAt(P); float e=abs(way.x), rag=(nB.g-0.5)*0.9+(nC.g-0.5)*0.35, onRoad=1.0-smoothstep(3.75,4.25,e+rag);
if(e<9.0){
  float bank=smoothstep(4.0,4.9,e)*(1.0-smoothstep(7.2,8.6,e))*smoothstep(2.6,5.0,tr); slopeXZ+=((nC.ra-0.5)*0.42*near+bumps(P*0.030)*1.9)*bank; c*=1.0-0.10*bank*smoothstep(0.45,0.65,nC.g);
  float wob=(texture2D(uNoise,vec2(way.y*0.006,0.37)).g-0.5)*0.55, w1=e-1.05-wob, w2=e-2.62-wob*0.7, rut=max(exp(-w1*w1*(5.0+7.0*nB.r)),exp(-w2*w2*(5.0+7.0*nB.r))), patchy=texture2D(uNoise,vec2(way.y*0.011,way.x*0.045)).g*0.6+nC.a*0.22+nB.a*0.18;
  float bare=onRoad*smoothstep(0.52,0.92,rut*0.62+(patchy-0.5)*1.9+0.13+(nF.a-0.5)*0.22)*(1.0-smoothstep(3.0,3.7,e));
  vec3 pressed=mix(vec3(0.60,0.65,0.72),vec3(0.80,0.84,0.90),smoothstep(0.35,0.65,patchy))*(0.93+0.14*nC.a), slush=vec3(0.36,0.37,0.39)*(0.8+0.4*nF.a);
  vec3 tar=vec3(0.046,0.048,0.054)*(0.75+0.55*nF.a+0.35*nB.g); tar=mix(tar,vec3(0.40,0.44,0.50),0.22*smoothstep(0.52,0.70,nC.g)); // frost in the tar
  float aa=fwidth(way.x)+0.012, dash=(1.0-smoothstep(0.055,0.055+aa,e))*step(fract(way.y/8.0),0.42), side=1.0-smoothstep(0.055,0.055+aa,abs(e-3.38)); tar=mix(tar,vec3(0.62,0.60,0.54),max(dash,side)*0.75*smoothstep(0.30,0.5,nC.a));
  bare=max(bare,onRoad*(max(dash,side))*smoothstep(0.42,0.60,patchy)*0.9);
  c=mix(c,mix(pressed,slush,smoothstep(0.0,0.4,bare)*0.75+0.22*rut),onRoad); c=mix(c,tar,bare*0.93); gTar=bare;
  slopeXZ*=1.0-0.85*onRoad; slopeXZ+=(nC.ga-0.5)*0.10*onRoad*near*(1.0-0.7*bare);
}

// The lake: clear dark ice, cracked, with snow blown across it in streaks.
float edge=vEdge.x+(nB.g-0.5)*3.0+(nC.g-0.5)*0.7, ice=1.0-smoothstep(-1.4,-0.5,edge);
gIce=0.0;
if(ice>0.0){
  vec3 V=toEye/dist; vec2 deep=P-V.xz/max(V.y,0.12)*0.35; // what lies a little under the surface shifts as you move
  float streak=texture2D(uNoise,vec2(along*0.0052,across*0.0125)+bend*0.006).g*0.70+nB.g*0.20+texture2D(uNoise,P*0.12).a*0.10;
  float drift=max(smoothstep(0.545,0.625,streak),smoothstep(-9.0,-1.5,edge+(nB.r-0.5)*8.0)*0.96);
  // Long cracks with a few finer ones between them. Each runs down into the ice as a pale sheet, seen at a slant.
  vec2 J=P+(nB.ra-0.5)*1.6+(nC.ga-0.5)*0.22; float some=smoothstep(0.36,0.52,nB.g), k1=crack(J,17.0,0.055+0.06*nB.r)*(0.35+0.65*some), k2=crack(J+40.0,5.2,0.028)*smoothstep(0.50,0.62,nA.a*0.4+nB.a*0.6), k3=0.0;
  if(near>0.0) k3=(1.0-smoothstep(0.0,0.42,plates((J-V.xz/max(V.y,0.25)*0.16)/17.0)*17.0))*some*near;
  vec3 q=mix(vec3(0.014,0.066,0.092),vec3(0.045,0.165,0.200),smoothstep(0.30,0.72,texture2D(uNoise,deep*0.013).g));
  q=mix(q,vec3(0.20,0.36,0.41),0.42*k3); q=mix(q,vec3(0.50,0.64,0.69),0.60*k2); q=mix(q,vec3(0.76,0.85,0.89),0.85*k1);
  q+=vec3(0.30,0.36,0.38)*smoothstep(0.74,0.84,texture2D(uNoise,deep*0.9).g)*smoothstep(0.5,0.65,nB.r)*near*0.6; // trapped bubbles
  q=mix(q,vec3(0.55,0.65,0.71),0.10+0.16*nC.a*nB.g); // frost
  gIce=ice*(1.0-drift); c=mix(c,q,gIce);
  slopeXZ=mix(slopeXZ*mix(1.0,0.45,ice),(nB.ra-0.5)*0.012,gIce);
}
c*=1.0-0.16*stormBand(P,(nA.r-0.5)*46.0);

// Tyre tracks, pressed deep and blue.
vec2 td=P-uTrackWin.xy; float tin=(1.0-smoothstep(0.46,0.495,max(abs(td.x),abs(td.y))/uTrackWin.z))*(1.0-gIce)*(1.0-0.72*lane)*(1.0-gTar)*(1.0-0.62*onRoad);
if(tin>0.0){
  float e=uTrackWin.w, d0=trackDepth(P), dx=trackDepth(P+vec2(e,0.0))-trackDepth(P-vec2(e,0.0)), dz=trackDepth(P+vec2(0.0,e))-trackDepth(P-vec2(0.0,e));
  vec2 sd=normalize(uSunDir.xz); float up=uSunDir.y/length(uSunDir.xz);
  float sh1=(trackDepth(P+sd*0.09)-d0)*0.16-0.09*up, sh2=(trackDepth(P+sd*0.20)-d0)*0.16-0.20*up;
  c*=mix(vec3(1.0),vec3(0.52,0.62,0.78),tin*smoothstep(0.0,0.05,max(sh1,sh2)));
  c*=mix(vec3(1.0),vec3(0.80,0.87,0.95),tin*smoothstep(0.0,0.9,-d0)); slopeXZ+=vec2(dx,dz)*1.15*tin;
}
diffuseColor.rgb=c;
gN=normalize(vec3(-grad.x-slopeXZ.x,1.0,-grad.y-slopeXZ.y));
// Single crystals that flash as the eye moves past them.
vec2 cell=floor(P*42.0); vec3 h3=fract(vec3(cell.xyx)*vec3(0.1031,0.1030,0.0973)); h3+=dot(h3,h3.yzx+33.33); float h=fract((h3.x+h3.y)*h3.z), turn=fract(h*57.0+dot(toEye/dist,vec3(9.0,13.0,11.0)));
gSpark=step(0.955,h)*smoothstep(0.90,1.0,turn)*(1.0-smoothstep(6.0,34.0,dist))*(1.0-gIce)*(1.0-rock)*(1.0-0.6*lane)*(1.0-onRoad);
`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(mix(0.88,0.13,gIce),0.46,gTar);')
      .replace('#include <normal_fragment_maps>', 'normal=normalize((viewMatrix*vec4(gN,0.0)).xyz);')
      .replace('#include <opaque_fragment>', 'outgoingLight+=reflectedLight.directDiffuse*gSpark*5.0;\n#include <opaque_fragment>');
  };
  return mat;
}
