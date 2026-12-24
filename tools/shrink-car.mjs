/**
 * Makes public/models/car.glb from the downloaded Patrol model:  node tools/shrink-car.mjs path/to/patrol.glb
 * Leaves out the collision box, number plates and maker's marks, thins detail that cannot be seen, and compresses the rest.
 * The original file is in the git history (public/models/patrol.glb). Needs ffmpeg for the two interior pictures.
 */
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { execFileSync } from 'node:child_process';
import * as THREE from 'three'; import { MeshoptEncoder } from 'meshoptimizer/encoder'; import { MeshoptSimplifier } from 'meshoptimizer/simplifier';
await MeshoptEncoder.ready; await MeshoptSimplifier.ready;

const file = fs.readFileSync(process.argv[2]), jl = file.readUInt32LE(12), src = JSON.parse(file.subarray(20, 20 + jl)), bin = file.subarray(28 + jl);
/** Maker's marks, in model space (metres, nose at +z): the grille badge and the two names on the tailgate. */
const MARKS = [[-0.10, 0.12, 1.79, 0.09, 0.27, 1.83], [0.37, 0.19, -1.77, 0.51, 0.22, -1.74], [0.36, 0.42, -1.69, 0.57, 0.46, -1.65]].map((b) => new THREE.Box3(new THREE.Vector3(...b.slice(0, 3)), new THREE.Vector3(...b.slice(3))));
const DROP = /^(COLIDER|patrol_numar|patrol\.014_chrome)/; // collision box, plates, steering wheel emblem

const read = (i) => {
  const a = src.accessors[i], v = src.bufferViews[a.bufferView], k = { SCALAR: 1, VEC2: 2, VEC3: 3 }[a.type], [T, get, w] = { 5126: [Float32Array, 'getFloat32', 4], 5125: [Uint32Array, 'getUint32', 4], 5123: [Uint32Array, 'getUint16', 2] }[a.componentType];
  const out = new T(a.count * k), dv = new DataView(bin.buffer, bin.byteOffset + (v.byteOffset ?? 0) + (a.byteOffset ?? 0)), step = v.byteStride ?? k * w;
  for (let n = 0; n < a.count; n++) for (let c = 0; c < k; c++) out[n * k + c] = dv[get](n * step + c * w, true); return out;
};
const world = new Map(); { const walk = (i, m) => { const d = src.nodes[i], l = new THREE.Matrix4(); if (d.matrix) l.fromArray(d.matrix); else l.compose(new THREE.Vector3(...(d.translation ?? [0, 0, 0])), new THREE.Quaternion(...(d.rotation ?? [0, 0, 0, 1])), new THREE.Vector3(...(d.scale ?? [1, 1, 1]))); const w = m.clone().multiply(l); if (d.mesh !== undefined) world.set(d.mesh, w); (d.children ?? []).forEach((c) => walk(c, w)); }; src.scenes[src.scene ?? 0].nodes.forEach((i) => walk(i, new THREE.Matrix4())); }

/** Removes the connected pieces that lie wholly inside a marked box. */
function unmark(P, I, m) {
  const n = P.length / 3, up = Int32Array.from({ length: n }, (_, i) => i), find = (a) => { while (up[a] !== a) a = up[a] = up[up[a]]; return a; }, at = new Map();
  for (let i = 0; i < n; i++) { const k = `${Math.round(P[i * 3] * 5e3)},${Math.round(P[i * 3 + 1] * 5e3)},${Math.round(P[i * 3 + 2] * 5e3)}`; if (at.has(k)) up[find(i)] = find(at.get(k)); else at.set(k, i); }
  for (let i = 0; i < I.length; i += 3) { up[find(I[i])] = find(I[i + 1]); up[find(I[i + 1])] = find(I[i + 2]); }
  const box = new Map(), v = new THREE.Vector3(); for (const i of I) { const r = find(i); if (!box.has(r)) box.set(r, new THREE.Box3()); box.get(r).expandByPoint(v.fromArray(P, i * 3).applyMatrix4(m)); }
  const gone = new Set([...box].filter(([, b]) => MARKS.some((k) => k.containsBox(b))).map(([r]) => r)); if (gone.size) console.log('  removed', gone.size, 'marked pieces');
  return I.filter((_, i) => !gone.has(find(I[i - (i % 3)])));
}

