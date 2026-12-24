import * as THREE from 'three';
import { beside, deck, EMBERS, footing, MEADOW, path, shore, trail, woods, FALL, FORD, HOME, NOOK } from './forestland';
import type { Solid } from './makings';
import { noise2, rng } from './noise';
import type { Rocks } from './rocks';
import { type RockBody, rockGeometry } from './scatter';
import { shared } from './shared';
import { groundAt, groundNormal } from './terrain';
import { ART, carAt, foliage, Grow, shade } from './trees';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);
const REACH = { value: 88 };
/** Plants lean in the wind and lie down under the car, and shrink away in the distance before they are left out altogether. */
const BEND = (stiff: string) => /* glsl */ `{ vec2 ip=vec2(instanceMatrix[3][0],instanceMatrix[3][2]); transformed*=1.0-smoothstep(uReach*0.70,uReach,distance(ip,uCarAt.xz));
vec3 wp=(instanceMatrix*vec4(transformed,1.0)).xyz, q=(uCarInv*vec4(wp,1.0)).xyz; float over=(1.0-smoothstep(0.95,1.55,abs(q.x)))*(1.0-smoothstep(2.2,3.1,abs(q.z)))*(1.0-smoothstep(1.0,2.0,abs(q.y))); transformed.y*=1.0-0.86*over;
float h=transformed.y*${stiff}, w=0.20+uWind.x*1.1+uWind.z; transformed.xz+=vec2(0.8,-0.6)*h*w*(0.45+0.4*sin(uTime*1.9-dot(ip,vec2(0.8,-0.6))*0.35))+h*0.25*w*vec2(sin(uTime*4.3+ip.x*5.0+position.x*3.0),cos(uTime*3.9+ip.y*4.0)); }`;
const HEAD = 'uniform mat4 uCarInv; uniform vec3 uCarAt; uniform float uReach;';

