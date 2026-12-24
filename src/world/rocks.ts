import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { fbm, noise2, rng } from './noise';

/** One kind of rock as plain numbers. `corners` are its outermost points, enough to bump into. */
export interface RockShape { pos: Float32Array<ArrayBuffer>; nor: Float32Array<ArrayBuffer>; col: Float32Array<ArrayBuffer>; idx: Uint32Array<ArrayBuffer>; corners: Float32Array<ArrayBuffer> }
const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** The point lying furthest out in each of 400 directions spread evenly around the rock. */
function corners(p: Float32Array) {
  const N = 400, keep = new Set<number>();
  for (let k = 0; k < N; k++) {
    const y = 1 - (2 * k + 1) / N, c = Math.sqrt(1 - y * y), x = Math.cos(k * 2.399963) * c, z = Math.sin(k * 2.399963) * c; let best = -Infinity, at = 0;
    for (let i = 0; i < p.length; i += 3) { const d = p[i] * x + p[i + 1] * y + p[i + 2] * z; if (d > best) { best = d; at = i; } }
    keep.add(at);
  }
  return new Float32Array([...keep].flatMap((i) => [p[i], p[i + 1], p[i + 2]]));
}

/** Weathered sandstone: a sphere cut by random planes, layered, then roughened. Colour is baked into the vertices. */
function rock(seed: number, detail: number): RockShape {
  const r = rng(seed), g = mergeVertices(new THREE.IcosahedronGeometry(1, detail).deleteAttribute('uv').deleteAttribute('normal'));
  const planes = Array.from({ length: 15 }, () => {
    const a = r() * 6.283, y = r() * 1.7 - 0.7, c = Math.sqrt(Math.max(0, 1 - Math.min(1, y * y)));
    return { n: new THREE.Vector3(Math.cos(a) * c, y, Math.sin(a) * c).normalize(), d: 0.58 + r() * 0.27 };
  });
  const p = g.attributes.position as THREE.BufferAttribute, v = new THREE.Vector3(), o = seed * 3.7;
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    let len = 1; for (const pl of planes) { const k = v.dot(pl.n); if (k > 0.01) len = Math.min(len, pl.d / k); }
    const big = noise2(v.x * 1.4 + o, v.z * 1.4 + v.y + o), layer = noise2(v.y * 8 + o, v.x * 0.7 + v.z * 0.5);
    const fine = fbm(v.x * 5 + v.y * 3 + o, v.z * 5 - v.y * 4, 3);
    v.multiplyScalar(len * (1 + 0.10 * big + 0.05 * layer * (1 - Math.abs(v.y)) + 0.10 * fine)); v.y *= 0.8;
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  const n = g.attributes.normal, col = new Float32Array(p.count * 3), c = new THREE.Color(), t = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), band = 0.5 + 0.5 * noise2(y * 6 + o, (x + z) * 0.35), mott = 0.5 + 0.7 * fbm(x * 4 + o, z * 4 + y * 3, 3);
    c.setRGB(0.31, 0.185, 0.115).lerp(t.setRGB(0.50, 0.33, 0.20), band).lerp(t.setRGB(0.20, 0.14, 0.11), 0.45 * smooth(0.5, 0.85, mott));
    const dust = smooth(0.72, 0.95, n.getY(i)) * smooth(0.35, 0.65, mott); // blown sand settles on flat tops
    c.lerp(t.setRGB(0.66, 0.46, 0.28), 0.65 * dust).multiplyScalar(0.55 + 0.45 * smooth(-0.35, 0.25, y)); // darker near the ground
    c.toArray(col, i * 3);
  }
  const at = p.array as Float32Array<ArrayBuffer>; return { pos: at, nor: n.array as Float32Array<ArrayBuffer>, col, idx: new Uint32Array(g.index!.array), corners: corners(at) };
}
export const makeRocks = () => ({ rocks: [1, 2, 3, 4, 5].map((s) => rock(s, 22)), pebbles: [6, 7, 8].map((s) => rock(s, 3)) });
export type Rocks = ReturnType<typeof makeRocks>;
