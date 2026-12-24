import * as THREE from 'three';
import { LAND_GLSL } from './forestland';
import { shared } from './shared';

/** Leaf litter, moss and grass, a rutted track with mud and puddles, and the gravel under the river. */
export function floorMaterial() {
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, metalness: 0 });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, shared);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 d1,d2; attribute vec2 dsb; varying vec3 vW; varying vec4 vE; varying vec2 vSb;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=position; vE=vec4(d1.xy,d2.xy); vSb=dsb;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', /* glsl */ `#include <common>
varying vec3 vW; varying vec4 vE; varying vec2 vSb; // vE: metres to the water's edge, puddle, metres to the side track, how thick the forest is
uniform sampler2D uNoise,uTracks; uniform vec4 uTrackWin; uniform vec3 uSunDir; uniform float uTime,uRain;
${LAND_GLSL}
float gRough,gDeep,gPool; vec3 gN;
vec2 bumps(vec2 p){ const float e=0.004; vec2 a=texture2D(uNoise,p).ga; return vec2(a.y-texture2D(uNoise,p+vec2(e,0.0)).a,a.y-texture2D(uNoise,p+vec2(0.0,e)).a); }
float trackDepth(vec2 p){ vec4 t=texture2D(uTracks,p/uTrackWin.z); return t.r*(1.0-smoothstep(0.6,1.0,(uTime-t.g)/300.0)); }
vec2 spot(vec2 c){ return fract(sin(vec2(dot(c,vec2(127.1,311.7)),dot(c,vec2(269.5,183.3))))*43758.5453); }
/** Rounded stones lying side by side: x how high the stone stands here, y a number for each stone, zw which way it slopes. */
vec4 cobbles(vec2 p){ vec2 n=floor(p), f=p-n, best=vec2(0.0), id=vec2(0.0); float d=9.0, e=9.0; for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){ vec2 g=vec2(float(i),float(j)), h=spot(n+g), r=g+0.15+0.7*h-f; float q=dot(r,r)*(0.75+0.6*h.x); if(q<d){ e=d; d=q; best=r; id=n+g; } else e=min(e,q); } return vec4(smoothstep(0.0,0.22,sqrt(e)-sqrt(d))*(1.0-0.6*d),spot(id).y,best); }
/** Rings spreading where drops fall. */
vec2 rings(vec2 p,float k){ vec2 s=vec2(0.0); for(int i=0;i<2;i++){ vec2 q=p*(i==0?2.3:3.1)+float(i)*7.7, n=floor(q), h=spot(n+floor(uTime*1.4+spot(n).x)); float t=fract(uTime*1.4+spot(n).x); vec2 r=fract(q)-0.25-0.5*h; float l=length(r), w=(l-t*0.42)*26.0; s+=r/max(l,0.01)*cos(w)*exp(-w*w*0.35)*(1.0-t); } return s*k; }
`)
      .replace('#include <color_fragment>', /* glsl */ `