/** A fern: arching fronds out of one crown. */
function fern(seed: number, full: boolean) { const r = rng(seed * 71), g = new Grow(), n = full ? 13 : 8; for (let i = 0; i < n; i++) { const a = (i + r() * 0.7) / n * 6.283, L = 0.75 + r() * 0.45; g.bough(V(0, 0.02, 0), a, L, L * 0.165, 0.85 + r() * 0.75, 0.95 + r() * 0.5, full ? 4 : 2, r(), 0.30, 0.75 + 0.25 * r(), 0.2); } return g.build(); }
/** A low bush of beech leaves. */
function bush(seed: number) { const r = rng(seed * 53), g = new Grow(); for (let i = 0; i < 5; i++) { const a = r() * 6.28, L = 0.5 + r() * 0.5; g.limb([V(0, 0, 0), V(Math.cos(a) * L * 0.8, 0.6 + r() * 0.4, Math.sin(a) * L * 0.8)], [0.011, 0.004], 3); } for (let i = 0; i < 20; i++) { const a = r() * 6.28, y = r(), k = 0.75 * Math.sqrt(1 - y * y * 0.7) * Math.sqrt(r()), p = V(Math.cos(a) * k, 0.12 + y * 0.95, Math.sin(a) * k), o = V(p.x, 0.5 + y, p.z).normalize(), y1 = o.clone().add(V((r() - 0.5) * 0.8, 0.2, (r() - 0.5) * 0.8)).normalize(), x1 = V(r() - 0.5, r() - 0.5, r() - 0.5).cross(y1).normalize(), s = 0.30 + r() * 0.16; g.card(p.addScaledVector(y1, -s * 0.6), x1.multiplyScalar(s), y1.multiplyScalar(s * 1.6), o, r(), 0.45 + 0.55 * y); } return g.build(); }
/** Grass, or a flower head on a stalk when `bloom` is given. */
function tuft(seed: number, n: number, tall: number, wide: number, bloom?: [number, number, number][]) {
  const r = rng(seed * 37), P: number[] = [], N: number[] = [], C: number[] = [];
  const tri = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, ca: number[], cb: number[], cc: number[], n0: THREE.Vector3) => { for (const [p, q] of [[a, ca], [b, cb], [c, cc]] as [THREE.Vector3, number[]][]) { P.push(p.x, p.y, p.z); N.push(n0.x, n0.y, n0.z); C.push(...q); } };
  for (let i = 0; i < n; i++) {
    const a = r() * 6.283, d = Math.sqrt(r()) * wide, b = a + (r() - 0.5) * 1.6, L = tall * (0.55 + 0.6 * r()), lean = 0.25 + 0.55 * r(), w = 0.008 + 0.007 * r(), o = V(Math.cos(a) * d, 0, Math.sin(a) * d), side = V(-Math.sin(b) * w, 0, Math.cos(b) * w), m = o.clone().add(V(Math.cos(b) * lean * L * 0.28, L * 0.60, Math.sin(b) * lean * L * 0.28)), e = o.clone().add(V(Math.cos(b) * lean * L, L * (1 - 0.3 * lean), Math.sin(b) * lean * L)), k = 0.7 + 0.6 * r(), c0 = [0.030 * k, 0.050 * k, 0.012 * k], c1 = [0.105 * k, 0.150 * k, 0.032 * k], c2 = [0.215 * k, 0.260 * k, 0.075 * k], up = V(Math.cos(b) * 0.3, 1, Math.sin(b) * 0.3).normalize();
    tri(o.clone().sub(side), o.clone().add(side), m.clone().sub(side), c0, c0, c1, up); tri(m.clone().sub(side), o.clone().add(side), m.clone().add(side), c1, c0, c1, up); tri(m.clone().sub(side), m.clone().add(side), e, c1, c1, c2, up);
    if (bloom && r() < 0.55) { const c = bloom[Math.floor(r() * bloom.length)], s = 0.026 + 0.020 * r(), t = V(r() - 0.5, 1.6, r() - 0.5).normalize(), x = V(1, 0, 0).cross(t).normalize(), y = t.clone().cross(x); for (let k = 0; k < 5; k++) { const q = k * 1.2566, z = q + 0.95, dd = c.map((v) => v * (0.75 + 0.35 * r())); tri(e, e.clone().addScaledVector(x, Math.cos(q) * s).addScaledVector(y, Math.sin(q) * s), e.clone().addScaledVector(x, Math.cos(z) * s).addScaledVector(y, Math.sin(z) * s), [c[0] * 0.8, c[1] * 0.7, c[2] * 0.3], dd, dd, t); } }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); return g;
}
function blades() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.80, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uTime: shared.uTime, uWind: shared.uWind, uCarInv: shared.uCarInv, uCarAt: carAt, uReach: REACH, uSunDir: shared.uSunDir, uRain: shared.uRain });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nuniform float uTime; uniform vec3 uWind; varying vec3 vPos; ${HEAD}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${BEND('0.40')} vPos=(instanceMatrix*vec4(transformed,1.0)).xyz;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vPos; uniform vec3 uSunDir; uniform float uRain;').replace('#include <normal_fragment_begin>', 'vec3 normal=normalize(vNormal+(viewMatrix*vec4(uSunDir,0.0)).xyz*0.35); vec3 nonPerturbedNormal=normal;')
      .replace('#include <opaque_fragment>', 'outgoingLight+=reflectedLight.directDiffuse*vec3(1.2,1.4,0.35)*pow(max(0.0,dot(normalize(vPos-cameraPosition),uSunDir)),3.0);\n#include <opaque_fragment>');
  }; return m;
}

