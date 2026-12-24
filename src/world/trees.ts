import * as THREE from 'three';
import { FALL, forestParts, HOME, MEADOW, OAK, LOOKOUT, path, shore, trail, woods } from './forestland';
import { SIZE, X0, Z0 } from './land';
import { noise2, rng } from './noise';
import { shared } from './shared';
import { groundAt } from './terrain';

/** Trees nearer than this are drawn with every branch, the others in a simpler shape. */
const NEAR = { value: 72 }, FULL = 72; let want = FULL;
/** Where the car is, so that whatever hangs between it and the camera can be thinned out. */
export const carAt = { value: new THREE.Vector3(0, -1e4, 0) }, /** 1 while driving; in the lobby nothing is thinned */ clearing = { value: 0 };
/** The atlas: foliage in the left part, bark in the right. */
const LEAF = 0.68, BARK = 0.74;

/** Paint a sprite, then give the clear pixels the average colour, so that no dark rim shows when it is drawn small. */
function atlas(foliage: (c: CanvasRenderingContext2D, W: number, H: number, r: () => number) => void, bark: [number, number, number], rough: number, seed: number) {
  const W = 1024, H = 512, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const c = cv.getContext('2d', { willReadFrequently: true })!, r = rng(seed); c.lineCap = 'round';
  c.save(); c.beginPath(); c.rect(0, 0, W * LEAF, H); c.clip(); foliage(c, W * LEAF, H, r); c.restore();
  const im = c.getImageData(0, 0, W, H), d = im.data; let R = 0, G = 0, B = 0, n = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200) { R += d[i]; G += d[i + 1]; B += d[i + 2]; n++; }
  R /= n; G /= n; B /= n; const x0 = Math.floor(W * (BARK - 0.03));
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const k = (y * W + x) * 4;
    if (x >= x0) { // bark: long plates between furrows, tiling upwards
      const u = (x - x0) / (W - x0) * 6, v = y / H * 8, a = noise2(u * 3.2 + 0.5 * noise2(u * 2, v * 2, 8), v, 8), b = noise2(u * 9, v * 4, 32), g = Math.min(1, Math.abs(a) * 3.4), s = (0.30 + 0.70 * Math.pow(g, rough)) * (0.85 + 0.35 * b); d[k] = bark[0] * s; d[k + 1] = bark[1] * s; d[k + 2] = bark[2] * s; d[k + 3] = 255;
    } else if (d[k + 3] < 200) { const q = d[k + 3] / 200; d[k] = R + (d[k] - R) * q; d[k + 1] = G + (d[k + 1] - G) * q; d[k + 2] = B + (d[k + 2] - B) * q; }
  }
  const t = new THREE.DataTexture(new Uint8Array(d.buffer), W, H); t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.wrapS = THREE.ClampToEdgeWrapping; t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}
