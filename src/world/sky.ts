import * as THREE from 'three';
import { FOG_COLOR, FOG_DENSITY, shared, SKY_GLSL, SUN_COLOR, SUN_DIR, SUN_INTENSITY } from './shared';

function dome(groundColor: string) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), new THREE.ShaderMaterial({
    uniforms: { uSunDir: shared.uSunDir }, side: THREE.BackSide, depthWrite: false, depthTest: false,
    vertexShader: 'varying vec3 vD; void main(){ vD=position; gl_Position=(projectionMatrix*vec4(mat3(modelViewMatrix)*position,1.0)).xyww; }',
    fragmentShader: `varying vec3 vD; uniform vec3 uSunDir; ${SKY_GLSL}
void main(){ vec3 d=normalize(vD); vec3 c=skyColor(d,uSunDir); c=mix(c,${groundColor},smoothstep(0.02,-0.06,d.y)); gl_FragColor=vec4(c,1.0); }`,
  }));
  m.frustumCulled = false; m.renderOrder = -10; return m;
}

export function buildSky(scene: THREE.Scene, renderer: THREE.WebGLRenderer) {
  scene.add(dome('vec3(0.74,0.70,0.62)'));
  scene.fog = new THREE.FogExp2(FOG_COLOR, FOG_DENSITY);
  // Ambient light comes from the same sky, with warm light bounced up off the sand.
  const env = new THREE.Scene(); env.add(dome('vec3(0.46,0.32,0.19)'));
  const gen = new THREE.PMREMGenerator(renderer);
  scene.environment = gen.fromScene(env, 0, 0.1, 10).texture; scene.environmentIntensity = 0.74; gen.dispose();

  const sun = new THREE.DirectionalLight(SUN_COLOR, SUN_INTENSITY);
  sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.05; sun.shadow.radius = 1.6;
  scene.add(sun, sun.target);
  const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), SUN_DIR).normalize(), up = new THREE.Vector3().crossVectors(SUN_DIR, right), p = new THREE.Vector3();
  let half = 0;
  /** Keep the shadow map centred on what the camera sees, moving in whole texels so edges do not shimmer. */
  const follow = (focus: THREE.Vector3, radius: number) => {
    const h = Math.max(40, Math.ceil(radius / 20) * 20);
    if (h !== half) { half = h; Object.assign(sun.shadow.camera, { left: -h, right: h, top: h, bottom: -h, near: 1, far: 500 }); sun.shadow.camera.updateProjectionMatrix(); }
    const t = (2 * h) / 4096, a = Math.round(focus.dot(right) / t) * t, b = Math.round(focus.dot(up) / t) * t, c = focus.dot(SUN_DIR);
    p.set(0, 0, 0).addScaledVector(right, a).addScaledVector(up, b).addScaledVector(SUN_DIR, c);
    sun.target.position.copy(p); sun.position.copy(p).addScaledVector(SUN_DIR, 250); sun.target.updateMatrixWorld();
  };
  return { sun, follow };
}