/** Fallen trunks: where, which way, how long and how thick. */
const LOGS = [[64, -352, 0.6, 7.5, 0.34], [30, -347, 1.9, 6, 0.30], [40.5, -389, 2.5, 5.5, 0.26]];
/** Everything that grows or lies under the trees. */
export function buildUnder(shapes: Rocks) {
  const group = new THREE.Group(), r = rng(271), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), n = new THREE.Vector3(), art = ART(), cells: { m: THREE.InstancedMesh; x: number; z: number; all: number }[] = [], rocks: RockBody[] = [], solids: Solid[] = [];
  const lists = new Map<string, { k: number; x: number; z: number; l: THREE.Matrix4[] }>(), S = 40;
  const put = (k: number, x: number, z: number, s: number, tilt = 0.6) => { groundNormal(x, z, n); Q.setFromUnitVectors(UP, n.lerp(UP, 1 - tilt).normalize()).multiply(Q2.setFromAxisAngle(UP, r() * 6.283)); const i = Math.floor(x / S), j = Math.floor(z / S), c = `${k}|${i}|${j}`, e = lists.get(c) ?? { k, x: (i + 0.5) * S, z: (j + 0.5) * S, l: [] }; lists.set(c, e); e.l.push(new THREE.Matrix4().compose(V(x, groundAt(x, z) - 0.02, z), Q, V(s, s * (0.85 + 0.3 * r()), s))); };
  const FERN = 0, GRASS = 2, BUSH = 4, BLOOM = 5, clear = (x: number, z: number) => Math.hypot(x - EMBERS.x, z - EMBERS.z) > 6 && Math.hypot(x - NOOK.x, z - NOOK.z) > 4.5;
  for (let i = 0; i < 210000; i++) {
    const a = r() * 6.283, d = Math.sqrt(r()) * 228, by = i % 5 < 2 ? beside(a, (r() < 0.5 ? -1 : 1) * (2.2 + 17 * r() ** 1.5)) : null, x = by ? by.x : Math.cos(a) * d, z = by ? by.z : -150 + Math.sin(a) * d, t = Math.abs(trail(x, z)), sh = shore(x, z), p = path(x, z); if (sh < 0.5 || p < 2.6 || !clear(x, z) || (z < FALL.z + 8 && Math.abs(x - FALL.x) < 30)) continue;
    const ax = x - HOME.x, az = z - HOME.z, al = ax * 0.275 + az * 0.961, open = al > -9 && al < 22 && Math.abs(ax * 0.961 - az * 0.275) < 6.5 + al * 0.12; // nothing tall between the lobby camera and the car
    const w = woods(x, z), patch = noise2(x * 0.05 + 4, z * 0.05) + 0.5 * noise2(x * 0.17, z * 0.17), q = r(), md = Math.hypot(x - MEADOW.x, z - MEADOW.z) < MEADOW.r + 4;
    if (t > 2.15 && t < 3.1 && q > 0.45 && patch > -0.35) { put(GRASS + 1, x, z, 0.38 + 0.34 * r()); continue; } // the ragged edge of the track
    if (t < 3.1) { if (t < 0.42 && patch > 0.05 && q < 0.5 && footing(x, z, groundAt(x, z)).mud < 0.2) put(GRASS + 1, x, z, 0.45 + 0.3 * r()); continue; }
    if (open) { if (t < 9 ? q < 0.5 : q < 0.7) put(GRASS + 1, x, z, 0.5 + 0.35 * r()); continue; }
    if (md) { if (q < 0.62) put(GRASS + (q < 0.3 ? 0 : 1), x, z, 0.75 + 0.55 * r()); else if (q < 0.80 && patch > -0.1) put(BLOOM, x, z, 0.8 + 0.5 * r()); continue; }
    if (w > 0.35) { if (patch > 0.02 && q < 0.48) put(FERN + (q < 0.24 ? 0 : 1), x, z, 0.62 + 0.62 * r()); else if (q > 0.965 && t > 5) put(BUSH, x, z, 0.8 + 0.8 * r()); else if (patch < -0.25 && q < 0.22) put(GRASS + 1, x, z, 0.6 + 0.4 * r()); }
    else if (q < 0.55) put(GRASS + (q < 0.25 ? 0 : 1), x, z, (sh < 4 ? 1.0 : 0.7) + 0.5 * r()); else if (q < 0.63) put(FERN, x, z, 0.6 + 0.5 * r()); else if (q > 0.978 && t > 5 && p > 5) put(BUSH, x, z, 0.8 + 0.7 * r()); else if (q > 0.955) put(BLOOM, x, z, 0.7 + 0.4 * r());
  }
  const move = BEND('0.24'), leafy = (map: THREE.Texture, tint: string) => { const m = foliage(map, tint, true, { head: HEAD, move, thin: 0.6, fine: 0.12 }), was = m.onBeforeCompile; m.onBeforeCompile = (sh, x) => { was.call(m, sh, x); sh.uniforms.uReach = REACH; }; m.customProgramCacheKey = () => 'under' + tint; return m; };
  const dark = shade(art.fern, true, HEAD, move), was = dark.onBeforeCompile; dark.onBeforeCompile = (sh, x) => { was.call(dark, sh, x); sh.uniforms.uReach = REACH; sh.uniforms.uCarAt = carAt; };
  const green = leafy(art.fern, 'vec3(0.62,0.70,0.44)'), bushy = leafy(art.beech, 'vec3(0.66,0.80,0.46)'), grassy = blades(), geo = [fern(1, true), fern(2, true), tuft(1, 30, 0.62, 0.24), tuft(2, 34, 0.34, 0.30), bush(1), tuft(3, 16, 0.55, 0.32, [[0.85, 0.80, 0.66], [0.80, 0.62, 0.08], [0.42, 0.26, 0.62], [0.80, 0.76, 0.70]])];
  for (const e of lists.values()) { const m = new THREE.InstancedMesh(geo[e.k], e.k < 2 ? green : e.k === 4 ? bushy : grassy, e.l.length); e.l.forEach((q, i) => m.setMatrixAt(i, q)); m.receiveShadow = true; if (e.k < 2 || e.k === 4) { m.customDepthMaterial = dark; m.castShadow = e.k === 4; } m.computeBoundingSphere(); group.add(m); cells.push({ m, x: e.x, z: e.z, all: e.l.length }); }

  /* Mossy boulders, in small groups in the woods, along the river, and piled beside the waterfall. */
  const stones = new Map<string, { big: boolean; v: number; l: THREE.Matrix4[] }>();
  const rock = (x: number, z: number, s: number, free = true, y0?: number) => {
    if (free && (Math.abs(trail(x, z)) < 4.2 + s || path(x, z) < 4 + s || !clear(x, z) || deck(x, z) > 0)) return; const v = Math.floor(r() * 5), yaw = r() * 6.283, scale = V(s * (0.9 + r() * 0.5), s * (0.8 + r() * 0.4), s * (0.9 + r() * 0.5)), y = (y0 ?? groundAt(x, z)) - scale.y * 0.30, big = s > 0.8;
    const k = big ? `b${v}|${Math.floor(x / 130)}|${Math.floor(z / 130)}` : `s${v % shapes.pebbles.length}|${Math.floor(x / 90)}|${Math.floor(z / 90)}`, e = stones.get(k) ?? { big, v: big ? v : v % shapes.pebbles.length, l: [] }; stones.set(k, e); e.l.push(new THREE.Matrix4().compose(V(x, y, z), Q.setFromAxisAngle(UP, yaw), scale)); if (s > 0.42) rocks.push({ x, y, z, r: s, yaw, variant: v, scale });
  };
  for (let i = 0; i < 46; i++) { const a = r() * 6.283, d = 30 + 190 * Math.sqrt(r()), x = Math.cos(a) * d, z = -150 + Math.sin(a) * d, s = 0.8 + 1.7 * r() * r(); if (shore(x, z) < 4 || woods(x, z) < 0.2) continue; rock(x, z, s); for (let k = 0; k < 4; k++) { const b = r() * 6.283, e = s * (1.1 + r()); rock(x + Math.cos(b) * e, z + Math.sin(b) * e, s * (0.18 + 0.35 * r())); } }
  for (let z = FALL.z + 6; z < 150; z += 2.1 + r() * 3) { if (Math.abs(z - FORD.z) < 9) continue; const s = r() < 0.5 ? -1 : 1; for (let x = 20 - 60 * s, q = 0; q < 260; q++, x += s * 1) if (shore(x, z) < 0.6 + r() * 1.4) { rock(x + s * r() * (r() < 0.25 ? 3 : 0.8), z, 0.16 + 0.95 * r() ** 2.4); break; } }
  for (const s of [-1, 1]) for (let i = 0; i < 26; i++) { const u = r(), x = FALL.x + s * (4.6 + 21 * u ** 1.3), z = FALL.z - 1.6 + 9 * ((x - FALL.x) / 30) ** 2 + 2.6 * r(); rock(x, z, 0.8 + 1.5 * r() * (1 - 0.5 * u), false); }
  for (const [x, z, s] of [[FALL.x - 4.9, FALL.z - 3.4, 1.7], [FALL.x + 4.9, FALL.z - 3.2, 1.6], [FALL.x - 3.6, FALL.z + 1.6, 0.95], [FALL.x + 3.9, FALL.z + 2.0, 1.1], [FALL.x - 5.6, FALL.z + 3.6, 1.2], [FALL.x + 6.4, FALL.z + 5.0, 0.9]]) rock(x, z, s, false);
  const mossy = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 });
  mossy.onBeforeCompile = (sh) => {
    sh.uniforms.uNoise = shared.uNoise; sh.uniforms.uRain = shared.uRain;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vR,vRN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvR=(instanceMatrix*vec4(position,1.0)).xyz; vRN=normalize(mat3(instanceMatrix)*normal);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vR,vRN; uniform sampler2D uNoise; uniform float uRain;').replace('#include <color_fragment>', `#include <color_fragment>
vec3 w=abs(vRN); w/=w.x+w.y+w.z; vec4 g=texture2D(uNoise,vR.zy*vec2(0.14,0.3))*w.x+texture2D(uNoise,vR.xz*0.16)*w.y+texture2D(uNoise,vR.xy*vec2(0.14,0.3))*w.z, f=texture2D(uNoise,vR.xz*0.9+vR.y*0.7); float grey=dot(diffuseColor.rgb,vec3(0.4,0.4,0.2));
float cap=smoothstep(0.30,0.62,vRN.y*0.75+(g.g-0.5)*1.1+0.10); diffuseColor.rgb=mix(vec3(grey)*vec3(0.60,0.60,0.56)*(0.45+0.9*g.a),mix(vec3(0.034,0.056,0.012),vec3(0.112,0.158,0.034),f.a*0.6+g.a*0.4),cap*0.92)*(1.0-0.3*uRain);`)
      .replace('#include <normal_fragment_maps>', 'normal=normalize(normal+(viewMatrix*vec4((g.rga-0.5)*vec3(1.1,0.3,1.1)+(f.rga-0.5)*0.5*cap,0.0)).xyz);');
  };
  const large = shapes.rocks.map(rockGeometry), little = shapes.pebbles.map(rockGeometry); stones.forEach(({ big, v, l }) => { const m = new THREE.InstancedMesh((big ? large : little)[v], mossy, l.length); l.forEach((q, i) => m.setMatrixAt(i, q)); m.castShadow = m.receiveShadow = true; m.computeBoundingSphere(); group.add(m); });

  /* The track's own litter: loose stones and clods kicked to its edges, and tufts of grass leaning over them. */
  { const geo0 = new THREE.IcosahedronGeometry(1, 0), at0 = geo0.attributes.position, warp = new Map<string, number>(), col = new THREE.Color(); for (let i = 0; i < at0.count; i++) { const k = [at0.getX(i), at0.getY(i), at0.getZ(i)].map((v) => v.toFixed(2)).join(), f = warp.get(k) ?? 0.72 + 0.5 * r(); warp.set(k, f); at0.setXYZ(i, at0.getX(i) * f, at0.getY(i) * f * 0.7, at0.getZ(i) * f); } geo0.computeVertexNormals();
    const bits = new Map<string, { x: number; z: number; l: THREE.Matrix4[]; c: number[] }>();
    for (let i = 0; i < 15000; i++) {
      const a = r() * 6.283, u = r(), off = (r() < 0.5 ? -1 : 1) * (u < 0.62 ? 1.75 + 1.25 * r() : u < 0.85 ? 0.5 * r() : 3 * r()), p = beside(a, off), many = noise2(p.x * 0.09 + 3, p.z * 0.09) + 0.6 * noise2(p.x * 0.4, p.z * 0.4); if (many < -0.1 + 0.3 * r() || deck(p.x, p.z) > -1e5 || shore(p.x, p.z) < 0.5) continue;
      const s = 0.016 + 0.062 * r() ** 4, i0 = Math.floor(p.x / 30), j0 = Math.floor(p.z / 30), k = `${i0}|${j0}`, e = bits.get(k) ?? { x: (i0 + 0.5) * 30, z: (j0 + 0.5) * 30, l: [], c: [] }; bits.set(k, e);
      e.l.push(new THREE.Matrix4().compose(V(p.x, groundAt(p.x, p.z) + s * 0.12, p.z), Q.setFromEuler(new THREE.Euler(r() * 0.6, r() * 6.28, r() * 0.6)), V(s * (0.8 + 0.6 * r()), s, s * (0.8 + 0.6 * r())))); const g = 0.10 + 0.20 * r(), soil = r() < 0.4; col.setRGB(g * (soil ? 0.95 : 1), g * (soil ? 0.66 : 0.92), g * (soil ? 0.42 : 0.79)); e.c.push(col.r, col.g, col.b);
    }
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.88, flatShading: true }); for (const e of bits.values()) { const m = new THREE.InstancedMesh(geo0, mat, e.l.length); e.l.forEach((q, i) => m.setMatrixAt(i, q)); m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(e.c), 3); m.receiveShadow = true; m.computeBoundingSphere(); group.add(m); cells.push({ m, x: e.x, z: e.z, all: e.l.length }); } }

  /* Fallen trunks and stumps, half given back to the moss. */
  { const g = new Grow(), lie = (x: number, z: number, yaw: number, L: number, R: number) => {
      const s = Math.sin(yaw), c = Math.cos(yaw), pts: THREE.Vector3[] = [], rad: number[] = []; for (let i = 0; i <= 6; i++) { const f = i / 6 - 0.5, X = x + s * f * L, Z = z + c * f * L; pts.push(V(X, groundAt(X, Z) + R * 0.62, Z)); rad.push(R * (1.08 - 0.22 * (i / 6))); } const mid = (groundAt(x - s * L * 0.4, z - c * L * 0.4) + groundAt(x + s * L * 0.4, z + c * L * 0.4)) / 2 + R * 0.6; for (const p of pts) p.y = p.y * 0.35 + mid * 0.65; g.limb(pts, rad, 12, r());
      for (const e of [0, 6]) { const o = g.P.length / 3, d = V(s, 0, c).multiplyScalar(e ? 1 : -1); g.point(pts[e], d, 0.9, 0.5, [-1, 0, 1]); for (let k = 0; k <= 12; k++) { const a = k / 12 * 6.283; g.point(pts[e].clone().add(V(c * Math.cos(a), 0, -s * Math.cos(a)).multiplyScalar(rad[e])).add(V(0, Math.sin(a) * rad[e], 0)), d, 0.8 + 0.15 * (k % 2), 0.52, [-1, 0, 1]); if (k) g.I.push(o, o + k, o + k + 1); } }
      for (let k = 0; k < 4; k++) { const f = r() - 0.5, p = V(x + s * f * L, mid, z + c * f * L), a = r() * 6.28; g.limb([p, p.clone().add(V(Math.cos(a) * 0.7, 0.45 + 0.5 * r(), Math.sin(a) * 0.7))], [R * 0.25, 0.02], 5); } solids.push({ x, y: mid, z, hx: R * 0.9, hy: R * 0.95, hz: L / 2, yaw }); };
    for (const [x, z, a, L, R] of LOGS) lie(x, z, a, L, R); for (let i = 0, k = 0; i < 900 && k < 34; i++) { const a = r() * 6.283, d = 215 * Math.sqrt(r()), x = Math.cos(a) * d, z = -150 + Math.sin(a) * d; if (woods(x, z) < 0.4 || Math.abs(trail(x, z)) < 8 || Math.abs(trail(x, z)) > 40 || shore(x, z) < 6 || path(x, z) < 9) continue; k++; lie(x, z, r() * 6.283, 4.5 + 5 * r(), 0.22 + 0.2 * r()); }
    // Roots that cross the track where the old trees stand close, worn smooth by wheels.
    for (let i = 0, k = 0; i < 400 && k < 30; i++) { const a = r() * 6.283, s = r() < 0.5 ? -1 : 1, p = beside(a, s * 4.5); if (woods(p.x, p.z) < 0.3 || shore(p.x, p.z) < 12 || footing(p.x, p.z, groundAt(p.x, p.z)).mud > 0.3) continue; k++; const n0 = 1 + Math.floor(r() * 3); for (let j = 0; j < n0; j++) { let b = a + (j - 1) * 0.004 + r() * 0.002, off = s * 4.6; const pts: THREE.Vector3[] = [], rad: number[] = [], L = 2.2 + 3.6 * r(), R = 0.035 + 0.045 * r(); for (let q = 0; q <= 9; q++) { const o = beside(b, off); pts.push(V(o.x, groundAt(o.x, o.z) + R * (0.15 + 0.5 * Math.sin(q * 1.7 + j)) - (q === 9 ? 0.05 : 0), o.z)); rad.push(R * (1.1 - 0.85 * q / 9)); off -= s * L / 9; b += (r() - 0.5) * 0.0045; } g.limb(pts, rad, 6, r()); } }
    const m = new THREE.InstancedMesh(g.build(), foliage(art.beech, 'vec3(1.0)', true, { move: 'transformed+=0.0*uTime;', moss: 0.40 }), 1); m.setMatrixAt(0, new THREE.Matrix4()); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; group.add(m); }

  let share = 1; const at = new THREE.Vector2(1e6, 1e6);
  const update = (x: number, z: number) => { if (Math.hypot(x - at.x, z - at.y) < 4) return; at.set(x, z); for (const c of cells) c.m.visible = Math.hypot(Math.max(0, Math.abs(c.x - x) - S / 2), Math.max(0, Math.abs(c.z - z) - S / 2)) < REACH.value; };
  const density = (k: number) => { share = k; REACH.value = 88 * (0.45 + 0.55 * k); for (const c of cells) c.m.count = Math.ceil(c.all * (share < 0.5 ? 0.42 : 0.25 + 0.75 * share)); const { x, y } = at; at.set(1e6, 1e6); update(x, y); };
  update(HOME.x, HOME.z); return { group, rocks, solids, density, update };
}
