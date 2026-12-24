import * as THREE from 'three';
import { LAND_GLSL, PUDDLES } from './forestland';
import { shared, SKY_GLSL } from './shared';

/** Leaf litter, moss and grass, a rutted track with mud and puddles, and the gravel under the river. */
export function floorMaterial() {
  // Every puddle's exact shape, for the shader: the ground's own points are too far apart to draw a shore line with.
  const data = new Float32Array(60 * 2 * 4); for (const p of PUDDLES) { data.set([p.x, p.z, p.l, p.w], p.slot * 4); data.set([p.s, p.c, 1, 0], (60 + p.slot) * 4); }
  const pools = new THREE.DataTexture(data, 60, 2, THREE.RGBAFormat, THREE.FloatType); pools.needsUpdate = true;
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, metalness: 0 });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, shared, { uPools: { value: pools } });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 d1,d2; attribute vec2 dsb; varying vec3 vW; varying vec4 vE; varying vec2 vSb;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=position; vE=vec4(d1.xy,d2.xy); vSb=dsb;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', /* glsl */ `#include <common>
varying vec3 vW; varying vec4 vE; varying vec2 vSb; // vE: metres to the water's edge, puddle, metres to the side track, how thick the forest is
uniform sampler2D uNoise,uTracks; uniform vec4 uTrackWin; uniform vec3 uSunDir; uniform vec3 uWind; uniform float uTime,uRain,uWakeLast,uMirrorOn; uniform sampler2D uPools,uMirror; uniform vec4 uWake[16]; uniform mat4 uMirrorVP;
${LAND_GLSL}
${SKY_GLSL}
float gRough,gDeep,gPool,gStir; vec3 gN;
vec2 bumps(vec2 p){ const float e=0.004; vec2 a=texture2D(uNoise,p).ga; return vec2(a.y-texture2D(uNoise,p+vec2(e,0.0)).a,a.y-texture2D(uNoise,p+vec2(0.0,e)).a); }
float trackDepth(vec2 p){ vec4 t=texture2D(uTracks,p/uTrackWin.z); return t.r*(1.0-smoothstep(0.6,1.0,(uTime-t.g)/300.0)); }
vec2 spot(vec2 c){ return fract(sin(vec2(dot(c,vec2(127.1,311.7)),dot(c,vec2(269.5,183.3))))*43758.5453); }
/** Rounded stones lying side by side: x how high the stone stands here, y a number for each stone, zw which way it slopes. */
vec4 cobbles(vec2 p){ vec2 n=floor(p), f=p-n, best=vec2(0.0), id=vec2(0.0); float d=9.0, e=9.0; for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){ vec2 g=vec2(float(i),float(j)), h=spot(n+g), r=g+0.15+0.7*h-f; float q=dot(r,r)*(0.75+0.6*h.x); if(q<d){ e=d; d=q; best=r; id=n+g; } else e=min(e,q); } return vec4(smoothstep(0.0,0.22,sqrt(e)-sqrt(d))*(1.0-0.6*d),spot(id).y,best); }
/** 1 in the middle of a puddle, 0 at its edge, less outside. x: that, y: which one. */
float poolAt(vec2 p,float a){ float best=-1.0; int s=int(floor((a+3.14159265)/6.2831853*60.0)); for(int i=-1;i<=1;i++){ int k=(s+i+60)%60; vec4 m=texelFetch(uPools,ivec2(k,0),0), d=texelFetch(uPools,ivec2(k,1),0); if(d.z<0.5) continue; vec2 q=p-m.xy, u=vec2(dot(q,d.xy)/m.z,(q.x*d.y-q.y*d.x)/m.w); best=max(best,1.0-dot(u,u)); } return best; }
/** Height of the track's surface in metres: two ruts pressed by wheels, the earth squeezed up beside them, tread marks where it is soft, lumps everywhere. y: how deep in a rut. */
vec2 trackShape(vec2 p,vec2 w,float mud){
  float al=w.y*168.0, wander=(texture2D(uNoise,vec2(al*0.011,0.37)).g-0.5)*0.8, off=abs(w.x+wander)-1.02+(texture2D(uNoise,vec2(al*0.017,0.81)).g-0.5)*0.35, a=abs(off), rut=1.0-smoothstep(0.10,0.42,a), lip=smoothstep(0.24,0.44,a)*(1.0-smoothstep(0.44,0.82,a));
  vec4 n=texture2D(uNoise,p*0.23), f=texture2D(uNoise,p*0.83+0.2); float worn=0.45+0.9*n.r, h=-0.135*rut*(0.62+0.65*mud)*worn+0.055*lip*(0.45+0.9*mud)*(0.4+1.2*n.g)+(n.a-0.5)*0.075*(0.45+0.75*mud)+(f.a-0.5)*0.017;
  float b=fract(al*4.2+a*1.9), bar=smoothstep(0.0,0.14,b)*(1.0-smoothstep(0.46,0.62,b)); return vec2(h+bar*0.020*rut*smoothstep(0.42,0.60,n.g+0.30*mud),rut);
}
/** Fallen leaves, one or none in each cell. x: how much leaf is here, y: a number for each. */
vec2 leafAt(vec2 p,float many){ vec2 n=floor(p), h=spot(n), k=spot(n+17.0); if(h.x>many) return vec2(0.0); float a=k.x*6.283, c=cos(a), i=sin(a); vec2 q=mat2(c,i,-i,c)*(p-n-0.32-0.36*vec2(k.y,h.y)); q.y*=1.9+k.y; q.y+=q.x*q.x*1.2; float r=length(q)*3.6; return vec2(1.0-smoothstep(0.80,1.0,r+0.35*abs(q.x)),k.y); }
/** What is seen in the water: the last picture, searched along the reflected ray. */
vec4 mirrored(vec3 o,vec3 R){
  float t=0.5, was=0.0; for(int i=0;i<17;i++){ vec4 c=uMirrorVP*vec4(o+R*t,1.0); vec2 uv=c.xy/c.w*0.5+0.5; if(c.w<0.1||uv.x<0.0||uv.x>1.0||uv.y>1.0||uv.y<0.0) break; float z=textureLod(uMirror,uv,0.0).a;
    if(c.w>z+0.03&&c.w-z<0.5+t*0.45){ float lo=was, hi=t; for(int k=0;k<4;k++){ float m=(lo+hi)*0.5; c=uMirrorVP*vec4(o+R*m,1.0); uv=c.xy/c.w*0.5+0.5; if(c.w>textureLod(uMirror,uv,0.0).a) hi=m; else lo=m; } vec2 e=smoothstep(vec2(0.0),vec2(0.07),uv)*smoothstep(vec2(0.0),vec2(0.07),1.0-uv); return vec4(textureLod(uMirror,uv,0.0).rgb,e.x*e.y); }
    was=t; t*=1.42; } return vec4(0.0);
}
/** Waves running out from where wheels hit the water. xy: slope, z: how stirred up it is here. */
vec3 wakes(vec2 p){ vec3 s=vec3(0.0); for(int i=0;i<16;i++){ vec4 k=uWake[i]; float age=uTime-k.z; if(age<0.0||age>9.0) continue; vec2 d=p-k.xy; float l=length(d), w=l-age*1.15, e=exp(-age*0.75)*k.w; if(l<7.0) s.xy+=d/max(l,0.05)*(cos(w*17.0)*exp(-w*w*5.0)+0.55*cos((l-age*0.7)*27.0)*exp(-l*0.9))*e; s.z+=k.w*exp(-l*l*0.45)*exp(-age*0.42); } return s; }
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
float pw=e<4.5&&sh>1.0?poolAt(P,way.y):-1.0, high=0.0, hid=0.0; float rag=(nD.g-0.5)*1.5+(nC.g-0.5)*0.9+(nF.g-0.5)*0.35, bed=1.0-smoothstep(2.0,2.9,e+rag), side=1.0-smoothstep(1.6,2.7,tr+rag*0.8), earth=max(bed,side), sink=0.0;
if(earth>0.0){
  float mud=max(muddy*bed,smoothstep(-0.7,0.1,pw)); vec2 lane=bed>side?way:vec2(tr+0.12,way.y); vec2 th=trackShape(P,lane,mud); high=th.x; float rut=th.y, eps=max(0.022,dist*0.0012), fine=1.0-smoothstep(28.0,75.0,dist);
  if(fine>0.0){ float hx=trackShape(P+vec2(eps,0.0),bed>side?roadAt(P+vec2(eps,0.0)):lane,mud).x, hz=trackShape(P+vec2(0.0,eps),bed>side?roadAt(P+vec2(0.0,eps)):lane,mud).x; slopeXZ=mix(slopeXZ,(vec2(hx,hz)-high)/eps*fine*1.15,earth);
    vec2 to=normalize(uSunDir.xz+1e-4)*0.16; float rise=trackShape(P+to,bed>side?roadAt(P+to):lane,mud).x-high; hid=smoothstep(0.0,0.10,rise-0.16*uSunDir.y/max(length(uSunDir.xz),0.2)*0.45)*fine*earth; } // small shadows thrown by the edges of the ruts
  // Earth: pale and crumbly where it stands high and dries, dark and dense where wheels press it.
  float dry=clamp(0.48+high*6.0+(nD.g-0.5)*1.5+(nB.g-0.5)*1.0,0.0,1.0); vec3 soil=mix(vec3(0.088,0.055,0.032),vec3(0.262,0.186,0.120),dry); soil=mix(soil,soil*vec3(1.10,0.92,0.76),smoothstep(0.45,0.65,nB.a)); soil*=0.72+0.56*nF.a; soil*=1.0-0.26*rut;
  // Gravel trodden into it, thicker along the edges and the middle.
  vec4 g1=cobbles(P*9.5+nC.ga*0.9), g2=cobbles(P*19.0+nF.ga*0.5+5.0); float lots=smoothstep(0.42,0.62,nD.a*0.6+nB.g*0.4+0.16*(1.0-rut)-0.22*mud); float s1=step(0.975-0.10*lots,g1.y)*smoothstep(0.16,0.55,g1.x), s2=step(0.95-0.24*lots,g2.y)*smoothstep(0.10,0.45,g2.x)*(1.0-smoothstep(9.0,24.0,dist)); s1*=1.0-smoothstep(20.0,55.0,dist);
  vec3 grit=mix(vec3(0.135,0.120,0.100),vec3(0.275,0.240,0.195),fract(g1.y*7.3)); soil=mix(soil,mix(vec3(0.15,0.125,0.10),vec3(0.31,0.27,0.22),fract(g2.y*9.1)),s2*0.75); soil=mix(soil,grit*(0.75+0.5*nF.a),s1*(1.0-0.55*mud)); slopeXZ+=earth*(g1.zw*1.1*s1+g2.zw*0.7*s2);
  // Wet clay in the muddy stretches, almost black and shining in the low places.
  float soak=clamp(mud*(0.72-high*5.0+(nC.g-0.5)*0.9),0.0,1.0); vec3 wet=mix(vec3(0.036,0.022,0.013),vec3(0.098,0.064,0.038),smoothstep(0.25,0.75,nC.a*0.5+nF.a*0.5)); soil=mix(soil,wet,soak*0.92*(1.0-0.5*s1));
  // Grass and moss hold on between the ruts and creep in from the sides.
  float mid=(1.0-smoothstep(0.20,0.62,abs(e)+(nC.g-0.5)*0.7))*(1.0-mud)*smoothstep(0.40,0.56,nD.a*0.7+nB.g*0.3)*bed; soil=mix(soil,mix(grass,mossy,0.45)*0.9,mid*0.88);
  vec2 lf=leafAt(P*3.1,(0.10+0.34*wood)*(1.0-0.75*rut)*(1.0-0.5*mud)); lf.x*=1.0-smoothstep(16.0,42.0,dist); vec3 lc=mix(vec3(0.26,0.125,0.035),lf.y>0.6?vec3(0.33,0.215,0.055):vec3(0.115,0.060,0.028),smoothstep(0.25,0.5,lf.y)); soil=mix(soil,lc*(0.7+0.6*nF.a),lf.x*0.9);
  c=mix(c,soil,earth); c*=1.0-0.16*smoothstep(0.25,0.55,earth)*(1.0-smoothstep(0.55,0.95,earth)); gRough=mix(gRough,mix(0.95,0.34+0.30*nC.g,soak)*(1.0-0.15*s1),earth); sink=earth*(0.45+0.55*mud);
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
  vec4 s1=cobbles(P*2.7+(nC.ga-0.5)*0.5), s2=cobbles(P*6.5+3.0); float big=step(0.68,s1.y); vec4 s=mix(s2,s1,big); vec3 pale=mix(vec3(0.120,0.112,0.098),vec3(0.330,0.300,0.255),s.y); pale=mix(pale,vec3(0.26,0.165,0.105),step(0.82,s.y)*0.7); vec3 g=mix(vec3(0.105,0.090,0.070),pale*(0.8+0.4*nF.a),smoothstep(0.05,0.45,s.x)); g=mix(g,mossy,0.6*smoothstep(0.55,0.70,nD.g)*smoothstep(-0.3,0.6,sh));
  g=mix(vec3(0.150,0.130,0.104)*(0.7+0.6*nC.a),g,max(near,0.25)); float damp=1.0-smoothstep(0.0,0.9,sh+(nC.g-0.5)); g*=1.0-0.42*damp; c=mix(c,g,bank); slopeXZ=mix(slopeXZ,s.zw*0.55*smoothstep(0.02,0.4,s.x)*near,bank); gRough=mix(gRough,mix(0.86,0.40,damp),bank);
  gDeep=step(sh,0.6)*clamp(levelAt(P.y)-vW.y,0.0,2.2)*(1.0-rock);
}
// Puddles fill the low places first, so their edge follows every rut and lump, and lumps stand out of the water.
gPool=0.0; gStir=0.0; if(pw>-0.6){
  float pe=pw*0.75-high*7.0-0.22+(nC.g-0.5)*0.35, rim=smoothstep(-0.42,0.0,pe)*smoothstep(-0.6,-0.3,pw); c=mix(c,c*vec3(0.42,0.38,0.34),rim); gRough=mix(gRough,0.26+0.25*nF.a,rim); // the dark soaked edge
  gPool=smoothstep(0.0,0.045,pe)*smoothstep(-0.45,-0.25,pw);
  if(gPool>0.0){ vec3 wk=uTime-uWakeLast<9.0?wakes(P):vec3(0.0); gStir=clamp(wk.z,0.0,1.0); float deep=smoothstep(0.0,0.75,pe); vec3 brown=mix(mix(c,vec3(0.120,0.082,0.048),0.45),vec3(0.050,0.035,0.021),deep); // clear at the edge, brown further in
    brown=mix(brown,vec3(0.205,0.142,0.086)*(0.75+0.5*nC.a),gStir*0.85); // stirred up mud
    slopeXZ*=1.0-gPool; vec2 still=(texture2D(uNoise,P*0.11+uTime*vec2(0.006,-0.004)).ga-0.5)*0.012*(1.0+3.0*uWind.x); slopeXZ+=gPool*(still+wk.xy*0.16+(texture2D(uNoise,P*0.33+uTime*0.07).ga-0.5)*0.20*gStir+rings(P,0.16*uRain*near));
    vec2 fl=leafAt(P*2.3+4.0,0.16+0.16*wood); fl.x*=(1.0-gStir)*(1.0-smoothstep(16.0,42.0,dist)); brown=mix(brown,mix(vec3(0.30,0.15,0.04),vec3(0.36,0.27,0.07),fl.y),fl.x); c=mix(c,brown,gPool); gRough=mix(gRough,0.05+0.5*fl.x,gPool); gPool*=1.0-fl.x; hid*=1.0-gPool; }
}
c*=1.0-0.38*hid;
diffuseColor.rgb=mix(c,vec3(0.034,0.048,0.020)*(0.6+0.8*nD.g),0.80*wood*smoothstep(70.0,140.0,dist)); // trees that far away throw no shadows, so the ground is darkened by hand
gN=normalize(vec3(-grad.x*(1.0-gPool)-slopeXZ.x,1.0,-grad.y*(1.0-gPool)-slopeXZ.y));
`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(gRough,0.03,1.0);')
      .replace('#include <normal_fragment_maps>', 'normal=normalize((viewMatrix*vec4(gN,0.0)).xyz);')
      .replace('#include <opaque_fragment>', /* glsl */ `
