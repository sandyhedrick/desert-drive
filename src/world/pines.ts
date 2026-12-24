import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { SIZE, X0, Z0 } from './land';
import { noise2, rng } from './noise';
import { shared } from './shared';
import { CABIN, fromLine, lake, road, snowParts, track } from './snowland';
import { groundAt } from './terrain';

/** Trees nearer than this are drawn with every branch, the others in a simpler shape. */
const NEAR = { value: 85 }, TALL = 11, KINDS = 4;

/** A spruce weighed down with snow: whorls of drooping boughs, each a bent plate that the shader cuts into needles. */
function pine(seed: number, full: boolean) {
  const r = rng(seed * 97 + 5), P: number[] = [], N: number[] = [], U: number[] = [], K: number[] = [], I: number[] = [];
  const whorls = full ? 24 : 8, segs = full ? 5 : 1, girth = 2.15 + r() * 0.5, lean = r() * 6.283, v = new THREE.Vector3();
  for (let w = 0; w < whorls; w++) {
    const t = w / (whorls - 1), y0 = TALL * ((full ? 0.085 : 0.15) + (full ? 0.885 : 0.83) * Math.pow(t, 0.92)), reach = girth * (full ? 1 : 1.12) * (Math.pow(1 - t, 0.80) * (0.86 + 0.14 * Math.sin(w * 2.3)) + 0.055), n = full ? Math.round(9 - 4 * t) : 6;
    for (let b = 0; b < n; b++) {
      const a = (b + (w % 2) * 0.5 + (r() - 0.5) * 0.55) / n * 6.283 + w * 0.37, L = reach * (0.80 + r() * 0.38) * (1 + 0.10 * Math.cos(a - lean)), W = L * (full ? 0.30 + 0.07 * r() : 0.80) + 0.06, up = (full ? 0.42 * t - 0.12 : 0.25 * t - 0.42) + (r() - 0.5) * 0.12, sag = (full ? 0.62 - 0.30 * t : 0.95 - 0.2 * t) * (0.8 + 0.4 * r());
      const c = Math.cos(a), s = Math.sin(a), y = y0 + (r() - 0.5) * 0.22, start = P.length / 3, id = r();
      for (let i = 0; i <= segs; i++) {
        const f = i / segs, wide = full ? W * Math.pow(Math.sin(Math.PI * Math.min(1, 0.10 + 0.84 * f)), 0.7) : i ? W * 0.66 : W * 0.22, d = L * f, h = up * d - sag * d * d / L * (0.55 + 0.75 * f) + 0.10 * L * f * f * f; // droops, then lifts a little at the tip
        for (const e of [-1, 0, 1]) {
          v.set(c * d - s * e * wide, y + h - (e ? wide * 0.42 : 0), s * d + c * e * wide); P.push(v.x, v.y, v.z);
          const o = 0.62, nx = c * o + -s * e * 0.40, nz = s * o + c * e * 0.40; N.push(nx, 0.95, nz); U.push(e * wide, d); K.push(f, id, L, wide);
        }
        if (i) { const q = start + i * 3; for (const k of [0, 1]) I.push(q - 3 + k, q - 2 + k, q + k, q + k, q - 2 + k, q + 1 + k); }
      }
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('bough', new THREE.Float32BufferAttribute(K, 4)); g.setIndex(I);
  const stem = new THREE.CylinderGeometry(0.02, full ? 0.21 : 0.12, TALL * 1.02, full ? 9 : 4, full ? 6 : 1, true).translate(0, TALL * 0.5, 0), n = stem.attributes.position.count; stem.setAttribute('bough', new THREE.BufferAttribute(new Float32Array(n * 4).fill(-1), 4));
  return mergeGeometries([g, stem])!;
}

const at = { value: new THREE.Vector2(1e6, 1e6) };
/** Where one shape hands over to the other. The same test is used for picture and shadow. */
const HAND = (near: boolean) => /* glsl */ `vec2 treeAt=vec2(instanceMatrix[3][0],instanceMatrix[3][2]); ${near ? '' : `if(distance(treeAt,uTreeAt)<uTreeNear) transformed*=0.0;`}
float bendK=transformed.y*transformed.y*0.0011*(0.25+uWind.x); transformed.xz+=vec2(0.8,-0.6)*bendK*(1.0+0.7*sin(uTime*1.3+treeAt.x*0.4+treeAt.y*0.3)); ${near ? 'if(bough.x>0.0) transformed.y+=0.030*bough.x*bough.z*(0.2+uWind.x)*sin(uTime*2.3+bough.y*40.0+treeAt.x);' : ''}`;
function needles(near: boolean) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.92, side: THREE.DoubleSide, alphaTest: 0.5, alphaToCoverage: true });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uNoise: shared.uNoise, uTime: shared.uTime, uWind: shared.uWind, uTreeAt: at, uTreeNear: NEAR });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 bough; varying vec4 vB; varying vec2 vU; varying vec3 vT; uniform float uTime; uniform vec3 uWind; uniform vec2 uTreeAt; uniform float uTreeNear;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvB=bough; vU=uv; vT=vec3(instanceMatrix[3][0]*0.37+instanceMatrix[3][2]*0.61,position.y/${TALL.toFixed(1)},0.0); ${HAND(near)}`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vB; varying vec2 vU; varying vec3 vT; uniform sampler2D uNoise;')
      .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
{ float seed=vB.y*7.0+vT.x; vec4 n=texture2D(uNoise,vU*0.23+vec2(seed,seed*0.7)), fine=texture2D(uNoise,vU*1.1+vec2(seed*0.3,seed));
  if(vB.x<0.0){ diffuseColor.rgb=mix(vec3(0.085,0.062,0.048),vec3(0.70,0.75,0.82),smoothstep(0.52,0.62,texture2D(uNoise,vU*vec2(0.6,0.9)+vT.x).g)*0.8); }
  else {
    float side=abs(vU.x)/max(vB.w,0.01), px=fwidth(vU.y)+fwidth(vU.x), blur=smoothstep(0.03,0.16,px);
    // Twigs grow forwards from the bough on both sides; needles make each of them a ragged comb.
    float q=(vU.y-abs(vU.x)*0.95)/0.135, row=floor(q), tw=abs(fract(q)-0.5), len=0.72+0.28*fract(sin(row*12.99+seed*40.0)*4375.5);
    float comb=0.40-0.24*smoothstep(0.35,1.0,side/len)+(fine.a-0.5)*0.55, twig=(comb-tw)*3.0, a=max(twig,1.0-side*9.0); a=min(a,(len-side)*7.0);
    a=mix(a,(0.92-side)*4.0+(n.g-0.45)*2.6,blur);
    // Snow lies in cushions along the top and bridges the gaps between twigs.
    float lump=n.g*0.62+fine.g*0.38, load=(0.60-0.75*side*side)+(lump-0.47)*2.1+0.18*vT.y-0.25*smoothstep(0.75,1.0,vB.x), snowy=smoothstep(0.02,0.24,load);
    if(!gl_FrontFacing) snowy*=0.10; else a=max(a,load*3.0+0.25);
    diffuseColor.a=clamp(a+0.5,0.0,1.0);
    vec3 green=mix(vec3(0.020,0.040,0.028),vec3(0.052,0.088,0.050),fine.g*0.6+0.4*vB.x);
    diffuseColor.rgb*=mix(green,vec3(0.80,0.86,0.94)*mix(1.0,0.86,blur)*(0.90+0.16*fine.a),snowy);
    diffuseColor.rgb*=(gl_FrontFacing?mix(0.42,1.0,smoothstep(0.05,0.62,vB.x)):0.55)*mix(0.72,1.0,smoothstep(0.0,0.35,vT.y)); } }`)
      // Boughs are lit by the way they lie, from both sides, so that the tree reads as one soft shape.
      .replace('#include <normal_fragment_begin>', 'vec3 normal=normalize(vNormal); vec3 nonPerturbedNormal=normal;');
  };
  return m;
}

