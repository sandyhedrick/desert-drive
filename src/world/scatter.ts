import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { fbm, noise2, rng } from './noise';
import { shared } from './shared';
import { shoreZ } from './surf';
import { CAMP, PARK } from './camp';
import { groundAt, groundNormal } from './terrain';

export interface RockBody { x: number; y: number; z: number; r: number; yaw: number; variant: number; scale: THREE.Vector3 }
export interface Scatter { group: THREE.Group; density(k: number, shadows: boolean): void; rocks: RockBody[]; rockGeos: THREE.BufferGeometry[]; pebbles: THREE.BufferGeometry[]; palms: { x: number; y: number; z: number }[] }

const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Weathered sandstone: a sphere cut by random planes, layered, then roughened. Colour is baked into the vertices. */
function rockGeometry(seed: number, detail: number): THREE.BufferGeometry {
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
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

/** One curved, tapering blade as a 3-segment strip. Colour runs from base to tip. */
function blade(out: number[][], bx: number, bz: number, yaw: number, len: number, lean: number, w: number, base: THREE.Color, tip: THREE.Color) {
  const [P, N, C, S] = out, cx = Math.cos(yaw), cz = Math.sin(yaw), px = -cz, pz = cx, SEG = 3, t = new THREE.Color();
  const pt = (k: number) => { const f = k / SEG; return [bx + cx * lean * len * f * f, len * (f - 0.32 * lean * f * f), bz + cz * lean * len * f * f, w * (1 - f * 0.92), f]; };
  for (let k = 0; k < SEG; k++) {
    const a = pt(k), b = pt(k + 1);
    const q = [[a, -1], [a, 1], [b, -1], [b, -1], [a, 1], [b, 1]] as [number[], number][];
    for (const [v, sd] of q) {
      P.push(v[0] + px * v[3] * sd, v[1], v[2] + pz * v[3] * sd); N.push(cx * 0.35, 1, cz * 0.35);
      t.copy(base).lerp(tip, v[4]); C.push(t.r, t.g, t.b); S.push(v[4] * v[4] * len);
    }
  }
}
function toGeo([P, N, C, S]: number[][]) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('sway', new THREE.Float32BufferAttribute(S, 1));
  g.computeBoundingSphere(); return g;
}
function grassGeometry(seed: number, dry: number) {
  const r = rng(seed), o: number[][] = [[], [], [], []];
  const g0 = new THREE.Color(0.16, 0.13, 0.06), g1 = new THREE.Color(0.30, 0.31, 0.13).lerp(new THREE.Color(0.55, 0.42, 0.21), dry);
  for (let i = 0; i < 46; i++) {
    const a = r() * 6.283, d = Math.sqrt(r()) * 0.20;
    blade(o, Math.cos(a) * d, Math.sin(a) * d, a + (r() - 0.5) * 1.5, 0.45 + r() * 0.6, 0.35 + r() * 0.75, 0.011 + r() * 0.007, g0, g1.clone().multiplyScalar(0.7 + r() * 0.6));
  }
  return toGeo(o);
}
/** Low desert shrub: woody twigs carrying small grey-green leaves. */
function shrubGeometry(seed: number) {
  const r = rng(seed), o: number[][] = [[], [], [], []], wood = new THREE.Color(0.17, 0.115, 0.075), leaf = new THREE.Color(0.20, 0.225, 0.115);
  for (let i = 0; i < 34; i++) {
    const a = r() * 6.283, len = 0.6 + r() * 0.65, lean = 0.55 + r() * 0.85;
    blade(o, 0, 0, a, len, lean, 0.013, wood, wood);
    for (let k = 0; k < 13; k++) {
      const f = 0.4 + r() * 0.6, x = Math.cos(a) * lean * len * f * f + (r() - 0.5) * 0.16, z = Math.sin(a) * lean * len * f * f + (r() - 0.5) * 0.16;
      const st = o[0].length; blade(o, x, z, r() * 6.283, 0.09 + r() * 0.09, 0.9, 0.018, leaf, leaf.clone().multiplyScalar(0.8 + r() * 0.8));
      const y = len * (f - 0.32 * lean * f * f); for (let q = st + 1; q < o[0].length; q += 3) o[0][q] += y;
    }
  }
  return toGeo(o);
}
function palmGeometry(seed: number) {
  const r = rng(seed), H = 6.5 + r() * 3, bx = (r() - 0.5) * 2.6, bz = (r() - 0.5) * 2.6;
  const at = (f: number) => new THREE.Vector3(bx * f * f, H * f, bz * f * f);
  const trunk: THREE.BufferGeometry[] = [], RINGS = 26;
  for (let k = 0; k < RINGS; k++) { // overlapping collars left by old fronds
    const a = at(k / RINGS), rad = 0.24 - 0.09 * (k / RINGS) + (k === 0 ? 0.08 : 0), h = H / RINGS;
    const c = new THREE.CylinderGeometry(rad * 1.12, rad * 0.9, h * 1.12, 9, 1, true).toNonIndexed(); c.deleteAttribute('uv');
    c.translate(a.x, a.y + h * 0.5 - 0.1, a.z);
    const n = c.attributes.position.count, sh = 0.8 + r() * 0.4, col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) col.set([0.235 * sh, 0.17 * sh, 0.115 * sh], i * 3);
    c.setAttribute('color', new THREE.BufferAttribute(col, 3)); c.setAttribute('sway', new THREE.BufferAttribute(new Float32Array(n), 1)); trunk.push(c);
  }
  const top = at(1), P: number[] = [], N: number[] = [], C: number[] = [], S: number[] = [];
  const FR = 30;
  for (let i = 0; i < FR; i++) {
    const yaw = i * 2.39996 + r() * 0.3, age = i / FR, up = 1.05 - age * 1.55, len = 2.7 + r() * 0.8, dead = age > 0.9;
    const cx = Math.cos(yaw), cz = Math.sin(yaw), SEG = 26, pts: THREE.Vector3[] = [];
    const q = top.clone(); let ang = up;
    for (let k = 0; k <= SEG; k++) { pts.push(q.clone()); q.x += cx * Math.cos(ang) * len / SEG; q.z += cz * Math.cos(ang) * len / SEG; q.y += Math.sin(ang) * len / SEG; ang -= 1.75 / SEG * (0.5 + k / SEG); }
    const cA = dead ? [0.33, 0.235, 0.12] : [0.085, 0.145, 0.045], cB = dead ? [0.42, 0.31, 0.17] : [0.20, 0.27, 0.085], j = 0.8 + r() * 0.4;
    const tri = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, f: number, tip: boolean) => {
      for (const [v, m] of [[a, 0], [b, 0], [c, tip ? 1 : 0]] as [THREE.Vector3, number][]) {
        P.push(v.x, v.y, v.z); N.push(cx * 0.3, 1, cz * 0.3); const s = m ? cB : cA; C.push(s[0] * j, s[1] * j, s[2] * j); S.push(f * f * 0.9);
      }
    };
    for (let k = 1; k < SEG; k++) {
      const f = k / SEG, a = pts[k], b = pts[k + 1], L = 0.62 * Math.sin(Math.PI * Math.min(1, 0.16 + f * 0.86)) + 0.06;
      for (const sd of [-1, 1]) {
        const e = new THREE.Vector3(a.x - cz * sd * L + cx * L * 0.62, a.y - L * (0.30 + r() * 0.25), a.z + cx * sd * L + cz * L * 0.62);
        tri(a, new THREE.Vector3(a.x + (b.x - a.x) * 0.62, a.y + (b.y - a.y) * 0.62, a.z + (b.z - a.z) * 0.62), e, f, true);
      }
      const w = 0.028 * (1 - f); tri(new THREE.Vector3(a.x - cz * w, a.y, a.z + cx * w), new THREE.Vector3(a.x + cz * w, a.y, a.z - cx * w), b, f, false);
    }
  }
  return mergeGeometries([...trunk, toGeo([P, N, C, S])])!;
}