if(gPool>0.0){ // the woods and the sky standing on their heads in the puddle
  vec3 R=reflect(-toEye/dist,normalize(vec3(gN.x,max(gN.y,0.2),gN.z))); R.y=max(R.y,0.02); R=normalize(R); float az=atan(R.x,R.z), line=mix(0.25,0.95,wood)*(0.55+0.9*texture2D(uNoise,vec2(az*0.35+P.x*0.004,P.y*0.004)).g);
  vec3 seen=skyColor(R)*mix(vec3(0.10,0.13,0.09),vec3(1.0),smoothstep(line-0.10,line+0.12,R.y)); if(uMirrorOn>0.5){ vec4 m=mirrored(vW+vec3(0.0,0.03,0.0),R); seen=mix(seen,m.rgb,m.a); }
  float F=0.03+0.97*pow(1.0-clamp(dot(gN,toEye/dist),0.0,1.0),4.0); F*=1.0-0.45*gStir; outgoingLight=mix(outgoingLight,(reflectedLight.directDiffuse+reflectedLight.indirectDiffuse)*(1.0-F)+min(reflectedLight.directSpecular,vec3(3.0))*0.7+seen*F,gPool);
}
if(gDeep>0.0){ // light goes down through the water and back up; a net of bright lines moves over the stones
  float c1=texture2D(uNoise,P*0.16+vec2(uTime*0.026,uTime*0.034)).b, c2=texture2D(uNoise,P*0.19-vec2(uTime*0.021,-uTime*0.040)).b, ca=pow(1.0-min(1.0,min(c1,c2)*1.7),4.0)*smoothstep(0.04,0.35,gDeep); outgoingLight*=(1.0+1.2*ca)*exp(-gDeep*vec3(1.15,0.42,0.62)*1.9);
}
#include <opaque_fragment>`);
  };
  return mat;
}