export class Pines {
  group = new THREE.Group(); /** for the car to run into */ trunks: { x: number; y: number; z: number }[] = [];
  private all: { x: number; z: number; k: number; m: THREE.Matrix4 }[] = []; private near: THREE.InstancedMesh[]; private last = new THREE.Vector2(1e6, 1e6); private far: THREE.InstancedMesh[] = [];
  constructor() {
    const r = rng(77), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), part = new Float32Array(5), grid = new Map<string, number[][]>(), high = (x: number, z: number) => { snowParts(x, z, part, 0); return part[0]; };
    const add = (x: number, z: number, s: number) => {
      const inside = x > X0 + 2 && x < X0 + SIZE - 2 && z > Z0 + 2 && z < Z0 + SIZE - 2, y = inside ? groundAt(x, z) : high(x, z), cell = `${Math.floor(x / 6)}|${Math.floor(z / 6)}`;
      (grid.get(cell) ?? grid.set(cell, []).get(cell)!).push([x, z, s]);
      this.all.push({ x, z, k: Math.floor(r() * KINDS), m: new THREE.Matrix4().compose(new THREE.Vector3(x, y - 0.25, z), Q.setFromAxisAngle(UP, r() * 6.283), new THREE.Vector3(s * (0.88 + r() * 0.24), s, s * (0.88 + r() * 0.24))) });
      if (inside && s > 0.3) this.trunks.push({ x, y, z });
    };
    const crowded = (x: number, z: number, s: number) => { const i = Math.floor(x / 6), j = Math.floor(z / 6); for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (const q of grid.get(`${i + a}|${j + b}`) ?? []) if (Math.hypot(q[0] - x, q[1] - z) < 1.3 + 1.7 * Math.min(s, q[2])) return true; return false; };
    // A few chosen ones frame the cabin.
    for (const [x, z, s] of [[-13, 12, 1.35], [-8.5, 17.5, 1.05], [-15.5, 4.5, 1.1], [-6, 8, 1.25], [-9.5, 1, 0.8], [-2, 21, 0.75], [-20.5, 1.5, 0.62], [-45.5, 20.5, 0.70], [-49, 24.5, 0.42], [0, 14, 1.15], [3.5, 25, 1.1], [-3, 28.5, 0.45]]) add(x, z, s);
    const wood = (x: number, z: number) => noise2(x * 0.0085 + 3, z * 0.0085) + 0.42 * noise2(x * 0.027, z * 0.027 + 8);
    for (let i = 0; i < 60000 && this.all.length < 4600; i++) {
      const far = 28 + Math.sqrt(r()) * 560, a = r() * 6.283, x = Math.cos(a) * far, z = -150 + Math.sin(a) * far, edge = THREE.MathUtils.smoothstep(far + 60 * noise2(x * 0.013 + 40, z * 0.013), 175, 285);
      if (wood(x, z) < 0.32 - 0.25 * edge + 0.20 * r() + 0.25 * Math.max(0, (far - 380) / 200)) continue;
      if ((x > -82 && x < 6 && z > -2 && z < 80) || lake(x, z) < 3 || Math.abs(road(x, z)) < 13 || track(x, z) < 6 || fromLine(x, z) < 11) continue; // the view from the start stays open
      const s = (0.55 + 0.75 * Math.pow(r(), 0.8)) * (r() < 0.16 ? 0.45 : 1); if (crowded(x, z, s)) continue;
      const h = high(x, z); if (h > 92 + 30 * noise2(x * 0.02, z * 0.02) || Math.hypot(high(x + 3, z) - h, high(x, z + 3) - h) > 2.6) continue;
      add(x, z, s * (1 - 0.35 * Math.max(0, h - 60) / 50));
    }
    const mat = needles(true), deep = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
    this.near = Array.from({ length: KINDS }, (_, k) => { const m = new THREE.InstancedMesh(pine(k + 1, true), mat, 260); m.castShadow = m.receiveShadow = true; m.customDepthMaterial = deep; m.frustumCulled = false; m.count = 0; this.group.add(m); return m; });
    // Everything further off, in blocks so that those out of sight are skipped.
    const blocks = new Map<string, THREE.Matrix4[]>(), plain = needles(false); for (const t of this.all) { const k = `${Math.floor(t.x / 130)}|${Math.floor(t.z / 130)}|${t.k % 2}`; (blocks.get(k) ?? blocks.set(k, []).get(k)!).push(t.m); }
    const simple = [pine(11, false), pine(12, false)];
    for (const [k, list] of blocks) { const m = new THREE.InstancedMesh(simple[Number(k.split('|')[2])], plain, list.length); list.forEach((q, i) => m.setMatrixAt(i, q)); m.computeBoundingSphere(); m.receiveShadow = true; this.far.push(m); this.group.add(m); }
    this.update(CABIN.x, CABIN.z);
  }
  density(k: number, shadows: boolean) { NEAR.value = 85 * (0.45 + 0.55 * k); for (const m of this.near) m.castShadow = shadows; const { x, y } = this.last; this.last.set(1e6, 1e6); this.update(x, y); }
  /** Pick the trees that deserve every branch. */
  update(x: number, z: number) {
    if (Math.hypot(x - this.last.x, z - this.last.y) < 5) return; this.last.set(x, z); at.value.set(x, z);
    const n = new Array<number>(KINDS).fill(0); for (const t of this.all) if (Math.hypot(t.x - x, t.z - z) < NEAR.value && n[t.k] < 260) this.near[t.k].setMatrixAt(n[t.k]++, t.m);
    this.near.forEach((m, k) => { m.count = n[k]; m.instanceMatrix.needsUpdate = true; });
  }
}