function plantMaterial(amount: number) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = shared.uTime; sh.uniforms.uWind = shared.uWind;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float sway; uniform float uTime; uniform vec3 uWind;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vec2 ip=vec2(instanceMatrix[3][0],instanceMatrix[3][2]); float wave=sin(uTime*1.7-dot(ip,vec2(0.8,-0.6))*0.16)*0.5+0.5, gust=0.25+uWind.x*(0.9+1.5*wave);
transformed.xz+=vec2(0.8,-0.6)*sway*${amount.toFixed(3)}*(gust+(0.12+0.45*uWind.x)*sin(uTime*(5.0+uWind.x)+ip.x*3.0+position.x*4.0)); `);
    // Leaves are lit from both sides: keep the upward normal instead of flipping it.
    sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal=normalize(vNormal); vec3 nonPerturbedNormal=normal;');
  };
  return m;
}

export function buildScatter(): Scatter {
  const group = new THREE.Group(), r = rng(42), rocks: RockBody[] = [], palms: Scatter['palms'] = [];
  const up = new THREE.Vector3(0, 1, 0), n = new THREE.Vector3(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), C = new THREE.Color();
  /** Instances are grouped into map cells so that off-screen ones are skipped. */
  const thin: THREE.InstancedMesh[] = [];
  const place = (geos: THREE.BufferGeometry[], mat: THREE.Material, list: { v: number; m: THREE.Matrix4; c: THREE.Color }[], small = false) => {
    const cells = new Map<string, typeof list>();
    for (const it of list) { const k = `${it.v}|${Math.floor(it.m.elements[12] / 90)}|${Math.floor(it.m.elements[14] / 90)}`; (cells.get(k) ?? cells.set(k, []).get(k)!).push(it); }
    for (const items of cells.values()) {
      const im = new THREE.InstancedMesh(geos[items[0].v], mat, items.length);
      items.forEach((it, i) => { im.setMatrixAt(i, it.m); im.setColorAt(i, it.c); });
      im.castShadow = im.receiveShadow = true; im.userData.all = items.length; if (small) thin.push(im); im.computeBoundingSphere(); group.add(im);
    }
  };

  /** Nothing grows or lies where the camp stands, */
  const cleared = <T extends { m: THREE.Matrix4 }>(l: T[]) => l.filter((it) => Math.hypot(it.m.elements[12] - CAMP.x, it.m.elements[14] - CAMP.z) > CAMP.r && Math.hypot(it.m.elements[12] - PARK.x, it.m.elements[14] - PARK.z) > 3.8 && !(Math.abs(it.m.elements[12] - 69) < 4.6 && it.m.elements[14] > 4 && it.m.elements[14] < 24)); // and the film view stays clear
  const rockGeos = [1, 2, 3, 4, 5].map((s) => rockGeometry(s, 22)), pebGeos = [6, 7, 8].map((s) => rockGeometry(s, 3));
  const big: { v: number; m: THREE.Matrix4; c: THREE.Color }[] = [], small: typeof big = [];
  const addRock = (x: number, z: number, size: number) => {
    const y = groundAt(x, z), sc = new THREE.Vector3(size * (0.85 + r() * 0.5), size * (0.65 + r() * 0.5), size * (0.85 + r() * 0.5)), yaw = r() * 6.283;
    const isBig = size > 0.5; Q.setFromAxisAngle(up, yaw);
    const Y = y - sc.y * 0.06;
    const it = { v: Math.floor(r() * (isBig ? 5 : 3)), m: new THREE.Matrix4().compose(new THREE.Vector3(x, Y, z), Q, sc), c: C.setScalar(0.85 + r() * 0.3).clone() };
    (isBig ? big : small).push(it);
    if (isBig) rocks.push({ x, y: Y, z, r: size, yaw, variant: it.v, scale: sc });
  };
  // Outcrops: a few large stones, each with a skirt of rubble.
  const sites: [number, number, number][] = [[34, 8, 3.4], [-62, -14, 4.6], [118, -36, 5.2], [-150, 4, 3.8], [205, 26, 4.4], [-28, -118, 5.5], [86, -152, 4.8], [-190, -140, 6], [180, -210, 5.6], [-90, -250, 6.2], [40, -310, 5.4], [-250, -330, 6]];
  for (const [cx, cz, S] of sites) {
    for (let i = 0; i < 6; i++) { const a = r() * 6.283, d = i ? S * (0.9 + r() * 1.1) : 0; addRock(cx + Math.cos(a) * d, cz + Math.sin(a) * d, S * (i ? 0.22 + r() * 0.4 : 1)); }
    for (let i = 0; i < 70; i++) { const a = r() * 6.283, d = S * (0.9 + Math.pow(r(), 1.6) * 4.2); addRock(cx + Math.cos(a) * d, cz + Math.sin(a) * d, 0.07 + Math.pow(r(), 4) * 0.42); }
  }
  // Boulders standing in the surf at one end of the beach.
  for (let i = 0; i < 16; i++) { const x = -112 + (r() - 0.5) * 34, z = shoreZ(x) + (r() - 0.45) * 18; addRock(x, z, 0.6 + Math.pow(r(), 2) * 2.4); }
  for (let i = 0; i < 1500; i++) { const x = (r() - 0.5) * 620, z = -460 + r() * 500, k = noise2(x * 0.03 + 4, z * 0.03); if (z < shoreZ(x) - 9 && k > 0.12) addRock(x, z, 0.05 + Math.pow(r(), 5) * 0.5); }
  const rockMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.93 });
  rockMat.onBeforeCompile = (sh) => {
    sh.uniforms.uNoise = shared.uNoise;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vR,vRN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvR=(instanceMatrix*vec4(position,1.0)).xyz; vRN=normalize(mat3(instanceMatrix)*normal);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vR,vRN; uniform sampler2D uNoise;
float grit(vec3 p,vec3 w){ vec4 a=texture2D(uNoise,p.zy*vec2(0.10,0.24)),b=texture2D(uNoise,p.xz*0.12),c=texture2D(uNoise,p.xy*vec2(0.10,0.24));
  vec4 m=a*w.x+b*w.y+c*w.z; return m.a*0.75+0.45*smoothstep(0.0,0.22,m.b); }`)
      .replace('#include <color_fragment>', '#include <color_fragment>\nvec3 rw=pow(abs(vRN),vec3(4.0)); rw/=rw.x+rw.y+rw.z; float g0=grit(vR,rw); diffuseColor.rgb*=0.55+0.62*g0;')
      .replace('#include <normal_fragment_maps>', `vec3 gr=vec3(grit(vR+vec3(0.06,0.0,0.0),rw),grit(vR+vec3(0.0,0.06,0.0),rw),grit(vR+vec3(0.0,0.0,0.06),rw))-g0;
normal=normalize((viewMatrix*vec4(normalize(vRN-gr*2.6),0.0)).xyz);`);
  };
  place(rockGeos, rockMat, big); place(pebGeos, rockMat, cleared(small), true);

  const grass: typeof big = [], shrub: typeof big = [], palm: typeof big = [];
  const plant = (list: typeof big, v: number, x: number, z: number, s: number, tilt: number) => {
    groundNormal(x, z, n); Q.setFromUnitVectors(up, n.lerp(up, 1 - tilt).normalize()).multiply(Q2.setFromAxisAngle(up, r() * 6.283));
    M.compose(new THREE.Vector3(x, groundAt(x, z) - 0.03, z), Q, new THREE.Vector3(s, s * (0.8 + r() * 0.4), s)); list.push({ v, m: M.clone(), c: C.setScalar(0.8 + r() * 0.4).clone() });
  };
  for (let i = 0; i < 26000 && grass.length < 5200; i++) {
    const x = (r() - 0.5) * 630, p = 28 + r() * 60, z = shoreZ(x) - p, d = noise2(x * 0.06 + 9, z * 0.08) + 0.35 * noise2(x * 0.3, z * 0.3);
    if (d > 0.12 + Math.abs(p - 50) * 0.012) plant(grass, Math.floor(r() * 4), x, z, 0.75 + r() * 0.8, 0.5);
  }
  for (let i = 0; i < 9000 && shrub.length < 620; i++) {
    const x = (r() - 0.5) * 630, z = -460 + r() * 500, p = shoreZ(x) - z; if (p < 34) continue;
    groundNormal(x, z, n); if (n.y < 0.975) continue;
    if (noise2(x * 0.025 + 20, z * 0.025) > 0.2 - (p < 90 ? 0.12 : 0)) plant(shrub, Math.floor(r() * 3), x, z, 0.7 + r() * 1.0, 0.4);
  }
  for (const [cx, cz, count] of [[-14, 14, 7], [66, 34, 5], [-96, 26, 6], [158, 46, 7], [-215, 6, 6], [262, 10, 5]]) for (let i = 0; i < count; i++) {
    const x = cx + (r() - 0.5) * 24, z = Math.min(shoreZ(x) - 20, cz + (r() - 0.5) * 16); plant(palm, Math.floor(r() * 4), x, z, 0.85 + r() * 0.35, 0); palms.push({ x, y: groundAt(x, z), z });
    for (let k = 0; k < 7; k++) { const a = r() * 6.283, d = 0.5 + r() * 2; plant(grass, Math.floor(r() * 4), x + Math.cos(a) * d, z + Math.sin(a) * d, 0.8 + r() * 0.6, 0.4); }
  }
  place([1, 2, 3, 4].map((s) => grassGeometry(s, s / 4.5)), plantMaterial(0.16), cleared(grass), true);
  place([1, 2, 3].map(shrubGeometry), plantMaterial(0.05), cleared(shrub), true);
  place([1, 2, 3, 4].map(palmGeometry), plantMaterial(0.22), palm);
  /** Draw only part of the grass and pebbles, for slower devices. */
  const density = (k: number, shadows: boolean) => { for (const m of thin) { m.count = Math.ceil(m.userData.all * k); m.castShadow = shadows; } };
  return { group, density, rocks, rockGeos, pebbles: pebGeos, palms };
}
