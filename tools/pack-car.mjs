// Turns a downloaded car model into the small file the game uses.
//   node tools/pack-car.mjs cybertruck models-original/cybertruck.glb public/models/cybertruck.glb
// Every part goes into a handful of plain materials, the four wheels are cut out, and the mesh is thinned and compressed.
import fs from 'fs';
import { execFileSync } from 'child_process';
import { MeshoptEncoder } from 'meshoptimizer/encoder';
import { MeshoptSimplifier } from 'meshoptimizer/simplifier';

/** For each car: metres per file unit, how far thinning may bend a part (share of its size), whether its nose points along -x in the file, and [pattern on "material @ nodes", game material, share of triangles to keep]. The first match wins; null leaves the part out. A fourth entry is the material for triangles that are dark in the part's picture (needs ffmpeg). */
const CARS = {
  cybertruck: { scale: 0.0176, noseX: true, rough: 0.02, oneWheel: 'RR', parts: [[/^Tire/, 'wheel', 0.30], [/^material/, 'inside', 0.12], [/^Bodyl/, 'paint', 1, 'trim'], [/^Glass.*(Rear|Front)_light/, null], [/^Glass/, 'glass', 1], [/^Light_W/, 'lamp', 1], [/^Light_R/, 'back', 1], [/^Light_O/, 'amber', 1], [/^Light_B/, 'gloss', 1]] },
  porsche: { scale: 1.5, smooth: true, parts: [
    [/^plate|\/Shadow_/, null], [/^(Caliper|red1.*(FL|FR|RL|RR)_)/, 'caliper', 1], [/^Dark1.*wheel/, 'tyre', 1], [/^Gray.*wheel/, 'rim', 1], [/@.*wheel/, 'lip', 1], [/^Paint/, 'paint', 1], [/^(tailights|brakelight)/, 'back', 1], [/^headlights/, 'lamp', 1], [/headlights/, 'gloss', 1],
    [/^(Chrome|logo|red1)/, 'mirror', 1], [/^Dark2/, 'gloss', 1], [/^(Dark1|Gray)/, 'trim', 1]] },
  g63: { scale: 1, rough: 0.04, parts: [
    [/engine|engbay|coilover|steeringlink|doorpanel|needle|gauges|Music|signalstalk|speaker|underbody_0.*4link/i, null], [/^(symbols|int_badges|setlogo|lamp_alpha|AMG_side_logo|amg_texture|Music|AMG_hood_logo)/, null],
    [/^Scene_-_Root/, 'tyre', 0.24], [/^AMG_wheels_color/, 'rim', 0.4], [/^AMG_wheels_second/, 'lip', 1], [/^vehicle_generic/, 'caliper', 0.22], [/^gt_34/, 'disc', 0.2], [/_wheel_/, null],
    [/interior|seat|steeringwheel|chassis_SUB3/i, 'inside', 0.12], [/^bodypaint/, 'paint', 0.85], [/^trucks_mechanical/, null], [/taillightglass/, 'back', 0.6], [/^G-class_taillight/, 'gloss', 0.4], [/headlightglass|signal.*glass/, 'clear', 0.6], [/^G-class_glass/, 'glass', 1], [/^IntWindows/, 'gloss', 1],
    [/^G-class_speedo_black @.*headlight|^G-class_lightled/, 'lamp', 1], [/^nlights/, 'lamp', 0.4], [/^(AMG_silver|exhausts_silver)/, 'metal', 0.5], [/^radiator_silver/, null], [/^G-class_speedo_black/, 'mirror', 1], [/^(window_plastic|common_black033)/, 'gloss', 0.4], [/^G-class_underbody/, 'trim', 0.12], [/./, 'trim', 0.4]] },
};
const TURNS = new Set(['wheel', 'tyre', 'rim', 'lip']), STAYS = new Set(['disc', 'caliper']);

