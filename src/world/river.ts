import * as THREE from 'three';
import { FALL, level, river } from './forestland';
import { SIZE, X0, Z0 } from './land';
import { LAMP_GLSL, shared, SKY_GLSL } from './shared';

const BLEND = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor } as const;
const GROUND = `uniform sampler2D uHeight; float groundH(vec2 p){ vec2 u=(p-vec2(${X0.toFixed(1)},${Z0.toFixed(1)})+0.5)/${(SIZE + 1).toFixed(1)}; vec2 c=abs(u-0.5); return max(c.x,c.y)>0.499?-99.0:textureLod(uHeight,u,0.0).r; }`;
/** The river's skin, the waterfall and the spray under it. The bed is part of the ground; this only adds what the surface does: mirror, glitter and foam. */
export function buildRiver() {
  const group = new THREE.Group(), P: number[] = [], A: number[] = [], I: number[] = [], M = 12;
  const strip = (from: number, to: number) => {
    let run = 0, row = 0, px = 0, pz = 0; const start = P.length / 3;
    for (let z = from; z <= to + 0.01; z += z > -470 && z < 170 ? 1.6 : 8) {
      const r = river(z), l = Math.hypot(r.slant, 1), nx = 1 / l, nz = -r.slant / l, W = r.half + 1.6; if (row) run += Math.hypot(r.x - px, z - pz); px = r.x; pz = z;
      for (let i = 0; i <= M; i++) { const u = i / M * 2 - 1, x = r.x + nx * u * W; P.push(x, level(z < FALL.z ? z : Math.max(z, FALL.z)), z + nz * u * W); A.push(u * W, run, r.slant / l, 1 / l); if (row && i) { const q = start + row * (M + 1) + i; I.push(q - M - 2, q - 1, q - M - 1, q - M - 1, q - 1, q); } } row++;
    }
  };
  strip(-640, FALL.z - 0.5); strip(FALL.z + 0.2, 640);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('flow', new THREE.Float32BufferAttribute(A, 4)); g.setIndex(I);
  const water = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: shared, ...BLEND, side: THREE.DoubleSide,
    vertexShader: 'attribute vec4 flow; varying vec3 vW; varying vec4 vF; void main(){ vW=position; vF=flow; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.0); }',
    fragmentShader: /* glsl */ `varying vec3 vW; varying vec4 vF; uniform sampler2D uNoise; uniform float uTime,uFogDen,uRain,uNight; uniform vec3 uFogCol,uSunDir,uSunCol,uAmb; ${GROUND} ${SKY_GLSL} ${LAMP_GLSL}
void main(){
  float g=groundH(vW.xz), d=g<-90.0?0.6:vW.y-g; if(d<0.0) discard; vec3 V=cameraPosition-vW; float dist=length(V); V/=dist; float near=1.0-smoothstep(30.0,110.0,dist);
  float under=exp(-pow((vW.z-(${(FALL.z + 3).toFixed(1)}))/4.0,2.0))*step(${(FALL.z - 1).toFixed(1)},vW.z), quick=smoothstep(0.75,0.25,d)*0.7+0.55*under;
  // The surface: ripples carried along, stretched by the current, stronger over shallows.
  vec2 f=vec2(vF.x,vF.y); float v1=uTime*1.05, v2=uTime*1.7; vec4 a=texture2D(uNoise,vec2(f.x*0.10,(f.y-v1)*0.045)), b=texture2D(uNoise,vec2(f.x*0.26+0.3,(f.y-v2)*0.12)), k=texture2D(uNoise,vec2(f.x*0.72,(f.y-v2*1.1)*0.42+0.5));
  vec2 s=(a.ga-0.5)*0.16+(b.ga-0.5)*(0.16+0.30*quick)+(k.ga-0.5)*(0.10+0.34*quick)*near; vec2 along=vF.zw, across=vec2(along.y,-along.x); vec3 N=normalize(vec3(across.x*s.x+along.x*s.y,1.0,across.y*s.x+along.y*s.y));
  float fres=0.02+0.98*pow(1.0-max(dot(N,V),0.0),5.0); vec3 R=reflect(-V,N); R.y=abs(R.y);
  // What it mirrors: the sky up the open river, dark trees to both sides.
  float open=abs(dot(normalize(R.xz+1e-4),along)), az=atan(R.x,R.z), line=mix(0.78,0.24,open*open*open)*(0.72+0.56*texture2D(uNoise,vec2(az*0.55,0.31)).g), up=smoothstep(line-0.05,line+0.05,R.y); vec3 trees=vec3(0.052,0.078,0.034)*(0.45+0.9*texture2D(uNoise,vec2(az*1.3,R.y*0.8)).g)*(uAmb*0.75+uSunCol*0.10);
  vec3 col=mix(trees,skyColor(R),up)*fres; col+=uSunCol*pow(max(dot(R,uSunDir),0.0),420.0)*5.0*up; float al=fres;
  // Foam along the edges, over the shallows and under the fall.
  float n=texture2D(uNoise,vec2(f.x*0.20,(f.y-v2)*0.10)).b, m=texture2D(uNoise,vec2(f.x*0.55,(f.y-v2)*0.21)).g, edge=smoothstep(0.10,0.015,d)*0.40+smoothstep(0.55,0.20,d)*0.22*smoothstep(0.56,0.74,m), foam=clamp(edge*smoothstep(0.55,0.10,n)+under*smoothstep(0.62,0.20,n)*smoothstep(0.25,0.75,m+0.25*under)*1.15,0.0,1.0);
  // Rings where rain falls.
  if(uRain>0.02){ vec2 q=vW.xz*2.1, c=floor(q); float h=fract(sin(dot(c,vec2(127.1,311.7)))*43758.5453), t=fract(uTime*1.3+h); vec2 o=fract(q)-0.3-0.4*fract(vec2(h*57.0,h*131.0)+floor(uTime*1.3+h)*0.37); float w=(length(o)-t*0.40)*24.0; foam+=uRain*near*exp(-w*w*0.6)*(1.0-t)*0.35; }
  vec3 white=vec3(0.86,0.90,0.90)*(uSunCol*0.13+uAmb*0.42+lampLight(vW)*0.7); col=mix(col,white,foam); al=mix(al,1.0,foam*0.85); vec3 tint=vec3(0.020,0.042,0.034)*uAmb; float body=1.0-exp(-d*0.55); col+=tint*body*(1.0-al); al=al+(1.0-al)*body*0.55; col+=lampLight(vW)*fres*0.5;
  float soft=smoothstep(0.0,0.05,d); col*=soft; al*=soft; float fog=1.0-exp(-uFogDen*uFogDen*dist*dist); gl_FragColor=vec4(mix(col,uFogCol*al,fog),al);
}` })); water.renderOrder = 1; group.add(water);

  // The fall: a bent sheet that leaves the lip and drops, drawn as falling streaks.
  { const W = FALL.wide, NX = 18, NY = 30, p: number[] = [], t: number[] = [], q: number[] = [], y0 = level(FALL.z + 1), top = level(FALL.z - 1.0) + 0.05;
    for (let layer = 0; layer < 2; layer++) { const o = p.length / 3; for (let j = 0; j <= NY; j++) for (let i = 0; i <= NX; i++) { const u = i / NX * 2 - 1, f = j / NY, fall = f < 0.12 ? f / 0.12 : 1, drop = f < 0.12 ? 0.06 * fall * fall : 0.06 + Math.pow((f - 0.12) / 0.88, 1.12), z = FALL.z - 1.9 + fall * 2.1 + (1.7 + layer * 0.35) * Math.sqrt(Math.max(0, drop)) - 0.45 * u * u, w = W * (0.82 + 0.26 * drop) * (1 - layer * 0.12); p.push(FALL.x + u * w + 0.25 * Math.sin(f * 7 + i), top - (top - y0 + 0.2) * drop + 0.10 * (1 - u * u) * (1 - f), z + 0.22 * Math.sin(i * 1.7 + layer) * drop); t.push(u, f, layer, drop); if (i && j) { const k = o + j * (NX + 1) + i; q.push(k - NX - 2, k - 1, k - NX - 1, k - NX - 1, k - 1, k); } } }
    const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); fg.setAttribute('at', new THREE.Float32BufferAttribute(t, 4)); fg.setIndex(q);
    const sheet = new THREE.Mesh(fg, new THREE.ShaderMaterial({ uniforms: shared, ...BLEND, side: THREE.DoubleSide,
      vertexShader: 'attribute vec4 at; varying vec4 a; varying vec3 vW; void main(){ a=at; vW=position; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.0); }',
      fragmentShader: /* glsl */ `varying vec4 a; varying vec3 vW; uniform sampler2D uNoise; uniform float uTime,uFogDen; uniform vec3 uFogCol,uSunCol,uSunDir,uAmb;
void main(){
  float v=sqrt(a.w+0.02)*1.9-uTime*(0.62+0.10*a.z); vec4 n=texture2D(uNoise,vec2(a.x*0.17+a.z*0.37,v*0.16)), m=texture2D(uNoise,vec2(a.x*0.62+a.z*0.71,v*0.34+0.4)), t=texture2D(uNoise,vec2(a.x*0.09+a.z*0.2,v*0.05));
  float s=n.g*0.5+m.a*0.35+t.g*0.15, edge=1.0-smoothstep(0.62,1.0,abs(a.x)+(n.a-0.5)*0.5), torn=smoothstep(0.24+0.20*a.w,0.52+0.12*a.w,s+0.10*(1.0-a.w)), al=edge*mix(0.55+0.4*s,torn,smoothstep(0.05,0.5,a.w))*(a.z<0.5?0.95:0.62);
  vec3 V=normalize(cameraPosition-vW); float thru=pow(max(0.0,dot(-V,uSunDir)),2.0); vec3 light=uSunCol*(0.10+0.16*max(0.0,uSunDir.z*0.5+0.5)+0.22*thru)+uAmb*0.46; vec3 c=mix(vec3(0.34,0.47,0.46),vec3(0.95,0.98,0.97),smoothstep(0.32,0.62,s+0.25*a.w))*light;
  float dist=distance(cameraPosition,vW), fog=1.0-exp(-uFogDen*uFogDen*dist*dist); al*=smoothstep(0.0,0.06,a.y); gl_FragColor=vec4(mix(c,uFogCol,fog)*al,al);
}` })); sheet.renderOrder = 2; group.add(sheet); }
  // Spray hanging over the pool.
  { const N = 34, q = new THREE.PlaneGeometry(1, 1), sg = new THREE.InstancedBufferGeometry(); sg.index = q.index; sg.setAttribute('position', q.attributes.position); sg.instanceCount = N;
    const mist = new THREE.Mesh(sg, new THREE.ShaderMaterial({ uniforms: shared, ...BLEND,
      vertexShader: /* glsl */ `uniform float uTime; uniform vec3 uWind; varying vec2 u; varying float vT,vS; varying vec3 vW; float h1(float n){ return fract(sin(n*12.9898)*43758.5453); }
void main(){ float n=float(gl_InstanceID)*0.73+1.0, a=h1(n), b=h1(n+31.7), c=h1(n+77.1); vS=b; vT=fract(uTime*(0.16+0.10*b)+a); u=position.xy*2.0; vec3 p=vec3(${FALL.x.toFixed(2)}+(c*2.0-1.0)*${(FALL.wide * 1.15).toFixed(2)},${(level(FALL.z + 1) + 0.5).toFixed(2)}+vT*(1.6+2.8*a),${(FALL.z + 0.3).toFixed(2)}+vT*(1.5+4.5*b)); p.xz+=vec2(0.8,-0.6)*uWind.x*vT*2.0; float s=1.5+3.6*vT; vec3 X=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]), Y=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]); vW=p+(X*position.x+Y*position.y)*s; gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.0); }`,
      fragmentShader: `varying vec2 u; varying float vT,vS; varying vec3 vW; uniform sampler2D uNoise; uniform vec3 uSunCol,uAmb,uSunDir; void main(){ float r=length(u); if(r>1.0) discard; float n=texture2D(uNoise,u*0.07+vS*vec2(5.3,3.7)).g, a=0.17*smoothstep(1.0,0.1,r+(n-0.45)*1.7)*smoothstep(0.0,0.15,vT)*(1.0-vT)*smoothstep(${(level(FALL.z + 1) - 0.05).toFixed(2)},${(level(FALL.z + 1) + 0.9).toFixed(2)},vW.y); float g=pow(max(0.0,dot(normalize(vW-cameraPosition),uSunDir)),3.0); gl_FragColor=vec4((uSunCol*(0.10+0.35*g)+uAmb*0.45)*a,a); }` })); mist.frustumCulled = false; mist.renderOrder = 4; group.add(mist); }
  return group;
}