const chunks = [], out = { asset: { version: '2.0', generator: 'shrink-car.mjs', copyright: src.asset.copyright ?? 'Nissan Patrol Y60 by romanian_guy_0069, CC BY 4.0, modified', extras: src.asset.extras }, extensionsUsed: ['EXT_meshopt_compression', 'KHR_mesh_quantization', ...(src.extensionsUsed ?? [])], extensionsRequired: ['EXT_meshopt_compression', 'KHR_mesh_quantization'], scene: 0, scenes: [src.scenes[src.scene ?? 0]], nodes: structuredClone(src.nodes), meshes: [], materials: src.materials, textures: [], images: [], samplers: src.samplers, accessors: [], bufferViews: [], buffers: [] };
let size = 0, loose = 0; const put = (u) => { const o = size; chunks.push(Buffer.from(u.buffer, u.byteOffset, u.byteLength)); size += u.byteLength; const pad = (4 - (size % 4)) % 4; if (pad) { chunks.push(Buffer.alloc(pad)); size += pad; } return o; };
const view = (data, count, stride, mode) => { const raw = new Uint8Array(data.buffer, data.byteOffset, count * stride), z = MeshoptEncoder.encodeGltfBuffer(raw, count, stride, mode), o = put(z); out.bufferViews.push({ buffer: 1, byteOffset: loose, byteLength: raw.length, ...(mode === 'ATTRIBUTES' ? { byteStride: stride } : {}), extensions: { EXT_meshopt_compression: { buffer: 0, byteOffset: o, byteLength: z.length, byteStride: stride, count, mode } } }); loose += raw.length; return out.bufferViews.length - 1; };
const accessor = (a) => out.accessors.push(a) - 1;

