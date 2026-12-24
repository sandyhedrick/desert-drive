import * as THREE from 'three';
import { FOG_DENSITY, shared, SKY_GLSL } from './shared';

function dome(ground: string, full: boolean) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), new THREE.ShaderMaterial({
    uniforms: shared, side: THREE.BackSide, depthWrite: false, depthTest: false,
    vertexShader: 'varying vec3 vD; void main(){ vD=position; gl_Position=(projectionMatrix*vec4(mat3(modelViewMatrix)*position,1.0)).xyww; }',
    fragmentShader: /* glsl */ `varying vec3 vD; uniform vec3 uAmb,uMoon,uMeteorTail; uniform vec4 uMeteor; uniform float uNight,uTime; ${SKY_GLSL}
float h3(vec3 p){ return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453); }
vec3 stars(vec3 d){ // one star at most in each small cell of the sky
  vec3 c=vec3(0.0); for(int k=0;k<2;k++){ float n=k==0?64.0:118.0; vec3 q=d*n, i=floor(q); float r=h3(i+float(k)*17.0); if(r>0.84){
    vec3 at=i+0.25+0.5*vec3(h3(i+3.1),h3(i+5.7),h3(i+9.3)); float b=pow((r-0.84)*6.25,5.0), s=length(q-at); b=(k==0?2.6:1.1)*(0.13+b)*(0.75+0.25*sin(uTime*(2.0+3.0*h3(i+1.7))+r*900.0));
    c+=b*smoothstep(k==0?0.13:0.20,0.0,s)*mix(vec3(1.0,0.82,0.64),vec3(0.72,0.84,1.0),h3(i+7.9)); } }
  float band=exp(-pow(dot(d,normalize(vec3(0.55,0.42,-0.72)))*3.2,2.0)); return c*(0.8+0.8*band)+vec3(0.020,0.022,0.032)*band; // a hint of the Milky Way
}
void main(){
  vec3 d=normalize(vD), c=skyColor(d);
${full ? `
  float m=dot(d,uMoon), clear=smoothstep(0.0,0.10,d.y); c+=stars(d)*uNight*clear*smoothstep(0.9997,0.996,m);
  c+=vec3(0.30,0.38,0.55)*uNight*(0.20*pow(max(m,0.0),24.0)+0.55*pow(max(m,0.0),700.0));
  if(m>0.9997){ vec3 u=normalize(cross(vec3(0.0,1.0,0.0),uMoon)), v=cross(uMoon,u); vec2 p=vec2(dot(d,u),dot(d,v))/0.024; float r=length(p), sea=0.5+0.5*sin(p.x*4.1+1.3*sin(p.y*3.7))*sin(p.y*4.6+1.1*sin(p.x*2.9+1.0)); // the moon, drawn a little larger than life
    c=mix(c,vec3(1.75,1.72,1.60)*(0.66+0.34*smoothstep(0.25,0.75,sea))*(1.0-0.25*r*r),smoothstep(1.0,0.94,r)*uNight); }
  if(uMeteor.w>0.0){ vec3 l=uMeteor.xyz-uMeteorTail; float k=clamp(dot(d-uMeteorTail,l)/max(dot(l,l),1e-6),0.0,1.0), q=length(d-normalize(uMeteorTail+l*k)); c+=vec3(0.85,0.93,1.0)*uMeteor.w*k*k*3.0*smoothstep(0.0021*(0.4+0.6*k),0.0,q); }
  float su=dot(d,uSolar); c+=uSkyG*3.4*smoothstep(0.99955,0.99975,su)*smoothstep(-0.012,0.004,d.y);` : ''}
  c=mix(c,${ground}*uAmb,smoothstep(0.02,-0.06,d.y)); gl_FragColor=vec4(c,1.0);
}`,
  }));
  m.frustumCulled = false; m.renderOrder = -10; return m;
}

export function buildSky(scene: THREE.Scene, renderer: THREE.WebGLRenderer) {
  scene.add(dome('vec3(0.74,0.70,0.62)', true));
  const fog = new THREE.FogExp2(0, FOG_DENSITY); scene.fog = fog;
  // Ambient light comes from the same sky, with warm light bounced up off the sand. It is redrawn as the light changes.
  const env = new THREE.Scene(); env.add(dome('vec3(0.46,0.32,0.19)', false));
  const gen = new THREE.PMREMGenerator(renderer); let map: THREE.WebGLRenderTarget | null = null, shown = new THREE.Color(-1, 0, 0), wait = 0;

  const sun = new THREE.DirectionalLight();
  sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.05; sun.shadow.radius = 1.6;
  scene.add(sun, sun.target);
  const right = new THREE.Vector3(), up = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), p = new THREE.Vector3(), dir = shared.uSunDir.value;
  /** Match the lamps, haze and ambient light to the clock. */
  const relight = (dt: number) => {
    // After sunset the sky alone would leave the ground almost black; lift it the way eyes do.
    const sky = (shared.uSkyH.value.g + shared.uSkyZ.value.g) / 1.19; scene.environmentIntensity = 0.74 * THREE.MathUtils.clamp(shared.uAmb.value.g / sky, 1, 1.7);
    const c = shared.uSunCol.value, k = Math.max(c.r, c.g, c.b, 1e-4); sun.color.setRGB(c.r / k, c.g / k, c.b / k); sun.intensity = k; fog.color.copy(shared.uFogCol.value);
    const a = shared.uSkyH.value, z = shared.uSkyZ.value, moved = (Math.abs(a.r - shown.r) + Math.abs(a.g - shown.g) + Math.abs(z.b - shown.b)) / (a.r + a.g + z.b); wait -= dt;
    if (moved > 0.02 && wait <= 0) { shown.setRGB(a.r, a.g, z.b); wait = 0.12; const old = map; map = gen.fromScene(env, 0, 0.1, 10); scene.environment = map.texture; old?.dispose(); }
  };
  relight(0); let half = 0;
  /** Shadow detail: a wider map is sharper and costs more. */
  const detail = (size: number) => { if (sun.shadow.mapSize.x === size) return; sun.shadow.mapSize.set(size, size); sun.shadow.map?.dispose(); sun.shadow.map = null; };
  /** Keep the shadow map centred on what the camera sees, moving in whole texels so edges do not shimmer. */
  const follow = (focus: THREE.Vector3, radius: number) => {
    right.crossVectors(Y, dir).normalize(); up.crossVectors(dir, right);
    const h = Math.max(40, Math.ceil(radius / 20) * 20);
    if (h !== half) { half = h; Object.assign(sun.shadow.camera, { left: -h, right: h, top: h, bottom: -h, near: 1, far: 500 }); sun.shadow.camera.updateProjectionMatrix(); }
    const t = (2 * h) / sun.shadow.mapSize.x, a = Math.round(focus.dot(right) / t) * t, b = Math.round(focus.dot(up) / t) * t, c = focus.dot(dir);
    p.set(0, 0, 0).addScaledVector(right, a).addScaledVector(up, b).addScaledVector(dir, c);
    sun.target.position.copy(p); sun.position.copy(p).addScaledVector(dir, 250); sun.target.updateMatrixWorld();
  };
  return { sun, follow, relight, detail };
}