/** A flat spray of fir: a stem, twigs growing forwards from it, and needles on every twig, with air between them. The stem starts at y = 0. */
const spray = (c: CanvasRenderingContext2D, W: number, H: number, r: () => number) => {
  const X = W / 2, col = (l: number) => `rgb(${(50 + 50 * l) | 0},${(80 + 68 * l) | 0},${(44 + 28 * l) | 0})`;
  const twig = (x: number, y: number, a: number, L: number, l0: number) => {
    c.strokeStyle = '#5a4632'; c.lineWidth = 2; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * L * 0.9, y + Math.sin(a) * L * 0.9); c.stroke();
    const n = Math.max(3, Math.round(L / 3.4)); for (let i = 0; i <= n; i++) { const f = i / n, px = x + Math.cos(a) * L * f, py = y + Math.sin(a) * L * f; for (const s of [-1, 1]) { const b = a + s * (0.85 + r() * 0.3) * (1 - 0.45 * f), k = (8 + 4.5 * r()) * (1 - 0.35 * f), l = Math.min(1, Math.max(0, l0 * 0.5 + 0.5 * f + (r() - 0.5) * 0.5)); c.strokeStyle = col(l); c.lineWidth = 2.5; c.beginPath(); c.moveTo(px, py); c.lineTo(px + Math.cos(b) * k, py + Math.sin(b) * k); c.stroke(); } }
  };
  for (let y = 26, i = 0; y < H - 34; y += 17 + r() * 5, i++) { const s = i % 2 ? 1 : -1, f = y / H, L = W * 0.52 * Math.pow(1 - f, 0.72) * Math.min(1, 0.40 + f * 3) * (0.72 + 0.36 * r()), a = Math.PI / 2 - s * (0.98 - 0.30 * f + (r() - 0.5) * 0.18); twig(X, y, a, L, f);
    for (let k = 1, t = r() < 0.5 ? 1 : -1; k < 5; k++, t = -t) { const q = 0.12 + k * 0.17 + (r() - 0.5) * 0.06, l = L * 0.42 * (1 - q * 0.8); if (l > 16) twig(X + Math.cos(a) * L * q, y + Math.sin(a) * L * q, a + t * 0.62, l, f * 0.6 + q * 0.4); } }
  c.strokeStyle = '#4c3826'; c.lineWidth = 6; c.beginPath(); c.moveTo(X, 0); c.lineTo(X, H * 0.6); c.stroke(); twig(X, H * 0.35, Math.PI / 2, H * 0.62, 0.5);
};
/** A spray of beech leaves on thin twigs. */
const leaves = (c: CanvasRenderingContext2D, W: number, H: number, r: () => number) => {
  const X = W / 2; c.strokeStyle = '#57452f';
  const list: number[][] = []; for (let i = 0; i < 15; i++) { const a = Math.PI * (0.06 + 0.88 * ((i + r()) / 15)), L = H * (0.55 + 0.38 * r()), n = 7; let x = X, y = 6, b = a; c.lineWidth = 4; for (let k = 1; k <= n; k++) { b += (r() - 0.5) * 0.35; const u = x + Math.cos(b) * L / n * (W / H * 0.72), v = y + Math.sin(b) * L / n; c.lineWidth = 5 * (1 - k / n) + 1.2; c.beginPath(); c.moveTo(x, y); c.lineTo(u, v); c.stroke(); x = u; y = v; for (let q = 0; q < 3; q++) list.push([x + (r() - 0.5) * 26, y + (r() - 0.5) * 26, b + (r() - 0.5) * 2.4, 15 + r() * 13, r()]); } }
  for (const [x, y, a, s, l] of list) { c.save(); c.translate(x, y); c.rotate(a); c.fillStyle = `rgb(${(70 + 62 * l) | 0},${(104 + 58 * l) | 0},${(34 + 20 * l) | 0})`; c.beginPath(); c.moveTo(-s, 0); c.quadraticCurveTo(-s * 0.1, -s * 0.78, s * 1.05, 0); c.quadraticCurveTo(-s * 0.1, s * 0.78, -s, 0); c.fill(); c.strokeStyle = `rgba(${(120 + 60 * l) | 0},${(150 + 50 * l) | 0},70,.7)`; c.lineWidth = 1.3; c.beginPath(); c.moveTo(-s, 0); c.lineTo(s * 0.9, 0); c.stroke(); c.restore(); }
};
/** A fern frond: a long tapering feather of narrow leaflets with gaps between them. */
const frond = (c: CanvasRenderingContext2D, W: number, H: number, r: () => number) => {
  const X = W / 2; c.strokeStyle = '#7c7a3c'; c.lineWidth = 7; c.beginPath(); c.moveTo(X, 0); c.lineTo(X, H * 0.9); c.stroke();
  for (let y = 60, i = 0; y < H - 8; i++) { const f = y / H, gap = 27 * (1 - 0.72 * f * f), L = W * 0.48 * Math.min(1, 0.5 + f * 2.4) * Math.pow(1 - f, 0.62) * 1.15 * (0.94 + 0.1 * r()), wide = gap * 0.46, l = r(); y += gap;
    for (const s of [-1, 1]) { const a = Math.PI / 2 - s * (1.34 - 0.40 * f), n = Math.max(3, Math.round(L / (wide * 0.62))), C = Math.cos(a), N = Math.sin(a), y0 = y + s * gap * 0.22; c.strokeStyle = '#74803a'; c.lineWidth = 2; c.beginPath(); c.moveTo(X, y0); c.lineTo(X + C * L, y0 + N * L); c.stroke();
      for (let k = 0; k < n; k++) { const q = k / n, w = wide * Math.pow(1 - q, 0.55) * Math.min(1, 0.55 + q * 4), g = l * 0.6 + r() * 0.4; c.fillStyle = `rgb(${(60 + 40 * g + 30 * f) | 0},${(106 + 44 * g + 24 * f) | 0},${(40 + 18 * g) | 0})`; for (const t of [-1, 1]) { const b = a + t * 1.12; c.beginPath(); c.ellipse(X + C * L * q + Math.cos(b) * w * 0.55, y0 + N * L * q + Math.sin(b) * w * 0.55, w * 0.62, wide * 0.27, b, 0, 6.3); c.fill(); } } } }
};
export const ART = (() => { let made: { fir: THREE.Texture; beech: THREE.Texture; fern: THREE.Texture } | null = null; return () => (made ??= { fir: atlas(spray, [128, 102, 82], 0.7, 5), beech: atlas(leaves, [132, 126, 112], 0.32, 6), fern: atlas(frond, [110, 90, 70], 0.7, 7) }); })();