let before = 0, after = 0; const map = new Map(), box = new Map(), used = new Set();
src.meshes.forEach((mesh, mi) => {
  if (DROP.test(mesh.name)) return; const p = mesh.primitives[0], name = src.materials[p.material].name, P = read(p.attributes.POSITION), N = read(p.attributes.NORMAL), tex = src.materials[p.material].pbrMetallicRoughness.baseColorTexture, U = tex ? read(p.attributes.TEXCOORD_0) : null;
  let I = unmark(P, read(p.indices), world.get(mi)); before += I.length / 3;
  // Dark parts underneath and inside can lose far more than the paintwork. `error` is relative to the part's size.
  const [keep, error] = name === 'interior' ? [0.25, 0.006] : name === 'negru' && P.length > 1e5 ? [0.35, 0.0016] : name === 'primary' ? [0.7, 0.0006] : [0.55, 0.003];
  if (I.length > 3000) [I] = MeshoptSimplifier.simplifyWithAttributes(I, P, 3, N, 3, [0.4, 0.4, 0.4], null, Math.floor(I.length * keep / 3) * 3, error, []);
  const [remap, count] = MeshoptEncoder.reorderMesh(I, true, true); after += I.length / 3;
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < remap.length; i++) if (remap[i] !== 0xffffffff) for (let c = 0; c < 3; c++) { lo[c] = Math.min(lo[c], P[i * 3 + c]); hi[c] = Math.max(hi[c], P[i * 3 + c]); }
  const mid = lo.map((v, c) => (v + hi[c]) / 2), half = Math.max(...lo.map((v, c) => (hi[c] - v) / 2));
  const qp = new Int16Array(count * 4), qn = new Int8Array(count * 4), qu = new Float32Array(count * 2);
  for (let i = 0; i < remap.length; i++) { const t = remap[i]; if (t === 0xffffffff) continue; for (let c = 0; c < 3; c++) { qp[t * 4 + c] = Math.round((P[i * 3 + c] - mid[c]) / half * 32767); qn[t * 4 + c] = Math.round(N[i * 3 + c] * 127); } if (U) { qu[t * 2] = U[i * 2]; qu[t * 2 + 1] = U[i * 2 + 1]; } }
  const min = [0, 1, 2].map((c) => Math.round((lo[c] - mid[c]) / half * 32767)), max = [0, 1, 2].map((c) => Math.round((hi[c] - mid[c]) / half * 32767)), short = count < 65536;
  const attributes = { POSITION: accessor({ bufferView: view(qp, count, 8, 'ATTRIBUTES'), componentType: 5122, normalized: true, count, type: 'VEC3', min, max }), NORMAL: accessor({ bufferView: view(qn, count, 4, 'ATTRIBUTES'), componentType: 5120, normalized: true, count, type: 'VEC3' }) };
  if (U) { attributes.TEXCOORD_0 = accessor({ bufferView: view(qu, count, 8, 'ATTRIBUTES'), componentType: 5126, count, type: 'VEC2' }); used.add(tex.index); }
  const ix = short ? Uint16Array.from(I) : Uint32Array.from(I), indices = accessor({ bufferView: view(ix, I.length, short ? 2 : 4, 'TRIANGLES'), componentType: short ? 5123 : 5125, count: I.length, type: 'SCALAR' });
  map.set(mi, out.meshes.push({ name: mesh.name, primitives: [{ attributes, indices, material: p.material }] }) - 1); box.set(mi, { mid, half });
});
// Each mesh hangs on its own small node that undoes the squeeze into 16 bits.
out.nodes.slice().forEach((n) => { if (n.mesh === undefined) return; const m = n.mesh; delete n.mesh; if (!map.has(m)) return; const { mid, half } = box.get(m); (n.children ??= []).push(out.nodes.push({ mesh: map.get(m), translation: mid, scale: [half, half, half] }) - 1); });
src.textures.forEach((t, i) => {
  out.textures.push({ ...t, source: undefined }); if (!used.has(i)) return; const im = src.images[t.source], v = src.bufferViews[im.bufferView], dir = fs.mkdtempSync(path.join(os.tmpdir(), 'car-')), a = path.join(dir, 'a.png'), b = path.join(dir, 'b.jpg');
  fs.writeFileSync(a, bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength)); execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', a, '-vf', 'scale=256:256', '-q:v', '5', b]); const jpg = fs.readFileSync(b); fs.rmSync(dir, { recursive: true });
  out.bufferViews.push({ buffer: 0, byteOffset: put(jpg), byteLength: jpg.length }); out.textures[i].source = out.images.push({ bufferView: out.bufferViews.length - 1, mimeType: 'image/jpeg' }) - 1;
});
// Nothing may point at the pictures that were left out.
out.materials = out.materials.map((m) => { const t = m.pbrMetallicRoughness.baseColorTexture; if (!t || used.has(t.index)) return m; const c = structuredClone(m); delete c.pbrMetallicRoughness.baseColorTexture; return c; });
const keepTex = [...used], shift = new Map(keepTex.map((t, i) => [t, i])); out.textures = keepTex.map((i) => out.textures[i]); for (const m of out.materials) { const t = m.pbrMetallicRoughness.baseColorTexture; if (t) m.pbrMetallicRoughness.baseColorTexture = { ...t, index: shift.get(t.index) }; }
out.buffers = [{ byteLength: size }, { byteLength: loose, extensions: { EXT_meshopt_compression: { fallback: true } } }];

let json = Buffer.from(JSON.stringify(out)); json = Buffer.concat([json, Buffer.alloc((4 - (json.length % 4)) % 4, 32)]); const body = Buffer.concat(chunks), head = (n, t) => { const b = Buffer.alloc(8); b.writeUInt32LE(n, 0); b.writeUInt32LE(t, 4); return b; }, top = Buffer.alloc(12);
top.writeUInt32LE(0x46546c67, 0); top.writeUInt32LE(2, 4); top.writeUInt32LE(28 + json.length + body.length, 8);
const glb = Buffer.concat([top, head(json.length, 0x4e4f534a), json, head(body.length, 0x004e4942), body]), to = path.join(import.meta.dirname, '../public/models/car.glb'); fs.writeFileSync(to, glb);
console.log(`${Math.round(file.length / 1024)} KB -> ${Math.round(glb.length / 1024)} KB, triangles ${before} -> ${after}`);
