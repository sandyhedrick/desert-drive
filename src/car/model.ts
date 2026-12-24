import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { shared } from '../world/shared';

/** Model units to metres: gives the short-wheelbase Patrol its real 4.2 m length. */
const SCALE = 1.12;
/** Measured from the model's own wheels, so the physics touches the ground exactly where the tyres do. */
export const WHEEL = { radius: 0.414, width: 0.27, x: 0.874, front: 1.378, rear: -1.075, y: -0.12 };
/** Lifts the body so its arches sit over the wheels at normal ride height. */
const BODY_Y = 0.12;

const RED = new THREE.Color(0.40, 0.035, 0.018), CREAM = new THREE.Color(0.66, 0.58, 0.44);

/** Sand clings to the lower body and settles on flat tops; the roof is painted cream. */
function weather(m: THREE.MeshStandardMaterial, dust: number, twoTone = false) {
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uNoise = shared.uNoise; sh.uniforms.uShow = shared.uShow; sh.uniforms.uRoof = { value: CREAM };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vO,vON;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvO=position; vON=normal;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vO,vON; uniform sampler2D uNoise; uniform vec3 uRoof,uShow; float gDust;')
      .replace('#include <color_fragment>', `#include <color_fragment>
${twoTone ? 'diffuseColor.rgb=mix(diffuseColor.rgb,uRoof,smoothstep(1.045,1.055,vO.y));' : ''}
float dn=texture2D(uNoise,vO.zy*0.16+vO.x*0.05).g*0.6+texture2D(uNoise,(vO.xz+vec2(vO.y,-vO.y)*0.8)*0.45).a*0.4;
gDust=${dust.toFixed(2)}*clamp(smoothstep(0.55,-0.35,vO.y+(dn-0.5)*0.7)*0.85+0.22*smoothstep(0.6,1.0,vON.y)*smoothstep(0.35,0.65,dn),0.0,1.0);
diffuseColor.rgb=mix(diffuseColor.rgb,vec3(0.56,0.40,0.25),gDust);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,0.95,gDust);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor*=1.0-gDust;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=diffuseColor.rgb*uShow*(0.12+pow(max(dot(normal,normalize(vec3(-0.45,0.62,0.65))),0.0),1.5));');
  };
  m.customProgramCacheKey = () => `dust${dust}${twoTone}`;
}

/**
 * Nissan Patrol Y60 by シRuletăシ (sketchfab.com/romanian_guy_0069), CC BY 4.0. Repainted and dusted here.
 * Origin at the chassis centre, +z forward. Wheels come back separately: front left, front right, rear left, rear right.
 */
export async function buildCar() {
  const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(`${import.meta.env.BASE_URL}models/car.glb`), root = gltf.scene;
  root.scale.setScalar(SCALE); root.updateMatrixWorld(true);
  const body = new Map<THREE.MeshStandardMaterial, THREE.BufferGeometry[]>(), corner: Record<string, Map<THREE.MeshStandardMaterial, THREE.BufferGeometry[]>> = { FL: new Map(), FR: new Map(), RL: new Map(), RR: new Map() };
  root.traverse((o) => {
    const mesh = o as THREE.Mesh; if (!mesh.isMesh) return;
    const mat = mesh.material as THREE.MeshStandardMaterial;     const g = mesh.geometry.clone();
    for (const [k, a] of Object.entries(g.attributes)) { // the file stores small whole numbers; unpack them before moving anything
      if (!['position', 'normal', 'uv'].includes(k)) { g.deleteAttribute(k); continue; }
      const n = a.itemSize, f = new Float32Array(a.count * n); for (let i = 0; i < a.count; i++) for (let c = 0; c < n; c++) f[i * n + c] = a.getComponent(i, c); g.setAttribute(k, new THREE.BufferAttribute(f, n));
    }
    g.applyMatrix4(mesh.matrixWorld);
    let into = body; for (let p: THREE.Object3D | null = mesh; p; p = p.parent) if (corner[p.name]) into = corner[p.name];
    (into.get(mat) ?? into.set(mat, []).get(mat)!).push(g);
  });
  const mats = [...new Set([body, ...Object.values(corner)].flatMap((m) => [...m.keys()]))];
  for (const m of mats) {
    m.envMapIntensity = 1.4;
    if (m.name === 'primary') { m.color.copy(RED); m.metalness = 0.1; m.roughness = 0.3; weather(m, 0.75, true); }
    else if (m.name === 'glass') { m.color.set(0x0b1012); m.opacity = 0.78; m.roughness = 0.06; m.depthWrite = true; m.envMapIntensity = 2.2; } // writes depth, or dust behind the car shows through it
    else if (m.name === 'negru') { m.color.setRGB(0.016, 0.016, 0.017); m.roughness = 0.75; weather(m, 0.6); }
    else if (/^(rims|chrome|front)/.test(m.name)) { m.roughness = Math.max(m.roughness, 0.22); weather(m, 0.5); }
    else m.roughness = Math.max(m.roughness, 0.2);
  }
  const build = (parts: Map<THREE.MeshStandardMaterial, THREE.BufferGeometry[]>, dx = 0, dy = 0, dz = 0) => {
    const g = new THREE.Group();
    for (const [mat, geos] of parts) { const m = new THREE.Mesh(mergeGeometries(geos)!.translate(dx, dy, dz), mat); m.castShadow = mat.name !== 'glass'; m.receiveShadow = true; g.add(m); }
    return g;
  };
  const car = build(body, 0, BODY_Y, 0);
  const wheels = ['FL', 'FR', 'RL', 'RR'].map((k) => {
    const b = new THREE.Box3(); for (const g of [...corner[k].values()].flat()) { g.computeBoundingBox(); b.union(g.boundingBox!); }
    const c = b.getCenter(new THREE.Vector3()), w = build(corner[k], -c.x, -c.y, -c.z); w.rotation.order = 'YXZ'; return w;
  });
  return { car, wheels };
}