/** Collects trunk and foliage. `part`: x is -1 on wood, else how far out along the branch; y a random number; z how shaded it is, 0 deep inside to 1 at the rim. */
export class Grow {
  P: number[] = []; N: number[] = []; U: number[] = []; K: number[] = []; I: number[] = [];
  point(p: THREE.Vector3, n: THREE.Vector3, u: number, v: number, k: [number, number, number]) { this.P.push(p.x, p.y, p.z); this.N.push(n.x, n.y, n.z); this.U.push(u, v); this.K.push(...k); return this.P.length / 3 - 1; }
  /** A round limb through points of falling thickness. */
  limb(pts: THREE.Vector3[], r: number[], seg: number, id = 0) {
    const t = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), n = new THREE.Vector3(), p = new THREE.Vector3(); let run = 0;
    pts.forEach((q, i) => {
      if (i) run += q.distanceTo(pts[i - 1]); t.copy(pts[Math.min(i + 1, pts.length - 1)]).sub(pts[Math.max(0, i - 1)]).normalize(); a.set(Math.abs(t.y) > 0.9 ? 1 : 0, Math.abs(t.y) > 0.9 ? 0 : 1, 0).cross(t).normalize(); b.crossVectors(t, a);
      for (let k = 0; k <= seg; k++) { const w = k / seg * 6.2832, f = 1 - Math.abs((k / seg) * 2 - 1), root = i === 0 && pts.length > 4 ? 1 + 0.35 * Math.sin(w * 4 + id) : 1; n.copy(a).multiplyScalar(Math.cos(w)).addScaledVector(b, Math.sin(w)); p.copy(q).addScaledVector(n, r[i] * root); const o = this.point(p, n, BARK + (0.995 - BARK) * f, run * 0.32, [-1, id, 1]); if (i && k) this.I.push(o - seg - 2, o - seg - 1, o - 1, o - 1, o - seg - 1, o); }
    });
  }
  /** One leafy spray, bent downwards along its length. */
  bough(from: THREE.Vector3, yaw: number, L: number, W: number, up: number, sag: number, segs: number, id: number, lift = 0.62, shade = 1, fold = 0.36) {
    const c = Math.cos(yaw), s = Math.sin(yaw), start = this.P.length / 3, v = new THREE.Vector3(), n = new THREE.Vector3();
    for (let i = 0; i <= segs; i++) { const f = i / segs, d = L * f, h = up * d - sag * d * f * (0.55 + 0.6 * f); for (const e of [-1, 0, 1]) { v.set(from.x + c * d - s * e * W, from.y + h - (e ? W * fold : 0), from.z + s * d + c * e * W); n.set(c * lift - s * e * 0.42, 0.9, s * lift + c * e * 0.42).normalize(); this.point(v, n, LEAF * (0.5 + 0.495 * e), 0.004 + f * 0.99, [Math.max(0.001, f), id, shade]); } if (i) { const q = start + i * 3; for (const k of [0, 1]) this.I.push(q - 3 + k, q - 2 + k, q + k, q + k, q - 2 + k, q + 1 + k); } }
  }
  /** A flat card of leaves with its own facing; `n` is the way light falls on it. */
  card(at: THREE.Vector3, x: THREE.Vector3, y: THREE.Vector3, n: THREE.Vector3, id: number, shade: number) { const o = this.P.length / 3, p = new THREE.Vector3(); for (const [a, b] of [[-1, 0], [1, 0], [-1, 1], [1, 1]]) { p.copy(at).addScaledVector(x, a).addScaledVector(y, b); this.point(p, n, LEAF * (0.5 + 0.49 * a), 0.005 + 0.985 * b, [0.2 + 0.8 * b, id, shade]); } this.I.push(o, o + 1, o + 2, o + 2, o + 1, o + 3); }
  build() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.U, 2)); g.setAttribute('part', new THREE.Float32BufferAttribute(this.K, 3)); g.setIndex(this.I); return g; }
}
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** A fir or pine. `bare` is how much of the trunk carries only dead twigs, `girth` how wide the lowest boughs reach. */
function fir(seed: number, full: boolean, H: number, bare: number, girth: number, R: number) {
  const r = rng(seed * 97 + 5), g = new Grow(), lean = (r() - 0.5) * 0.5, turn = r() * 6.28, mid = (f: number) => V(Math.cos(turn) * lean * f * f, H * f, Math.sin(turn) * lean * f * f), n = full ? 7 : 2;
  const pts: THREE.Vector3[] = [], rad: number[] = []; if (full) { pts.push(V(0, -0.5, 0), V(0, 0.12, 0), V(0, 0.55, 0)); rad.push(R * 1.9, R * 1.55, R * 1.12); } for (let i = full ? 1 : 0; i <= n; i++) { pts.push(mid(i / n)); rad.push(Math.max(0.02, R * (1 - 0.93 * i / n))); } g.limb(pts, rad, full ? 9 : 4, r());
  const whorls = full ? Math.round(H * (1 - bare) * 1.7) : 10;
  for (let w = 0; w < whorls; w++) {
    const t = w / (whorls - 1), f = bare + (0.985 - bare) * Math.pow(t, 0.88), at = mid(f), reach = girth * (Math.pow(1 - t, 0.72) * (0.42 + 0.58 * Math.min(1, t * 5 + 0.25)) * (0.88 + 0.16 * Math.sin(w * 2.3 + seed)) + 0.13), m = full ? Math.round(8 - 3 * t) : 5;
    for (let b = 0; b < m; b++) { const a = (b + (w % 2) * 0.5 + (r() - 0.5) * 0.6) / m * 6.283 + w * 0.37, L = reach * (0.72 + r() * 0.5) * (full ? 1 : 1.08); g.bough(at.clone().add(V(0, (r() - 0.5) * 0.3, 0)), a, L, L * (full ? 0.42 + 0.08 * r() : 0.62) + 0.05, (full ? 0.50 * t - 0.02 : 0.40 * t - 0.12) + (r() - 0.5) * 0.18, (0.60 - 0.30 * t) * (0.8 + 0.5 * r()), full ? 3 : 1, r(), 0.62, 0.35 + 0.65 * t); }
  }
  if (full) for (let i = 0; i < 9; i++) { const f = 0.12 + bare * 0.95 * r(), a = r() * 6.28, L = 0.35 + r() * 0.9, p = mid(f); g.limb([p, p.clone().add(V(Math.cos(a) * L, L * (r() - 0.55) * 0.5, Math.sin(a) * L))], [0.035, 0.008], 3, r()); } // dead twigs
  return g.build();
}
/** A leafy tree with a mossy trunk that forks into a round crown. */
function beech(seed: number, full: boolean, H: number, wide: number, R: number, first: number) {
  const r = rng(seed * 131 + 9), g = new Grow(), top = V((r() - 0.5) * 1.2, H * 0.80, (r() - 0.5) * 1.2), mid = (f: number) => V(top.x * f * f + 0.18 * Math.sin(f * 5 + seed), top.y * f, top.z * f * f + 0.18 * Math.cos(f * 4 + seed));
  const pts: THREE.Vector3[] = full ? [V(0.18 * Math.sin(seed), -0.5, 0.18 * Math.cos(seed)), mid(0.015), mid(0.055)] : [], rad: number[] = full ? [R * 2.2, R * 1.7, R * 1.15] : []; for (let i = full ? 1 : 0; i <= (full ? 7 : 2); i++) { const f = i / (full ? 7 : 2); pts.push(mid(f)); rad.push(Math.max(0.03, R * (1 - 0.88 * f))); } g.limb(pts, rad, full ? 10 : 4, r());
  const puffs: [THREE.Vector3, number][] = [[mid(1).add(V(0, H * 0.06, 0)), wide * 0.55]], limbs = full ? 9 : 5;
  for (let i = 0; i < limbs; i++) { const f = first + (0.95 - first) * (i / limbs), a = i * 2.4 + r() * 0.7, L = wide * (0.62 + 0.4 * r()) * (1 - 0.45 * (f - first)), p = mid(f), q = p.clone().add(V(Math.cos(a) * L * 0.5, L * 0.42, Math.sin(a) * L * 0.5)), e = p.clone().add(V(Math.cos(a) * L, L * (0.58 + 0.25 * r()), Math.sin(a) * L)); if (full) g.limb([p, q, e], [R * 0.42 * (1.2 - f), R * 0.26 * (1.2 - f), 0.02], 5, r()); puffs.push([e, wide * (0.40 + 0.18 * r())], [q, wide * 0.30]); }
  const heart = V(top.x * 0.6, H * 0.66, top.z * 0.6);
  for (const [c, s] of puffs) for (let i = 0; i < (full ? 15 : 4); i++) {
    const y = 1 - 2 * r(), a = r() * 6.283, k = Math.sqrt(1 - y * y), d = V(Math.cos(a) * k, y * 0.72, Math.sin(a) * k), at = c.clone().addScaledVector(d, s * (0.35 + 0.55 * r())), out = at.clone().sub(heart), rim = Math.min(1, out.length() / (wide * 1.15)), size = (full ? 0.62 + 0.36 * r() : 1.25 + 0.5 * r()) * (0.6 + wide * 0.13); out.normalize();
    const y1 = d.clone().multiplyScalar(0.8).add(V((r() - 0.5) * 0.9, 0.15 + (r() - 0.5) * 0.9, (r() - 0.5) * 0.9)).normalize(), x1 = V(r() - 0.5, r() - 0.5, r() - 0.5).cross(y1).normalize(); out.y += 0.35; out.normalize(); g.card(at.addScaledVector(y1, -size * 0.8), x1.multiplyScalar(size), y1.multiplyScalar(size * 1.6), out, r(), 0.30 + 0.70 * rim * (0.6 + 0.4 * Math.max(0, out.y)));
  }
  return g.build();
}