vec2 P=vW.xz, grad=vSb; float steep=length(grad); vec3 toEye=cameraPosition-vW; float dist=length(toEye), near=1.0-smoothstep(22.0,80.0,dist);
vec4 nA=texture2D(uNoise,P*0.0045), nB=texture2D(uNoise,P*0.037+0.31), nC=texture2D(uNoise,P*0.29), nF=texture2D(uNoise,P*1.55), nD=texture2D(uNoise,P*0.105+0.7);
float wood=vE.w, sh=vE.x, tr=vE.z; vec2 slopeXZ=vec2(0.0), way=roadAt(P); float e=abs(way.x), muddy=mudAt(way.y);
// Under the trees: brown needles and old leaves, with moss creeping over them.
vec2 T=P*mat2(0.8,-0.6,0.6,0.8); vec4 ndl=texture2D(uNoise,T*vec2(0.55,2.9)), ndm=texture2D(uNoise,P*vec2(2.7,0.6)+0.4);
float strew=ndl.a*0.5+ndm.a*0.5; vec3 c=mix(vec3(0.060,0.038,0.022),vec3(0.185,0.112,0.056),smoothstep(0.32,0.70,strew*0.75+nC.a*0.25)); c=mix(c,vec3(0.235,0.130,0.050),0.55*smoothstep(0.62,0.74,nF.g)*near);
float moss=smoothstep(0.46,0.60,nB.g*0.55+nC.g*0.30+nD.a*0.15); vec3 mossy=mix(vec3(0.040,0.066,0.014),vec3(0.118,0.165,0.034),smoothstep(0.25,0.75,nF.a*0.6+nC.a*0.4)); c=mix(c,mossy,moss*0.88); slopeXZ+=(nF.ra-0.5)*0.30*near*(1.0-0.5*moss)+(nC.ga-0.5)*0.16*moss;
// In the open: grass, taller and yellower where it is dry.
float open=1.0-smoothstep(0.10,0.62,wood+(nB.g-0.5)*0.5), blades=ndl.g*0.5+ndm.g*0.5; vec3 grass=mix(vec3(0.050,0.082,0.016),vec3(0.165,0.210,0.050),smoothstep(0.30,0.72,blades*0.6+nC.a*0.4)); grass=mix(grass,vec3(0.225,0.215,0.075),0.40*smoothstep(0.48,0.70,nA.g*0.4+nD.g*0.6)); c=mix(c,grass,open*smoothstep(0.16,0.36,nD.g+0.10));
c*=0.86+0.28*nA.g;
// Bare rock where the ground is too steep to hold soil.
float rock=smoothstep(0.95,1.35,steep+(nD.g-0.5)*0.7); if(rock>0.0){ float lay=texture2D(uNoise,vec2(vW.y*0.09+nB.r*0.3,(P.x-P.y)*0.012)).g; vec3 st=mix(vec3(0.050,0.050,0.046),vec3(0.180,0.172,0.152),lay*0.6+nC.a*0.4); st=mix(st,mossy*0.8,0.75*smoothstep(0.45,0.62,nB.g*0.5+nD.a*0.5)); c=mix(c,st,rock); slopeXZ+=(bumps(P*0.05)*1.6+(nC.ra-0.5)*0.5)*rock; }
gRough=0.93;

// The track: earth packed by wheels, two ruts with a grassy back between them, and dark wet stretches.
float rag=(nD.g-0.5)*1.5+(nC.g-0.5)*0.9, bed=1.0-smoothstep(2.0,2.9,e+rag), side=1.0-smoothstep(1.6,2.7,tr+rag*0.8), earth=max(bed,side), sink=0.0;
if(earth>0.0){
  float wob=(texture2D(uNoise,vec2(way.y*2.1,0.37)).g-0.5)*0.7, off=bed>side?e-1.02-wob*0.4:tr-0.9, rut=exp(-off*off*5.5), mud=max(muddy*bed,smoothstep(-0.5,0.2,vE.y));
  vec3 soil=mix(vec3(0.105,0.068,0.040),vec3(0.205,0.142,0.088),smoothstep(0.30,0.68,nC.g*0.45+nD.g*0.35+nF.a*0.20)); soil=mix(soil,vec3(0.29,0.25,0.20),0.7*smoothstep(0.66,0.73,nF.g)*near); // small stones
  soil*=1.0-0.30*rut; float mid=(1.0-rut)*(1.0-smoothstep(0.85,1.25,e+rag*0.4))*(1.0-mud)*smoothstep(0.36,0.52,nD.a)*bed; soil=mix(soil,grass*0.9,mid*0.85);
  vec3 wet=mix(vec3(0.034,0.021,0.012),vec3(0.088,0.057,0.033),smoothstep(0.3,0.7,nC.a*0.6+nF.g*0.4)); soil=mix(soil,wet,mud*0.88); c=mix(c,soil,earth);
  float ruts=(texture2D(uNoise,vec2(way.y*26.0,way.x*0.10)).a-0.5); slopeXZ=mix(slopeXZ,(nF.ga-0.5)*0.24*near+(nC.ga-0.5)*(0.14+0.46*mud)*near+vec2(ruts)*0.25*mud*near,earth); gRough=mix(gRough,mix(0.93,0.36+0.40*nC.g,mud),earth); sink=earth*(0.45+0.55*mud);
}
// Everything a little darker and shinier in the rain.
c*=1.0-0.34*uRain; gRough=mix(gRough,gRough*0.62,uRain*(1.0-0.5*wood));

// Tyre tracks: deep in mud, faint on the forest floor.
vec2 td=P-uTrackWin.xy; float tin=(1.0-smoothstep(0.46,0.495,max(abs(td.x),abs(td.y))/uTrackWin.z))*max(0.30,sink)*step(0.3,sh);
if(tin>0.0){
  float w=uTrackWin.w, d0=trackDepth(P), dx=trackDepth(P+vec2(w,0.0))-trackDepth(P-vec2(w,0.0)), dz=trackDepth(P+vec2(0.0,w))-trackDepth(P-vec2(0.0,w)); c*=1.0-tin*0.50*smoothstep(0.0,0.7,-d0); slopeXZ*=1.0-0.6*tin*smoothstep(0.0,0.5,-d0); slopeXZ+=vec2(dx,dz)*0.95*tin; gRough=mix(gRough,0.42,tin*tin*smoothstep(0.1,0.7,-d0)*0.8);
}