const [, , car, from, to] = process.argv, spec = CARS[car]; if (!spec || !to) { console.error('Usage: node tools/pack-car.mjs <' + Object.keys(CARS).join('|') + '> <from.glb> <to.glb>'); process.exit(1); }
const file = fs.readFileSync(from), head = file.readUInt32LE(12), j = JSON.parse(file.subarray(20, 20 + head)), bin = file.subarray(28 + head);
const TYPE = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }, SIZE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
function read(i) {
  const a = j.accessors[i], v = j.bufferViews[a.bufferView], T = TYPE[a.componentType], n = SIZE[a.type], step = v.byteStride || n * T.BYTES_PER_ELEMENT, out = new (a.componentType === 5126 ? Float32Array : Uint32Array)(a.count * n);
  const d = new DataView(bin.buffer, bin.byteOffset + (v.byteOffset || 0) + (a.byteOffset || 0)), get = { 5121: 'getUint8', 5123: 'getUint16', 5125: 'getUint32', 5126: 'getFloat32' }[a.componentType];
  for (let k = 0; k < a.count; k++) for (let c = 0; c < n; c++) out[k * n + c] = d[get](k * step + c * T.BYTES_PER_ELEMENT, true); return out;
}
const mul = (a, b) => { const o = Array(16).fill(0); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o; };
const local = (n) => { if (n.matrix) return n.matrix; const [x, y, z, w] = n.rotation || [0, 0, 0, 1], s = n.scale || [1, 1, 1], t = n.translation || [0, 0, 0]; return [(1 - 2 * (y * y + z * z)) * s[0], 2 * (x * y + z * w) * s[0], 2 * (x * z - y * w) * s[0], 0, 2 * (x * y - z * w) * s[1], (1 - 2 * (x * x + z * z)) * s[1], 2 * (y * z + x * w) * s[1], 0, 2 * (x * z + y * w) * s[2], 2 * (y * z - x * w) * s[2], (1 - 2 * (x * x + y * y)) * s[2], 0, ...t, 1]; };

const pictures = new Map();
/** Is this triangle dark in the material's picture? */
function darkAt(material, uv, a, b, c) {
  if (!pictures.has(material)) { const v = j.bufferViews[j.images[j.textures[j.materials[material].pbrMetallicRoughness.baseColorTexture.index].source].bufferView], at = v.byteOffset || 0; pictures.set(material, execFileSync('ffmpeg', ['-v', 'error', '-i', 'pipe:0', '-vf', 'scale=512:512', '-f', 'rawvideo', '-pix_fmt', 'gray', 'pipe:1'], { input: bin.subarray(at, at + v.byteLength), maxBuffer: 1e8 })); }
  const px = pictures.get(material), wrap = (x) => Math.min(511, Math.floor((x - Math.floor(x)) * 512)); return px[wrap((uv[a * 2 + 1] + uv[b * 2 + 1] + uv[c * 2 + 1]) / 3) * 512 + wrap((uv[a * 2] + uv[b * 2] + uv[c * 2]) / 3)] < 70;
}

