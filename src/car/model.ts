import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { CarSpec } from './cars';
import { shared } from '../world/shared';
import { FOREST, SNOW } from '../world/place';


const RED = new THREE.Color(0.40, 0.035, 0.018), CREAM = new THREE.Color(0.66, 0.58, 0.44);

/** Sand clings to the lower body and settles on flat tops; the roof is painted cream. */
function weather(m: THREE.MeshStandardMaterial, dust: number, twoTone = false) {
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uNoise = shared.uNoise; sh.uniforms.uShow = shared.uShow; if (FOREST) sh.uniforms.uMud = shared.uMud; sh.uniforms.uRoof = { value: CREAM };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vO,vON;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvO=position; vON=normal;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vO,vON; uniform sampler2D uNoise; uniform vec3 uRoof,uShow; float gDust;' + (FOREST ? 'uniform float uMud;' : ''))
      .replace('#include <color_fragment>', `#include <color_fragment>
${twoTone ? 'diffuseColor.rgb=mix(diffuseColor.rgb,uRoof,smoothstep(1.045,1.055,vO.y));' : ''}
float dn=texture2D(uNoise,vO.zy*0.16+vO.x*0.05).g*0.6+texture2D(uNoise,(vO.xz+vec2(vO.y,-vO.y)*0.8)*0.45).a*0.4;
gDust=${dust.toFixed(2)}*clamp(smoothstep(0.55,-0.35,vO.y+(dn-0.5)*0.7)*0.85+0.22*smoothstep(0.6,1.0,vON.y)*smoothstep(0.35,0.65,dn),0.0,1.0);
${FOREST ? 'float mk=texture2D(uNoise,vO.zy*0.62+vO.x*0.2).a*0.55+dn*0.45; gDust=uMud*${dust}*smoothstep(0.02,0.14,mk-0.36-0.52*smoothstep(-0.45,1.0,vO.y)+0.30*uMud);'.replace('${dust}', dust.toFixed(2)) : ''}diffuseColor.rgb=mix(diffuseColor.rgb,${SNOW ? 'vec3(0.74,0.79,0.86)' : FOREST ? 'vec3(0.105,0.068,0.040)' : 'vec3(0.56,0.40,0.25)'},gDust);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,0.95,gDust);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor*=1.0-gDust;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=diffuseColor.rgb*uShow*(0.12+pow(max(dot(normal,normalize(vec3(-0.45,0.62,0.65))),0.0),1.5));');
  };
  m.customProgramCacheKey = () => `dust${dust}${twoTone}`;
}

/** What each car is made of. `dust` is how much sand clings to it. tools/pack-car.mjs sorts a model's parts into the plain names; the Patrol keeps its own. */
type Finish = { color?: [number, number, number]; metal?: number; rough?: number; dust?: number; clear?: number; glow?: [number, number, number] };
const PLAIN: Record<string, Finish> = {
  paint: { metal: 0.25, rough: 0.2, dust: 1 }, gloss: { color: [0.012, 0.012, 0.013], metal: 0.1, rough: 0.14, dust: 0.4 }, trim: { color: [0.018, 0.018, 0.019], metal: 0, rough: 0.72, dust: 0.8 }, metal: { color: [0.30, 0.30, 0.31], metal: 0.9, rough: 0.38, dust: 0.6 },
  mirror: { color: [0.75, 0.75, 0.76], metal: 1, rough: 0.12 }, lamp: { color: [0.62, 0.62, 0.64], metal: 0.55, rough: 0.22, glow: [1, 0.92, 0.78] }, clear: { color: [0.03, 0.03, 0.03], rough: 0.04, clear: 0.22 }, glass: { color: [0.004, 0.005, 0.006], rough: 0.06, clear: 0.82 },
  back: { color: [0.20, 0.006, 0.006], rough: 0.18 }, amber: { color: [0.45, 0.16, 0.02], rough: 0.25 }, inside: { color: [0.022, 0.021, 0.020], rough: 0.85 }, tyre: { color: [0.020, 0.020, 0.021], rough: 0.88, dust: 1 }, rim: { metal: 0.85, rough: 0.3, dust: 0.7 }, lip: { color: [0.10, 0.10, 0.10], metal: 0.9, rough: 0.25, dust: 0.6 },
  disc: { color: [0.32, 0.31, 0.30], metal: 0.9, rough: 0.4 }, caliper: { color: [0.45, 0.02, 0.015], metal: 0.1, rough: 0.4 },
};
function finish(m: THREE.MeshStandardMaterial, spec: CarSpec) {
  if (spec.id === 'patrol') {
    if (m.name === 'primary') { m.color.copy(RED); m.metalness = 0.1; m.roughness = 0.3; weather(m, 0.75, true); }
    else if (m.name === 'glass') { m.color.set(0x0b1012); m.opacity = 0.78; m.roughness = 0.06; m.depthWrite = true; } // writes depth, or dust behind the car shows through it
    else if (m.name === 'negru') { m.color.setRGB(0.016, 0.016, 0.017); m.roughness = 0.75; weather(m, 0.6); }
    else if (/^(rims|chrome|front)/.test(m.name)) { m.roughness = Math.max(m.roughness, 0.22); weather(m, 0.5); }
    else m.roughness = Math.max(m.roughness, 0.2);
    return;
  }
  const f = PLAIN[m.name] ?? PLAIN.trim, c = (m.name === 'paint' ? spec.paint : m.name === 'rim' ? spec.rim : f.color) ?? [0.1, 0.1, 0.1];
  m.color.setRGB(...c); m.metalness = f.metal ?? 0; m.roughness = f.rough ?? 0.5; if (m.name === 'paint' && spec.coat) [m.metalness, m.roughness] = spec.coat; if (f.glow) { m.emissive.setRGB(...f.glow); m.emissiveIntensity = 0; } if (f.clear) { m.transparent = true; m.opacity = f.clear; m.depthWrite = m.name === 'glass'; } if (f.dust) weather(m, f.dust * (spec.dust ?? 0.6));
}

/** One car, ready to drive: wheels come separately, in the order front left, front right, rear left, rear right. Brakes are `still`: they steer but do not roll. */
export interface Look { spec: CarSpec; car: THREE.Group; wheels: THREE.Group[]; still: (THREE.Group | null)[] }
const ready = new Map<string, Promise<Look>>();
export const loadCar = (spec: CarSpec) => { let p = ready.get(spec.id); if (!p) { p = build(spec); p.catch(() => ready.delete(spec.id)); ready.set(spec.id, p); } return p; };

const CORNERS = ['FL', 'FR', 'RL', 'RR'];
type Parts = Map<THREE.MeshStandardMaterial, THREE.BufferGeometry[]>;
async function build(spec: CarSpec): Promise<Look> {
  const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(spec.url), root = gltf.scene;
  root.scale.setScalar(spec.scale); root.updateMatrixWorld(true);
  const body: Parts = new Map(), corner: Record<string, Parts> = {}; for (const k of CORNERS) { corner[k] = new Map(); corner[k + '_still'] = new Map(); }
  root.traverse((o) => {
    const mesh = o as THREE.Mesh; if (!mesh.isMesh) return;
    const mat = mesh.material as THREE.MeshStandardMaterial, g = mesh.geometry.clone();
    for (const [k, a] of Object.entries(g.attributes)) { // the file stores small whole numbers; unpack them before moving anything
      if (!['position', 'normal', 'uv'].includes(k)) { g.deleteAttribute(k); continue; }
      const n = a.itemSize, f = new Float32Array(a.count * n); for (let i = 0; i < a.count; i++) for (let c = 0; c < n; c++) f[i * n + c] = a.getComponent(i, c); g.setAttribute(k, new THREE.BufferAttribute(f, n));
    }
    g.applyMatrix4(mesh.matrixWorld);
    let into = body; for (let p: THREE.Object3D | null = mesh; p; p = p.parent) if (corner[p.name]) into = corner[p.name];
    (into.get(mat) ?? into.set(mat, []).get(mat)!).push(g);
  });
  for (const m of new Set([body, ...Object.values(corner)].flatMap((p) => [...p.keys()]))) finish(m, spec);
  const make = (parts: Parts, dx = 0, dy = 0, dz = 0) => {
    const g = new THREE.Group();
    for (const [mat, geos] of parts) { const m = new THREE.Mesh(mergeGeometries(geos)!.translate(dx, dy, dz), mat); m.castShadow = !/^(clear|inside)$/.test(mat.name) && (mat.name !== 'glass' || spec.id !== 'patrol'); m.receiveShadow = true; g.add(m); }
    return g;
  };
  const still: Look['still'] = [], wheels = CORNERS.map((k, i) => {
    const b = new THREE.Box3(); for (const g of [...corner[k].values()].flat()) { g.computeBoundingBox(); b.union(g.boundingBox!); }
    const c = b.getCenter(new THREE.Vector3()), w = make(corner[k], -c.x, -c.y, -c.z), s = corner[k + '_still']; w.rotation.order = 'YXZ';
    still[i] = s.size ? make(s, -c.x, -c.y, -c.z) : null; if (still[i]) w.add(still[i]!); return w;
  });
  return { spec, car: make(body, 0, spec.lift, 0), wheels, still };
}
