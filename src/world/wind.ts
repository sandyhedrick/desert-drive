import * as THREE from 'three';
import { noise2 } from './noise';
import { FOG_DENSITY, LAMP_GLSL, shared, WIND_GLSL } from './shared';
import { shoreZ } from './surf';
import { FOREST, SNOW } from './place';
import { SIZE, WIND, X0, Z0 } from './terrain';

const SPEED = 15, along = (p: THREE.Vector3) => p.x * WIND.x + p.z * WIND.y;
const ss = THREE.MathUtils.smoothstep;

/** One source of truth for the air: gusts all the time, and a wall of blown sand that rolls through now and then. */
export class Wind {
  gust = 0.4; /** 0-1, how deep in the storm the car is */ inStorm = 0; mesh: THREE.InstancedMesh;
  private t = 0; private next = SNOW || FOREST ? 170 : 50; private on = false; private from = 0;
  constructor(private scene: THREE.Scene) {
    // Stacked sheets that hug the ground. Seen from above, their drifting noise adds up to a rolling volume.
    const LAYERS = 12, g = new THREE.PlaneGeometry(240, 240, 160, 160).rotateX(-Math.PI / 2);
    const mat = new THREE.ShaderMaterial({
      uniforms: shared, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: /* glsl */ `uniform sampler2D uHeight; varying vec3 vP; varying float vL; varying vec2 vC;
void main(){
  vL=float(gl_InstanceID)/${(LAYERS - 1).toFixed(1)}; vec2 p=position.xz+modelMatrix[3].xz; vC=position.xz/120.0;
  float h=max(textureLod(uHeight,(p-vec2(${X0.toFixed(1)},${Z0.toFixed(1)})+0.5)/${(SIZE + 1).toFixed(1)},0.0).r,0.0);
  vP=vec3(p.x,h+0.8+pow(vL,1.5)*10.0,p.y); gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.0);
}`,
      fragmentShader: /* glsl */ `uniform sampler2D uNoise; uniform float uTime; uniform vec3 uSunCol,uAmb; ${LAMP_GLSL} varying vec3 vP; varying float vL; varying vec2 vC;
${WIND_GLSL}
void main(){
  vec2 q=vec2(dot(vP.xz,vec2(0.8,-0.6)),dot(vP.xz,vec2(0.6,0.8)));
  float slow=1.0+vL*0.35; // the top of the cloud outruns the ground
  vec4 a=texture2D(uNoise,vec2(q.x*0.0036-uTime*0.050*slow+vL*0.05,q.y*0.0052+vL*0.06));
  vec4 b=texture2D(uNoise,vec2(q.x*0.0105-uTime*0.150*slow,q.y*0.0150+vL*0.11)+(a.ra-0.5)*0.10);
  vec4 c=texture2D(uNoise,vec2(q.x*0.034-uTime*0.50,q.y*0.050+vL*0.2)+(b.rg-0.5)*0.12);
  float band=stormBand(vP.xz,(a.r-0.5)*46.0+(b.g-0.5)*16.0);
  float n=a.g*0.42+b.g*0.38+c.a*0.20, d=smoothstep(0.41+vL*0.16,0.62+vL*0.16,n);
  // Between storms, gusts still lift a thin veil just above the ground.
  float veil=(1.0-smoothstep(0.0,0.3,vL))*smoothstep(0.45,0.95,uWind.x)*smoothstep(0.52,0.72,b.a*0.6+a.g*0.4)*0.30;
  // Thinner close to the car, so it can always be seen and driven.
  float near=${SNOW ? 'mix(0.05,1.0,smoothstep(0.03,0.20,length(vC)))' : 'mix(0.42,1.0,smoothstep(0.06,0.26,length(vC)))'};
  float al=(d*band*(0.24-0.09*vL)*near+veil*c.g)*(1.0-smoothstep(0.72,1.0,length(vC)));
  if(al<0.004) discard;
  float lit=0.42+0.62*vL+1.10*(b.g-0.45)+0.50*(c.a-0.5); // hollows in the cloud are shaded, its tops catch the sun
  vec3 col=${SNOW ? 'vec3(0.90,0.94,1.0)' : 'vec3(0.96,0.735,0.50)'}*(uSunCol*0.27*max(lit,0.12)+vec3(0.17,0.19,0.22)*uAmb+lampLight(vP)*0.7*max(lit,0.3));
  gl_FragColor=vec4(col*al,al);
}`,
    });
    this.mesh = new THREE.InstancedMesh(g, mat, LAYERS); this.mesh.frustumCulled = false; this.mesh.renderOrder = 6;
    for (let i = 0; i < LAYERS; i++) this.mesh.setMatrixAt(i, new THREE.Matrix4());
    scene.add(this.mesh);
  }
  /** Start a storm just upwind of the car. */
  storm(at: THREE.Vector3) { if (this.on) return; this.on = true; this.from = along(at) - 125; shared.uWind.value.y = this.from; }
  update(dt: number, at: THREE.Vector3) {
    this.t += dt; const w = shared.uWind.value, base = 0.39 + 0.58 * noise2(this.t * 0.16, 3.3) + 0.3 * noise2(this.t * 0.55, 8.1);
    if (!this.on && (this.next -= dt) < 0) this.storm(at);
    if (this.on) {
      w.y += SPEED * dt; const gone = w.y - this.from;
      w.z = ss(gone, 0, 45) * (1 - ss(gone, 330, 400));
      if (gone > 400) { this.on = false; w.z = 0; this.next = (SNOW || FOREST ? 240 : 130) + Math.random() * 80; }
    }
    const d = along(at) - w.y, sea = 1 - 0.8 * ss(at.z - shoreZ(at.x), -20, 25);
    const target = w.z * ss(-d, -42, -10) * (1 - ss(-d, 30, 95)) * sea; this.inStorm = THREE.MathUtils.damp(this.inStorm, target, 2, dt);
    this.gust = Math.min(1, Math.max(0.05, base) + 0.7 * this.inStorm); w.x = this.gust;
    const den = FOG_DENSITY + 0.0075 * this.inStorm; shared.uFogDen.value = den; (this.scene.fog as THREE.FogExp2).density = den;
    this.mesh.position.set(Math.round(at.x / 3) * 3, 0, Math.round(at.z / 3) * 3); this.mesh.visible = !FOREST && w.z > 0.01 || !FOREST && this.gust > 0.45;
  }
}