/** part -> game material -> { P, N, I }, in metres */
const out = {}; let before = 0, after = 0; const lost = new Set();
const put = (part, mat) => ((out[part] ??= {})[mat] ??= { P: [], N: [], I: [], seen: new Map() });
function walk(i, M, path) {
  const n = j.nodes[i], W = mul(M, local(n)), at = path + '/' + (n.name || '');
  if (n.mesh != null) for (const p of j.meshes[n.mesh].primitives) {
    const name = j.materials[p.material].name, rule = spec.parts.find(([re]) => re.test(name + ' @ ' + at)), P = read(p.attributes.POSITION), N = read(p.attributes.NORMAL); let I = p.indices != null ? read(p.indices) : Uint32Array.from({ length: P.length / 3 }, (_, k) => k); before += I.length / 3;
    if (!rule) { lost.add(name); continue; } const [, mat, keep, dark] = rule; if (!mat) continue;
    const V = new Float32Array(P.length), Q = new Float32Array(N.length), f = spec.scale, flip = W[0] * (W[5] * W[10] - W[6] * W[9]) - W[4] * (W[1] * W[10] - W[2] * W[9]) + W[8] * (W[1] * W[6] - W[2] * W[5]) < 0;
    for (let k = 0; k < P.length; k += 3) { const [x, y, z] = [P[k], P[k + 1], P[k + 2]], [a, b, c] = [N[k], N[k + 1], N[k + 2]]; for (let r = 0; r < 3; r++) { V[k + r] = (W[r] * x + W[4 + r] * y + W[8 + r] * z + W[12 + r]) * f; Q[k + r] = W[r] * a + W[4 + r] * b + W[8 + r] * c; } const l = Math.hypot(Q[k], Q[k + 1], Q[k + 2]) || 1; Q[k] /= l; Q[k + 1] /= l; Q[k + 2] /= l; }
    // Join corners that differ only in things the game does not use, so thinning works across them.
    const weld = new Map(), map = new Uint32Array(P.length / 3); for (let k = 0; k < map.length; k++) { const key = [0, 1, 2].map((c) => Math.round(V[k * 3 + c] * 2e4) + ',' + Math.round(Q[k * 3 + c] * 12)).join(); if (!weld.has(key)) weld.set(key, k); map[k] = weld.get(key); }
    const first = I, uv = dark && read(p.attributes.TEXCOORD_0); I = I.map((k) => map[k]);
    if (keep < 1) I = MeshoptSimplifier.simplifyWithAttributes(I, V, 3, Q, 3, [0.4, 0.4, 0.4], null, Math.floor(I.length / 3 * keep) * 3, spec.rough ?? 0.01, spec.rough ? ['Prune', 'Permissive'] : [])[0];
    for (let t = 0; t < I.length; t += 3) {
      const tri = flip ? [I[t], I[t + 2], I[t + 1]] : [I[t], I[t + 1], I[t + 2]]; if (tri[0] === tri[1] || tri[1] === tri[2] || tri[0] === tri[2]) continue;
      let cx = 0, cz = 0; for (const k of tri) { cx += V[k * 3]; cz += V[k * 3 + 2]; } if (mat === 'wheel' && Math.abs(cx) < 1.95) continue; // the axle between a pair of wheels
      const corner = (cz > 0 ? 'F' : 'R') + (cx > 0 ? 'L' : 'R'), g = put(TURNS.has(mat) ? corner : STAYS.has(mat) ? corner + '_still' : 'body', dark && darkAt(p.material, uv, first[t], first[t + 1], first[t + 2]) ? dark : mat); after++;
      for (const k of tri) { const key = i + ':' + k; let q = g.seen.get(key); if (q === undefined) { q = g.P.length / 3; g.seen.set(key, q); g.P.push(V[k * 3], V[k * 3 + 1], V[k * 3 + 2]); g.N.push(Q[k * 3], Q[k * 3 + 1], Q[k * 3 + 2]); } g.I.push(q); }
    }
  }
  for (const c of n.children || []) walk(c, W, at);
}
await MeshoptEncoder.ready; await MeshoptSimplifier.ready; for (const n of j.scenes[j.scene || 0].nodes) walk(n, spec.noseX ? [0, 0, -1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1] : [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], '');
if (lost.size) console.warn('No rule for:', [...lost].join(', '));

// Wheels made in one piece become a tyre and a rim, split by distance from the hub.
for (const [part, set] of Object.entries(out)) {
  const g = set.wheel; if (!g) continue; delete set.wheel; let y0 = 1e9, y1 = -1e9, z0 = 1e9, z1 = -1e9; for (let k = 0; k < g.P.length; k += 3) { y0 = Math.min(y0, g.P[k + 1]); y1 = Math.max(y1, g.P[k + 1]); z0 = Math.min(z0, g.P[k + 2]); z1 = Math.max(z1, g.P[k + 2]); }
  for (let t = 0; t < g.I.length; t += 3) { const tri = g.I.slice(t, t + 3), far = Math.min(...tri.map((k) => Math.hypot(g.P[k * 3 + 1] - (y0 + y1) / 2, g.P[k * 3 + 2] - (z0 + z1) / 2))) > (y1 - y0) * 0.31, o = put(part, far ? 'tyre' : 'rim'); for (const k of tri) { let q = o.seen.get(k); if (q === undefined) { q = o.P.length / 3; o.seen.set(k, q); for (let c = 0; c < 3; c++) { o.P.push(g.P[k * 3 + c]); o.N.push(g.N[k * 3 + c]); } } o.I.push(q); } }
}

