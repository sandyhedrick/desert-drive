import * as THREE from 'three';
import { LAMP_GLSL, shared, SKY_GLSL } from './shared';
import { SURF_GLSL } from './surf';
import { SIZE, X0, Z0 } from './terrain';

/** A grid laid along the shoreline: rows follow the coast, packed tightly where waves break and run up. */
export function buildOcean(): THREE.Mesh {
  const xs: number[] = [], ss: number[] = [];
  for (let x = -1100; x < -340; x += 20) xs.push(x);
  for (let x = -340; x < 340; x += 1.1) xs.push(x);
  for (let x = 340; x <= 1100; x += 20) xs.push(x);
  let s = -16, d = 0.32;
  while (s < 1400) { ss.push(s); if (s > 32) d *= 1.045; s += d; }
  const W = xs.length, H = ss.length, pos = new Float32Array(W * H * 3), idx = new Uint32Array((W - 1) * (H - 1) * 6);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const k = (j * W + i) * 3; pos[k] = xs[i]; pos[k + 2] = ss[j]; }
  let q = 0;
  for (let j = 0; j < H - 1; j++) for (let i = 0; i < W - 1; i++) {
    const a = j * W + i; idx[q++] = a; idx[q++] = a + W; idx[q++] = a + 1; idx[q++] = a + 1; idx[q++] = a + W; idx[q++] = a + W + 1;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(new THREE.BufferAttribute(idx, 1));
  const mat = new THREE.ShaderMaterial({
    uniforms: shared, transparent: true, depthWrite: false,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: /* glsl */ `
uniform sampler2D uHeight;
${SURF_GLSL}
varying vec3 vP, vN; varying float vS, vGround; varying vec3 vFoam;
float ground(vec2 p,float s){
  vec2 u=(p-vec2(${X0.toFixed(1)},${Z0.toFixed(1)})+0.5)/${(SIZE + 1).toFixed(1)};
  vec2 c=abs(u-0.5); float o=s<0.0?-0.05*s:max(-22.0,-0.05*s-0.0002*s*s);
  return mix(textureLod(uHeight,u,0.0).r,o,step(0.5,max(c.x,c.y)));
}
/** Cross swell and wind chop, away from the shallows. */
float chop(vec2 p,float s){
  float a=smoothstep(2.0,45.0,s);
  float h=(n1(p*vec2(0.055,0.085)+vec2(0.10,0.16)*uTime)-0.5)*0.55+(n1(p*vec2(0.19,0.24)+vec2(-0.13,0.26)*uTime+5.0)-0.5)*0.20;
  return a*h;
}
void main(){
  float s=position.z, x=position.x, z=shoreZ(x)+s; vec2 p=vec2(x,z);
  vec4 f=surfAt(s,x); float h=f.x+chop(p,s), e=0.45;
  float hx=surfAt(s-(shoreZ(x+e)-shoreZ(x)),x+e).x+chop(p+vec2(e,0.0),s), hz=surfAt(s+e,x).x+chop(p+vec2(0.0,e),s);
  float gr=ground(p,s), w=waterEdge(x), thin=gr+0.015+0.10*smoothstep(0.0,5.0,s+w);
  float over=smoothstep(-0.05,0.05,h-thin);
  vN=normalize(mix(vec3(0.0,1.0,-0.05),vec3((h-hx)/e,1.0,(h-hz)/e),over));
  float y=max(h,thin); if(s<-w-1.0) y=gr-0.05;
  vP=vec3(x,y,z); vS=s; vGround=gr; vFoam=f.yzw;
  gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.0);
}`,
    fragmentShader: /* glsl */ `
uniform vec3 uSunDir,uSunCol,uAmb,uFogCol; uniform float uFogDen,uNight; uniform vec3 uMoon;
${LAMP_GLSL}
${SURF_GLSL}
${SKY_GLSL}
varying vec3 vP, vN; varying float vS, vGround; varying vec3 vFoam;
void main(){
  float x=vP.x, w=vS<14.0?waterEdge(x):0.0, k=vS+w;
  if(vS<0.5&&k<0.0) discard;
  float depth=max(vP.y-vGround,0.0), dist=length(cameraPosition-vP);
  vec3 V=(cameraPosition-vP)/dist;
  vec2 p=vP.xz;
  // Surface ripples from two drifting noise layers; they calm down in the thin swash.
  vec2 a=texture2D(uNoise,p*0.045+uTime*vec2(0.012,-0.017)).ga-texture2D(uNoise,p*0.045+uTime*vec2(0.012,-0.017)+0.004).ga;
  vec2 b=texture2D(uNoise,p*0.017+uTime*vec2(-0.004,-0.007)).ga-texture2D(uNoise,p*0.017+uTime*vec2(-0.004,-0.007)+vec2(0.004,-0.004)).ga;
  float calm=mix(0.35,1.0,smoothstep(0.05,0.8,depth))*mix(1.0,0.30,smoothstep(60.0,320.0,dist));
  vec3 N=normalize(vN+vec3(a.x+b.x,0.0,a.y+b.y)*vec3(1.0,0.0,1.0)*calm);
  float NV=max(dot(N,V),0.0), F=0.02+0.98*pow(1.0-NV,5.0);
  vec3 R=reflect(-V,N); R.y=abs(R.y);
  vec3 light=uSunCol*max(uSunDir.y,0.0)*0.32+vec3(0.34,0.42,0.52)*0.9*uAmb, lamp=lampLight(vP);
  // Colour scattered back from the water itself, building up with depth.
  float body=1.0-exp(-depth*0.85);
  vec3 scat=mix(vec3(0.045,0.36,0.35),vec3(0.006,0.095,0.165),smoothstep(0.6,7.0,depth));
  scat+=vec3(0.05,0.26,0.20)*vFoam.z*0.9; // sun shining through the thin wave face
  body=max(body,0.7*vFoam.z);
  vec3 hv=normalize(V+(uNight>0.3&&uSolar.y<0.0?uMoon:uSunDir)); float nh=max(dot(N,hv),0.0);
  vec3 spec=uSunCol*(pow(nh,420.0)*5.0+pow(nh,60.0)*0.16)*smoothstep(0.0,0.06,depth);
  vec3 col=scat*(light+lamp*0.5)*body+skyColor(R)*F+spec; float al=clamp(body+F,0.0,1.0);

  // Foam. The lace pattern is carried up and down the beach with the water.
  float sp=vS+w*0.85*smoothstep(9.0,-1.0,vS); vec2 fp=vec2(x,sp);
  vec2 wob=(texture2D(uNoise,fp*0.03+uTime*0.004).rg-0.5)*1.6;
  float l1=texture2D(uNoise,(fp+wob)*0.060).b, l2=texture2D(uNoise,(fp+wob*0.6)*0.19+0.3).b, grain=texture2D(uNoise,fp*0.55).a;
  float lace=l1*0.62+l2*0.38+(grain-0.5)*0.18;
  float edge=vS<9.0?exp(-max(k,0.0)/0.45)*0.95+exp(-max(k,0.0)/2.4)*0.42:0.0;
  float patch_=smoothstep(0.28,0.75,texture2D(uNoise,fp*vec2(0.011,0.02)+uTime*0.0025).g);
  float cap=vFoam.z*smoothstep(0.55,0.8,texture2D(uNoise,vec2(x*0.02,floor((uTime+travel(vS))/PERIOD+0.5)*0.37)).g)*0.34;
  float amt=vFoam.x*1.5+vFoam.y*0.80+max(edge,cap)+0.20*patch_*smoothstep(34.0,8.0,vS)*smoothstep(-4.0,3.0,vS);
  amt*=0.75+0.5*grain;
  float foam=clamp(1.0-smoothstep(amt*0.62-0.10,amt*0.62+0.05,lace),0.0,1.0)*smoothstep(0.03,0.22,amt);
  foam=max(foam,smoothstep(0.75,1.25,amt)*0.95);
  vec3 fn=normalize(N+vec3(grain-0.5,0.0,l2-0.5)*0.55);
  vec3 fc=vec3(0.95,0.96,0.95)*(uSunCol*max(dot(fn,uSunDir),0.0)*0.31+vec3(0.36,0.42,0.50)*0.85*uAmb+lamp*0.8)*(0.80+0.28*grain);
  foam*=0.94; col=mix(col,fc,foam); al=mix(al,1.0,foam);
  float soft=vS<0.5?smoothstep(0.0,0.10,k):1.0; col*=soft; al*=soft;
  float fg=1.0-exp(-uFogDen*uFogDen*dist*dist); col=mix(col,uFogCol*al,fg);
  gl_FragColor=vec4(col,al);
}`,
  });
  const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.renderOrder = 2;
  return m;
}