const at = { value: new THREE.Vector2(1e6, 1e6) };
/** Movement in the wind, and where the detailed shape hands over to the simple one. The same is used for picture and shadow. */
const HAND = (near: boolean) => /* glsl */ `vec2 treeAt=vec2(instanceMatrix[3][0],instanceMatrix[3][2]); ${near ? '' : 'if(distance(treeAt,uTreeAt)<uTreeNear) transformed*=0.0;'}
float bendK=transformed.y*transformed.y*0.00075*(0.25+uWind.x+0.9*uWind.z); transformed.xz+=vec2(0.8,-0.6)*bendK*(1.0+0.7*sin(uTime*(1.1+0.5*uWind.z)+treeAt.x*0.4+treeAt.y*0.3)); ${near ? 'if(part.x>0.0) transformed+=vec3(0.018,0.034,0.018)*part.x*(0.25+uWind.x+uWind.z)*sin(uTime*(2.1+1.2*uWind.x)+part.y*40.0+treeAt.x+vec3(0.0,1.7,3.1));' : ''}`;
const HEAD = 'attribute vec3 part; uniform float uTime,uTreeNear; uniform vec3 uWind; uniform vec2 uTreeAt;';
/** Cut away what hangs between the camera and the car, in a fine grain that melts into the picture. */
export const CLEAR_GLSL = /* glsl */ `
uniform vec3 uCarAt; uniform float uClear; float grain(vec2 p){ return fract(sin(dot(floor(p),vec2(12.9898,78.233)))*43758.5453); }
void clearView(vec3 w){ if(uClear<0.5) return; vec3 a=uCarAt+vec3(0.0,0.6,0.0)-cameraPosition; float l=length(a); if(l<70.0){ a/=l; float t=dot(w-cameraPosition,a); if(t>0.0&&t<l-1.5){ float d=length(w-cameraPosition-a*t), R=mix(2.4,8.0,t/l); if(smoothstep(R*0.62,R,d)<grain(gl_FragCoord.xy)) discard; } } }`;
/** Leaves: cut from the atlas, lit from both sides, glowing when the sun is behind them. `moss` greens the lower trunk. */
export function foliage(map: THREE.Texture, tint: string, near: boolean, o: { head?: string; move?: string; thin?: number; moss?: number; /** how much fuller it is drawn far away */ fine?: number } = {}) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.86, side: THREE.DoubleSide, alphaTest: 0.5, alphaToCoverage: true });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uNoise: shared.uNoise, uTime: shared.uTime, uWind: shared.uWind, uSunDir: shared.uSunDir, uCarInv: shared.uCarInv, uHead: shared.uHead, uTail: shared.uTail, uRain: shared.uRain, uTreeAt: at, uTreeNear: NEAR, uCarAt: carAt, uClear: clearing, uArt: { value: map } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${HEAD} ${o.head ?? ''} varying vec3 vK,vPos,vHue; varying vec2 vU;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvK=part; vU=uv; ${o.move ?? HAND(near)}\nvPos=(modelMatrix*instanceMatrix*vec4(transformed,1.0)).xyz; { vec2 q=vec2(instanceMatrix[3][0],instanceMatrix[3][2]); vHue=vec3(fract(sin(dot(q,vec2(12.9898,78.233)))*43758.5453),fract(sin(dot(q,vec2(39.3,11.1)))*9631.7),position.y); }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vK,vPos,vHue; varying vec2 vU; uniform sampler2D uNoise,uArt; uniform vec3 uSunDir; uniform float uRain;${CLEAR_GLSL}`)
      .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
clearView(vPos); vec4 art=texture2D(uArt,vU); vec2 fw=fwidth(vU)*vec2(1024.0,512.0); float mip=max(0.0,log2(max(fw.x,fw.y)));
if(vK.x<0.0){ vec4 n=texture2D(uNoise,vec2(vPos.x+vPos.z,vPos.y)*0.17); float green=smoothstep(0.40,0.62,n.g+${(o.moss ?? 0.10).toFixed(2)}-0.045*vHue.z); diffuseColor.rgb=art.rgb*0.62; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(0.060,0.098,0.022)*(0.55+0.9*n.a),green*0.85); diffuseColor.a=1.0; }
else { diffuseColor.a=clamp(art.a*(1.0+mip*${(o.fine ?? 0.32).toFixed(2)}),0.0,1.0); diffuseColor.rgb=art.rgb*${tint}*mix(vec3(0.80,0.90,0.86),vec3(1.18,1.08,0.86),vHue.x)*(0.82+0.36*vHue.y)*(0.84+0.32*vK.y); diffuseColor.rgb*=mix(0.30,1.0,vK.z)*mix(0.62,1.0,smoothstep(0.0,0.55,vK.x)); }
diffuseColor.rgb*=1.0-0.25*uRain;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(0.86,0.50,uRain);')
      .replace('#include <normal_fragment_begin>', 'vec3 sunV=(viewMatrix*vec4(uSunDir,0.0)).xyz; vec3 normal=vK.x<0.0?normalize(vNormal):normalize(normalize(vNormal)+sunV*0.42); vec3 nonPerturbedNormal=normal;')
      .replace('#include <opaque_fragment>', `if(vK.x>0.0){ float thru=pow(max(0.0,dot(normalize(vPos-cameraPosition),uSunDir)),3.0); outgoingLight+=reflectedLight.directDiffuse*vec3(1.35,1.55,0.30)*thru*${(o.thin ?? 1).toFixed(2)}; }\n#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => `leaf${tint}${near}${o.move ?? ''}${o.thin}${o.moss}${o.fine}`; return m;
}
/** The matching shadow. */
export function shade(map: THREE.Texture, near: boolean, head = '', move = HAND(near)) {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide, map, alphaTest: 0.42 }); // thinned out at random, so that light falls through in patches
  m.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, { uTime: shared.uTime, uWind: shared.uWind, uTreeAt: at, uTreeNear: NEAR, uCarInv: shared.uCarInv }); sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${HEAD} ${head}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${move}\nvWood=part.x;`).replace('#include <common>', '#include <common>\nvarying float vWood;'); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vWood;').replace('#include <alphatest_fragment>', 'if(vWood>=0.0&&diffuseColor.a<0.30+0.62*fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(0.06711056,0.00583715))))) discard;'); };
  m.customProgramCacheKey = () => `shade${near}${move}`; return m;
}


/** What grows here: how it is made in full and in outline, the radius of its trunk, how common it is, and which atlas it uses. */
const KINDS = [
  { full: () => fir(1, true, 16.5, 0.20, 3.3, 0.24), far: () => fir(11, false, 16.5, 0.20, 3.3, 0.24), r: 0.24, art: 'fir' as const, cap: 260 },
  { full: () => fir(2, true, 19, 0.36, 3.0, 0.27), far: () => fir(12, false, 19, 0.36, 3.0, 0.27), r: 0.27, art: 'fir' as const, cap: 260 },
  { full: () => fir(3, true, 8.5, 0.05, 2.3, 0.12), far: () => fir(13, false, 8.5, 0.05, 2.3, 0.12), r: 0.13, art: 'fir' as const, cap: 200 },
  { full: () => beech(4, true, 13.5, 4.3, 0.30, 0.42), far: () => beech(4, false, 13.5, 4.3, 0.30, 0.42), r: 0.30, art: 'beech' as const, cap: 150 },
];
export class Trees {
  group = new THREE.Group(); /** for the car to run into */ trunks: { x: number; y: number; z: number; r: number }[] = [];
  private all: { x: number; z: number; k: number; m: THREE.Matrix4 }[] = []; private near: THREE.InstancedMesh[]; private last = new THREE.Vector2(1e6, 1e6); /** beyond this the haze hides them on simpler settings */ private end = 1e9; private far: THREE.InstancedMesh[] = [];
  constructor() {
    const r = rng(177), Q = new THREE.Quaternion(), UP = V(0, 1, 0), part = new Float32Array(5), grid = new Map<string, number[][]>(), high = (x: number, z: number) => { forestParts(x, z, part, 0); return part[0]; }, C = 7;
    const add = (x: number, z: number, k: number, s: number) => {
      const inside = x > X0 + 2 && x < X0 + SIZE - 2 && z > Z0 + 2 && z < Z0 + SIZE - 2, y = inside ? groundAt(x, z) : high(x, z), cell = `${Math.floor(x / C)}|${Math.floor(z / C)}`;
      (grid.get(cell) ?? grid.set(cell, []).get(cell)!).push([x, z, s * (k === 2 ? 0.6 : k === 3 ? 1.5 : 1)]);
      this.all.push({ x, z, k, m: new THREE.Matrix4().compose(V(x, y - 0.12, z), Q.setFromAxisAngle(UP, r() * 6.283), V(s * (0.9 + r() * 0.2), s, s * (0.9 + r() * 0.2))) }); if (inside && s > 0.35) this.trunks.push({ x, y, z, r: KINDS[k].r * s * 1.05 });
    };
    const crowded = (x: number, z: number, s: number) => { const i = Math.floor(x / C), j = Math.floor(z / C); for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (const q of grid.get(`${i + a}|${j + b}`) ?? []) if (Math.hypot(q[0] - x, q[1] - z) < 1.1 + 1.15 * (s + q[2])) return true; return false; };
    add(OAK.x, OAK.z, 3, 1.62); add(LOOKOUT.x, LOOKOUT.z, 3, 1.22);
    // Nothing stands between the lobby camera and the car, or hangs over the start.
    const near = (x: number, z: number) => { const a = x - HOME.x, b = z - HOME.z, l = a * 0.275 + b * 0.961; return l > -10 && l < 24 && Math.abs(a * 0.961 - b * 0.275) < 10.5; };
    // A few chosen ones frame the clearing and stand free in the meadow.
    for (const [x, z, k, s] of [[63, -372, 0, 1.0], [66, -382, 1, 1.05], [61, -391, 1, 1.1], [49, -396, 0, 0.9], [67, -361, 3, 0.9], [MEADOW.x - 13, MEADOW.z + 16, 3, 1.25], [MEADOW.x - 25, MEADOW.z - 14, 3, 1.0]]) if (shore(x, z) > 1.5) add(x, z, k, s);
    for (let i = 0; i < 130000 && this.all.length < 8600; i++) {
      const inner = this.all.length < 5400, hill = this.all.length >= 8100, d = inner ? Math.sqrt(r()) * 245 : Math.sqrt(0.31 + 0.69 * r()) * 440, a = r() * 6.283, x = hill ? -75 + r() * 190 : Math.cos(a) * d, z = hill ? -400 - r() * 105 : -150 + Math.sin(a) * d, w = woods(x, z), leafy = noise2(x * 0.011 + 30, z * 0.011) > 0.22, edge = w < 0.75; if (w < 0.12 + 0.75 * r() || near(x, z) || path(x, z) < 5 || shore(x, z) < 2.4 || Math.abs(trail(x, z)) < 4.6) continue;
      const q = r(), k = leafy ? (q < 0.62 ? 3 : q < 0.8 ? 0 : 2) : edge ? (q < 0.34 ? 2 : q < 0.50 ? 3 : 0) : q < 0.46 ? 0 : q < 0.86 ? 1 : q < 0.95 ? 2 : 3, s = (0.66 + 0.46 * r()) * (d > 250 ? 1.15 : 1); if (crowded(x, z, s * (k === 2 ? 0.5 : k === 3 ? 1.35 : 1))) continue;
      const h = high(x, z); if (Math.hypot(high(x + 3, z) - h, high(x, z + 3) - h) > 3.0 || (z < FALL.z + 14 && Math.abs(x - FALL.x) < 9)) continue; add(x, z, k, s);
    }
    const art = ART(), tint = { fir: 'vec3(0.66,0.78,0.60)', beech: 'vec3(0.80,0.92,0.52)' };
    const mat = { fir: foliage(art.fir, tint.fir, true, { thin: 0.55 }), beech: foliage(art.beech, tint.beech, true, { moss: 0.24 }) }, plain = { fir: foliage(art.fir, tint.fir, false, { thin: 0.5 }), beech: foliage(art.beech, tint.beech, false, { moss: 0.24 }) }, deep = { fir: shade(art.fir, true), beech: shade(art.beech, true) }, flat = { fir: shade(art.fir, false), beech: shade(art.beech, false) };
    this.near = KINDS.map((k) => { const m = new THREE.InstancedMesh(k.full(), mat[k.art], k.cap); m.castShadow = m.receiveShadow = true; m.customDepthMaterial = deep[k.art]; m.frustumCulled = false; m.count = 0; this.group.add(m); return m; });
    // Everything further off, in blocks so that those out of sight are skipped.
    const blocks = new Map<string, THREE.Matrix4[]>(), simple = KINDS.map((k) => k.far()); for (const t of this.all) { const k = `${Math.floor(t.x / 100)}|${Math.floor(t.z / 100)}|${t.k}`; (blocks.get(k) ?? blocks.set(k, []).get(k)!).push(t.m); }
    for (const [k, list] of blocks) { const n = Number(k.split('|')[2]), m = new THREE.InstancedMesh(simple[n], plain[KINDS[n].art], list.length); list.forEach((q, i) => m.setMatrixAt(i, q)); m.computeBoundingSphere(); m.castShadow = m.receiveShadow = true; m.customDepthMaterial = flat[KINDS[n].art]; this.far.push(m); this.group.add(m); }
    this.update(HOME.x, HOME.z);
  }
  density(k: number, shadows: boolean) { want = FULL * (k < 0.5 ? 0.42 : 0.30 + 0.70 * k); this.end = k > 0.9 ? 1e9 : k > 0.5 ? 340 : 250; for (const m of this.far) m.castShadow = shadows; const { x, y } = this.last; this.last.set(1e6, 1e6); this.update(x, y); }
  /** Pick the trees that deserve every branch. The radius shrinks where they stand too thickly. */
  update(x: number, z: number) {
    if (Math.hypot(x - this.last.x, z - this.last.y) < 5) return; this.last.set(x, z); at.value.set(x, z);
    for (const m of this.far) { const s = m.boundingSphere!; m.visible = Math.hypot(s.center.x - x, s.center.z - z) - s.radius < this.end; }
    let n: number[]; NEAR.value = want; for (;;) { n = KINDS.map(() => 0); for (const t of this.all) if (Math.hypot(t.x - x, t.z - z) < NEAR.value) n[t.k]++; if (n.every((c, k) => c <= KINDS[k].cap)) break; NEAR.value *= 0.94; }
    n = KINDS.map(() => 0); for (const t of this.all) if (Math.hypot(t.x - x, t.z - z) < NEAR.value) this.near[t.k].setMatrixAt(n[t.k]++, t.m);
    this.near.forEach((m, k) => { m.count = n[k]; m.instanceMatrix.needsUpdate = true; });
  }
  get count() { return this.all.length; }
}