// One good wheel can stand in for all four.
if (spec.oneWheel) {
  const from = out[spec.oneWheel], mid = (set) => { let a = 1e9, b = -1e9; for (const g of Object.values(set)) for (let k = 2; k < g.P.length; k += 3) { a = Math.min(a, g.P[k]); b = Math.max(b, g.P[k]); } return (a + b) / 2; }, z = mid(from);
  for (const c of ['FL', 'FR', 'RL', 'RR']) if (c !== spec.oneWheel) {
    const dz = mid(out[c]) - z, m = c[1] === spec.oneWheel[1] ? 1 : -1; out[c] = {};
    for (const [mat, g] of Object.entries(from)) { const I = g.I.slice(); if (m < 0) for (let t = 0; t < I.length; t += 3) [I[t + 1], I[t + 2]] = [I[t + 2], I[t + 1]]; out[c][mat] = { P: g.P.map((v, k) => (k % 3 === 0 ? v * m : k % 3 === 2 ? v + dz : v)), N: g.N.map((v, k) => (k % 3 === 0 ? v * m : v)), I }; }
  }
}
// Even out the shading of a coarse body: each corner takes the average of the faces around it that lie within 40 degrees.
if (spec.smooth) for (const g of Object.values(out.body)) {
  const at = new Map(), F = [], key = (k) => [0, 1, 2].map((c) => Math.round(g.P[k * 3 + c] * 2e3)).join();
  for (let t = 0; t < g.I.length; t += 3) {
    const [a, b, c] = [0, 1, 2].map((n) => g.P.slice(g.I[t + n] * 3, g.I[t + n] * 3 + 3)), u = b.map((v, k) => v - a[k]), w = c.map((v, k) => v - a[k]), n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...n) || 1; F.push([n.map((v) => v / l), l]);
    for (let c = 0; c < 3; c++) { const q = key(g.I[t + c]); (at.get(q) ?? at.set(q, []).get(q)).push(t / 3); }
  }
  const P = [], N = [], I = [], seen = new Map();
  for (let t = 0; t < g.I.length; t += 3) for (let c = 0; c < 3; c++) {
    const k = g.I[t + c], me = F[t / 3][0], n = [0, 0, 0]; for (const f of at.get(key(k))) { const [m, area] = F[f]; if (m[0] * me[0] + m[1] * me[1] + m[2] * me[2] > 0.766) for (let r = 0; r < 3; r++) n[r] += m[r] * area; }
    const l = Math.hypot(...n) || 1, id = key(k) + n.map((v) => Math.round(v / l * 60)).join(); if (!seen.has(id)) { seen.set(id, P.length / 3); P.push(...g.P.slice(k * 3, k * 3 + 3)); N.push(...n.map((v) => v / l)); } I.push(seen.get(id));
  }
  Object.assign(g, { P, N, I });
}