// The river bed and its banks: rounded stones, darker where they are wet.
gDeep=0.0; float bank=(1.0-smoothstep(0.5,2.6,sh+(nD.g-0.5)*3.6+(nC.g-0.5)*1.4))*(1.0-rock);
if(bank>0.0){
  vec4 s1=cobbles(P*2.7+(nC.ga-0.5)*0.5), s2=cobbles(P*6.5+3.0); float big=step(0.68,s1.y); vec4 s=mix(s2,s1,big); vec3 pale=mix(vec3(0.120,0.112,0.098),vec3(0.330,0.300,0.255),s.y); pale=mix(pale,vec3(0.26,0.165,0.105),step(0.82,s.y)*0.7); vec3 g=mix(vec3(0.070,0.056,0.040),pale*(0.8+0.4*nF.a),smoothstep(0.05,0.45,s.x)); g=mix(g,mossy,0.6*smoothstep(0.55,0.70,nD.g)*smoothstep(-0.3,0.6,sh));
  g=mix(vec3(0.150,0.130,0.104)*(0.7+0.6*nC.a),g,max(near,0.25)); float damp=1.0-smoothstep(0.0,0.9,sh+(nC.g-0.5)); g*=1.0-0.42*damp; c=mix(c,g,bank); slopeXZ=mix(slopeXZ,s.zw*-0.55*smoothstep(0.02,0.4,s.x)*near,bank); gRough=mix(gRough,mix(0.86,0.40,damp),bank);
  gDeep=step(sh,0.6)*clamp(levelAt(P.y)-vW.y,0.0,2.2)*(1.0-rock);
}
// Puddles: brown water, still as glass, showing the sky.
gPool=0.0; float pe=vE.y+(nC.g-0.5)*0.75+(nF.g-0.5)*0.22; if(pe>-0.25&&sh>1.0){ float rim=smoothstep(-0.25,0.02,pe); c=mix(c,vec3(0.030,0.019,0.011),0.75*rim); gRough=mix(gRough,0.30,rim); gPool=smoothstep(0.02,0.10,pe); c=mix(c,mix(vec3(0.052,0.034,0.019),vec3(0.024,0.017,0.011),smoothstep(0.1,0.8,pe)),gPool); slopeXZ*=1.0-gPool; slopeXZ+=gPool*rings(P,0.16*uRain*near); gRough=mix(gRough,0.035,gPool); }
diffuseColor.rgb=mix(c,vec3(0.034,0.048,0.020)*(0.6+0.8*nD.g),0.80*wood*smoothstep(70.0,140.0,dist)); // trees that far away throw no shadows, so the ground is darkened by hand
gN=normalize(vec3(-grad.x*(1.0-gPool)-slopeXZ.x,1.0,-grad.y*(1.0-gPool)-slopeXZ.y));
`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(gRough,0.03,1.0);')
      .replace('#include <normal_fragment_maps>', 'normal=normalize((viewMatrix*vec4(gN,0.0)).xyz);')
      .replace('#include <opaque_fragment>', /* glsl */ `
if(gPool>0.0){ // tree tops standing on their heads in the puddle
  vec3 R=reflect(-toEye/dist,vec3(0.0,1.0,0.0)); float az=atan(R.x,R.z), line=mix(0.25,0.95,wood)*(0.55+0.9*texture2D(uNoise,vec2(az*0.35+P.x*0.004,P.y*0.004)).g); outgoingLight*=mix(1.0,mix(0.35,1.0,smoothstep(line-0.10,line+0.12,R.y)),gPool);
}
if(gDeep>0.0){ // light goes down through the water and back up; a net of bright lines moves over the stones
  float c1=texture2D(uNoise,P*0.16+vec2(uTime*0.026,uTime*0.034)).b, c2=texture2D(uNoise,P*0.19-vec2(uTime*0.021,-uTime*0.040)).b, ca=pow(1.0-min(1.0,min(c1,c2)*1.7),4.0)*smoothstep(0.04,0.35,gDeep); outgoingLight*=(1.0+1.2*ca)*exp(-gDeep*vec3(1.15,0.42,0.62)*1.9);
}
#include <opaque_fragment>`);
  };
  return mat;
}