// Write it out: whole-number positions and normals, compressed.
const mats = [], doc = { asset: { version: '2.0', generator: 'desert-drive pack-car', extras: j.asset.extras }, extensionsUsed: ['EXT_meshopt_compression', 'KHR_mesh_quantization'], extensionsRequired: ['EXT_meshopt_compression', 'KHR_mesh_quantization'], scene: 0, scenes: [{ nodes: [] }], nodes: [], meshes: [], materials: [], accessors: [], bufferViews: [], buffers: [] };
const chunks = []; let size = 0, raw = 0; const pad = (n) => (4 - (n % 4)) % 4;
const view = (data, count, stride, mode) => { chunks.push(data, new Uint8Array(pad(data.length))); const at = size; size += data.length + pad(data.length); const len = count * stride, was = raw; raw += len + pad(len); return doc.bufferViews.push({ buffer: 1, byteOffset: was, byteLength: len, ...(mode === 'ATTRIBUTES' ? { byteStride: stride } : {}), extensions: { EXT_meshopt_compression: { buffer: 0, byteOffset: at, byteLength: data.length, byteStride: stride, count, mode } } }) - 1; };
const Q = 3 / 32767; // every car fits inside 3 m each way
for (const [part, set] of Object.entries(out)) {
  const prims = [];
  for (const [mat, g] of Object.entries(set)) {
    let I = new Uint32Array(g.I); const n = g.P.length / 3, [order, count] = MeshoptEncoder.reorderMesh(I, true, true), P = new Int16Array(count * 4), N = new Int8Array(count * 4), lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    for (let k = 0; k < n; k++) { const q = order[k]; if (q === 0xffffffff) continue; for (let c = 0; c < 3; c++) { const v = (P[q * 4 + c] = Math.round(g.P[k * 3 + c] / Q)); lo[c] = Math.min(lo[c], v); hi[c] = Math.max(hi[c], v); N[q * 4 + c] = Math.round(g.N[k * 3 + c] * 127); } }
    if (!mats.includes(mat)) { mats.push(mat); doc.materials.push({ name: mat, doubleSided: true, ...(mat === 'glass' || mat === 'clear' ? { alphaMode: 'BLEND' } : {}) }); }
    const bytes = (a) => new Uint8Array(a.buffer), acc = (a) => doc.accessors.push(a) - 1;
    prims.push({ material: mats.indexOf(mat), indices: acc({ bufferView: view(MeshoptEncoder.encodeIndexBuffer(new Uint8Array(I.buffer), I.length, 4), I.length, 4, 'TRIANGLES'), componentType: 5125, count: I.length, type: 'SCALAR' }), attributes: {
      POSITION: acc({ bufferView: view(MeshoptEncoder.encodeVertexBuffer(bytes(P), count, 8), count, 8, 'ATTRIBUTES'), componentType: 5122, count, type: 'VEC3', min: lo, max: hi }), NORMAL: acc({ bufferView: view(MeshoptEncoder.encodeVertexBuffer(bytes(N), count, 4), count, 4, 'ATTRIBUTES'), componentType: 5120, normalized: true, count, type: 'VEC3' }) } });
  }
  doc.scenes[0].nodes.push(doc.nodes.push({ name: part, mesh: doc.meshes.push({ name: part, primitives: prims }) - 1, scale: [Q, Q, Q] }) - 1);
}
doc.buffers = [{ byteLength: size }, { byteLength: raw, extensions: { EXT_meshopt_compression: { fallback: true } } }];
let text = Buffer.from(JSON.stringify(doc)); text = Buffer.concat([text, Buffer.alloc(pad(text.length), 32)]); const h = Buffer.alloc(20), b = Buffer.alloc(8);
h.writeUInt32LE(0x46546c67, 0); h.writeUInt32LE(2, 4); h.writeUInt32LE(28 + text.length + size, 8); h.writeUInt32LE(text.length, 12); h.writeUInt32LE(0x4e4f534a, 16); b.writeUInt32LE(size, 0); b.writeUInt32LE(0x004e4942, 4);
fs.writeFileSync(to, Buffer.concat([h, text, b, ...chunks.map((c) => Buffer.from(c.buffer, c.byteOffset, c.byteLength))]));
console.log(`${car}: ${before} -> ${after} triangles, ${(file.length / 1e6).toFixed(1)} MB -> ${(fs.statSync(to).size / 1e6).toFixed(2)} MB`);
for (const [part, set] of Object.entries(out)) if (part.length === 2 || part === 'body') { const a = [1e9, 1e9, 1e9], z = [-1e9, -1e9, -1e9]; for (const g of Object.values(set)) for (let k = 0; k < g.P.length; k++) { a[k % 3] = Math.min(a[k % 3], g.P[k]); z[k % 3] = Math.max(z[k % 3], g.P[k]); } console.log(part.padEnd(5), a.map((v) => v.toFixed(2)).join(' '), '..', z.map((v) => v.toFixed(2)).join(' '), Object.keys(set).join(',')); }
for (const m of ['lamp', 'back']) { const g = out.body[m]; if (!g) continue; for (const s of [1, -1]) { const a = [1e9, 1e9, 1e9], z = [-1e9, -1e9, -1e9]; for (let k = 0; k < g.P.length; k += 3) if (g.P[k + 2] * s > 1.5 && g.P[k] > 0.3) for (let c = 0; c < 3; c++) { a[c] = Math.min(a[c], g.P[k + c]); z[c] = Math.max(z[c], g.P[k + c]); } if (a[0] < 1e8) console.log(' ', m, s > 0 ? 'front' : 'rear', a.map((v) => v.toFixed(2)).join(' '), '..', z.map((v) => v.toFixed(2)).join(' ')); } }
