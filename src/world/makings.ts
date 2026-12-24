import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { shared } from './shared';
import { groundAt } from './terrain';

/** Fixed obstacle for the car. A box, or an upright cylinder when `r` is set. */
export interface Solid { x: number; y: number; z: number; hx: number; hy: number; hz: number; yaw: number; r?: number }
/** Where to rest: the fire, and the place to park beside it with `yaw` pointing the nose. */
export interface Spot { x: number; z: number }
export type RGB = [number, number, number];
export const WOOD: RGB = [0.27, 0.17, 0.095], BARK: RGB = [0.16, 0.105, 0.065], CUT: RGB = [0.52, 0.36, 0.20], CHAR: RGB = [0.022, 0.018, 0.016], CREAM: RGB = [0.66, 0.55, 0.40], RUST: RGB = [0.42, 0.125, 0.055], ROPE: RGB = [0.45, 0.36, 0.24], TEAL: RGB = [0.055, 0.20, 0.20], MUSTARD: RGB = [0.52, 0.29, 0.06], STEEL: RGB = [0.10, 0.11, 0.115];
export const LAMP = 1, EMBER = 2;
const UP = new THREE.Vector3(0, 1, 0);

/** The tools a camp is built with, and the things every camp has: a fire to sit by, light, and a place to park. */
export function makings(FIRE: Spot, PARK: Spot & { yaw: number }, stone: THREE.BufferGeometry[], r: () => number) {
  const group = new THREE.Group(), solids: Solid[] = [], parts: THREE.BufferGeometry[] = [], glass: THREE.BufferGeometry[] = [];
  const fy = groundAt(FIRE.x, FIRE.z), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), ONE = new THREE.Vector3(1, 1, 1);

  /** Every solid thing is baked into one mesh. `glow` is light given off, `sway` how far the wind moves it. `kind`: 0 always glows, LAMP only from sunset to sunrise, EMBER pulses. */
  const add = (g0: THREE.BufferGeometry, col: RGB | ((x: number, y: number, z: number, i: number) => RGB), m?: THREE.Matrix4, glow?: RGB | ((x: number, y: number, z: number) => RGB), sway?: (x: number, y: number, z: number) => number, kind = 0) => {
    const g = g0.index ? g0.toNonIndexed() : g0; for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    const p = g.attributes.position, n = p.count, C = new Float32Array(n * 3), G = new Float32Array(n * 4).fill(kind), W = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const a = p.getX(i), b = p.getY(i), c = p.getZ(i); C.set(typeof col === 'function' ? col(a, b, c, i) : col, i * 3);
      G.set(!glow ? [0, 0, 0] : typeof glow === 'function' ? glow(a, b, c) : glow, i * 4); if (sway) W[i] = sway(a, b, c);
    }
    g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setAttribute('glow', new THREE.BufferAttribute(G, 4)); g.setAttribute('sway', new THREE.BufferAttribute(W, 1));
    if (m) g.applyMatrix4(m); parts.push(g);
  };
  const at = (x: number, y: number, z: number, yaw = 0, tiltX = 0, tiltZ = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(tiltX, yaw, tiltZ, 'YXZ')), ONE);
  /** A round bar between two points. */
  const bar = (a: THREE.Vector3, b: THREE.Vector3, r0: number, r1: number, col: Parameters<typeof add>[1], sides = 7, glow?: Parameters<typeof add>[3], kind = 0) => {
    const d = b.clone().sub(a), L = d.length(); add(new THREE.CylinderGeometry(r1, r0, L, sides, 1), col, M.compose(a.clone().lerp(b, 0.5), Q.setFromUnitVectors(UP, d.divideScalar(L)), ONE), glow, undefined, kind);
  };
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

  const mug = (x: number, y: number, z: number, c: RGB) => { add(new THREE.CylinderGeometry(0.044, 0.039, 0.085, 14, 1, true), c, at(x, y + 0.043, z)); add(new THREE.CylinderGeometry(0.038, 0.038, 0.004, 12), [0.05, 0.02, 0.01], at(x, y + 0.068, z)); add(new THREE.TorusGeometry(0.026, 0.006, 5, 10, Math.PI).rotateZ(-Math.PI / 2), c, at(x + 0.041, y + 0.043, z)); };
  const lantern = (x: number, y: number, z: number, k = 1) => {
    const m = at(x, y, z).scale(V(k, k, k)); add(new THREE.CylinderGeometry(0.085, 0.095, 0.06, 14).translate(0, 0.03, 0), STEEL, m); add(new THREE.CylinderGeometry(0.058, 0.066, 0.16, 12).translate(0, 0.14, 0), [0.5, 0.42, 0.30], m, (_x, Y) => { const g = Y < 0.1 ? 1 : 0.45; return [3.0 * g, 1.25 * g, 0.28 * g]; }, undefined, LAMP);
    add(new THREE.ConeGeometry(0.085, 0.07, 14).translate(0, 0.255, 0), STEEL, m); for (let i = 0; i < 4; i++) { const a = i * 1.571 + 0.4; add(new THREE.CylinderGeometry(0.005, 0.005, 0.18, 4).translate(Math.cos(a) * 0.075, 0.14, Math.sin(a) * 0.075), STEEL, m); } add(new THREE.TorusGeometry(0.06, 0.005, 4, 12, Math.PI).translate(0, 0.27, 0), STEEL, m);
  };
  const lathe = (pts: number[][], sides = 20) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), sides);
  const bulb = lathe([[0.017, 0], [0.020, -0.018], [0.033, -0.045], [0.043, -0.073], [0.041, -0.096], [0.026, -0.114], [0, -0.121]], 14).toNonIndexed(); bulb.deleteAttribute('uv');

  const firePit = () => {
  // Fire pit: a ring of stones, charred logs leaning together, embers underneath.
  for (let i = 0; i < 12; i++) {
    const a = i * 0.5236 + (r() - 0.5) * 0.14, d = 0.72 + (r() - 0.5) * 0.07, s = 0.17 + r() * 0.06, x = FIRE.x + Math.cos(a) * d, z = FIRE.z + Math.sin(a) * d, src = stone[i % stone.length] , sh = 0.42 + r() * 0.2;
    const inner = src.index ? src.toNonIndexed() : src.clone(), cc = inner.attributes.color;
    add(inner, (_x, _y, _z, k) => { const g = (cc.getX(k) + cc.getY(k) + cc.getZ(k)) / 3; return [(g * 0.6 + cc.getX(k) * 0.4) * sh * 1.6, (g * 0.6 + cc.getY(k) * 0.4) * sh * 1.6, (g * 0.6 + cc.getZ(k) * 0.4) * sh * 1.7]; }, M.compose(V(x, groundAt(x, z) + s * 0.35, z), Q.setFromAxisAngle(UP, r() * 6.283), V(s, s * 0.95, s * 0.85)));
  }
  for (let i = 0; i < 6; i++) {
    const a = i * 1.047 + r() * 0.4, d = 0.42, A = V(FIRE.x + Math.cos(a) * d, fy + 0.03, FIRE.z + Math.sin(a) * d), B = V(FIRE.x - Math.cos(a) * 0.06, fy + 0.50 + r() * 0.1, FIRE.z - Math.sin(a) * 0.06);
    bar(A, B, 0.058, 0.045, (_x, y) => (y < -0.1 ? BARK : CHAR), 7, (_x, y) => (y > 0.05 ? [2.4, 0.42, 0.04] : [0, 0, 0]), EMBER);
  }
  for (let i = 0; i < 46; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * 0.46, s = 0.028 + r() * 0.04, h = r(); add(new THREE.IcosahedronGeometry(s, 0), CHAR, at(FIRE.x + Math.cos(a) * d, fy + 0.045, FIRE.z + Math.sin(a) * d, r() * 6), [4.2 * h, 0.80 * h * h, 0.06 * h], undefined, EMBER); }
  solids.push({ x: FIRE.x, y: fy + 0.25, z: FIRE.z, hx: 0, hy: 0.6, hz: 0, yaw: 0, r: 0.98 });
  };
  /** Sawn logs to sit on: which way from the fire, how far, how long and how thick. */
  const seats = (list: number[][]) => {
  for (const [a, d, L, R] of list) {
    const x = FIRE.x + Math.cos(a) * d, z = FIRE.z + Math.sin(a) * d, tx = -Math.sin(a), tz = Math.cos(a), h = L / 2, y0 = groundAt(x - tx * h, z - tz * h) + R * 0.78, y1 = groundAt(x + tx * h, z + tz * h) + R * 0.78, A = V(x - tx * h, y0, z - tz * h), B = V(x + tx * h, y1, z + tz * h);
    const bark = (an: number, y: number) => Math.min(1, Math.abs(Math.sin(an * 8 + 0.9 * Math.sin(y * 5.3 + an * 2) + 0.5 * Math.sin(y * 13 + a))) * 1.5) * (1 - 0.7 * Math.pow(Math.abs(Math.sin(y * 9 + 1.7 * Math.sin(an * 4) + 0.8 * Math.sin(an * 9))), 14)); // plates between furrows
    const girth = (an: number, Y: number) => 0.95 + 0.05 * Math.sin(an * 3 + Y * 2) + 0.085 * bark(an, Y) + 0.16 * Math.exp(-((Math.cos(an - a) - 1) ** 2 * 30 + (Y - 0.3) ** 2 * 90));
    const g = new THREE.CylinderGeometry(R * 0.93, R, L, 80, 44, true), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const k = girth(Math.atan2(p.getZ(i), p.getX(i)), p.getY(i)); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); } g.computeVertexNormals();
    const m = new THREE.Matrix4().compose(A.clone().lerp(B, 0.5), new THREE.Quaternion().setFromUnitVectors(UP, B.clone().sub(A).normalize()), ONE);
    add(g, (X, Y, Z) => { const k = 0.35 + 0.85 * bark(Math.atan2(Z, X), Y); return [BARK[0] * k * 1.25, BARK[1] * k * 1.25, BARK[2] * k * 1.25]; }, m);
    for (const s of [-1, 1]) { // the sawn end follows the bark, with growth rings
      const e = new THREE.RingGeometry(0.0001, 1, 80, 14).rotateX(-s * Math.PI / 2), q = e.attributes.position, w = s > 0 ? R * 0.93 : R;
      for (let i = 0; i < q.count; i++) { const k = girth(Math.atan2(q.getZ(i), q.getX(i)), s * L / 2) * w; q.setXYZ(i, q.getX(i) * k, s * L / 2, q.getZ(i) * k); }
      add(e, (X, _y, Z) => { const d = Math.hypot(X, Z) / w, k = d > 0.94 ? 0.35 : 0.72 + 0.28 * Math.cos(d * 40 + Math.sin(Math.atan2(Z, X) * 3)); return [CUT[0] * k, CUT[1] * k, CUT[2] * k]; }, m);
    }
    solids.push({ x, y: (y0 + y1) / 2, z, hx: h, hy: R * 1.3, hz: R, yaw: Math.atan2(-tz, tx) });
  }
  };
  /** A folding canvas chair facing the fire. */
  const chair = (a: number, d: number, turn: number, A: RGB, B: RGB) => {
    const x = FIRE.x + Math.cos(a) * d, z = FIRE.z + Math.sin(a) * d, y = groundAt(x, z), yaw = Math.atan2(-Math.cos(a), -Math.sin(a)) + turn, m = at(x, y, z, yaw), P = (X: number, Y: number, Z: number) => V(X, Y, Z).applyMatrix4(m);
    for (const s of [-1, 1]) { bar(P(s * 0.29, -0.04, 0.32), P(s * 0.29, 0.93, -0.43), 0.017, 0.017, WOOD, 7); bar(P(s * 0.255, -0.04, -0.40), P(s * 0.255, 0.45, 0.30), 0.017, 0.017, WOOD, 7); }
    for (const [Y, Z] of [[0.45, 0.30], [0.91, -0.42], [0.10, 0.22], [0.07, -0.25]]) bar(P(-0.31, Y, Z), P(0.31, Y, Z), 0.015, 0.015, WOOD, 7);
    const g = new THREE.PlaneGeometry(0.47, 1, 14, 22), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const X = p.getX(i), f = 0.5 - p.getY(i), dip = 4 * f * (1 - f) * (1 + 0.35 * (0.5 - f)); p.setXYZ(i, X * (1 - 0.05 * dip), 0.465 + 0.46 * f - (0.30 - 0.45 * X * X) * dip, 0.30 - 0.73 * f - 0.05 * dip); }
    g.computeVertexNormals(); add(g, (_x, _y, _z, i) => (Math.floor(((Math.floor(i / 6) % 14) + 1) / 2) % 2 ? A : B), m); solids.push({ x, y: y + 0.42, z, hx: 0.32, hy: 0.42, hz: 0.40, yaw });
  };
  /** A small round table with two mugs and a lantern on it. */
  const table = (a: number, d: number) => { const x = FIRE.x + Math.cos(a) * d, z = FIRE.z + Math.sin(a) * d, y = groundAt(x, z), h = 0.37;
    add(new THREE.CylinderGeometry(0.235, 0.225, 0.045, 24), (X, _y, Z) => { const q = Math.hypot(X, Z); return q > 0.22 ? BARK : CUT; }, at(x, y + h, z)); for (const q of [0.185, 0.13, 0.07]) add(new THREE.RingGeometry(q - 0.004, q, 24).rotateX(-Math.PI / 2), [0.34, 0.22, 0.12], at(x, y + h + 0.0235, z));
    for (let i = 0; i < 3; i++) { const q = i * 2.094 + 0.4; bar(V(x + Math.cos(q) * 0.21, y - 0.05, z + Math.sin(q) * 0.21), V(x + Math.cos(q) * 0.12, y + h, z + Math.sin(q) * 0.12), 0.018, 0.022, WOOD, 7); }
    mug(x - 0.09, y + h + 0.022, z + 0.08, [0.62, 0.60, 0.55]); mug(x + 0.02, y + h + 0.022, z - 0.12, TEAL); lantern(x + 0.08, y + h + 0.022, z + 0.04, 0.8); solids.push({ x, y: y + 0.2, z, hx: 0, hy: 0.22, hz: 0, yaw: 0, r: 0.24 }); };
  const box = (x: number, z: number, w: number, h: number, d: number, a: number) => { const y = groundAt(x, z); for (let k = 0; k < 3; k++) add(new THREE.BoxGeometry(w, h * 0.27, d), (_x, _y, _z) => { const s = 0.9 + 0.12 * k; return [CUT[0] * s, CUT[1] * s, CUT[2] * s]; }, at(x, y + h * (0.17 + 0.33 * k), z, a)); add(new THREE.BoxGeometry(w * 0.95, h * 0.94, d * 0.95), BARK, at(x, y + h * 0.5, z, a)); solids.push({ x, y: y + h / 2, z, hx: w / 2, hy: h / 2, hz: d / 2, yaw: a }); return y + h; };
  const firewood = (wx: number, wz: number, a: number) => { const c = Math.cos(a), s = Math.sin(a), y = groundAt(wx, wz); for (let row = 0; row < 3; row++) for (let i = 0; i < 5 - row; i++) { const o = (i - (4 - row) / 2) * 0.185, L = 0.27 + r() * 0.04, x = wx + c * o, z = wz - s * o, h = y + 0.08 + row * 0.155; bar(V(x - s * L, h, z - c * L), V(x + s * L, h, z + c * L), 0.085, 0.08, (_x, Y) => (Math.abs(Y) > L - 0.01 ? CUT : BARK), 7); } solids.push({ x: wx, y: y + 0.25, z: wz, hx: 0.47, hy: 0.28, hz: 0.32, yaw: a }); };
  /** A row of pale stones down each side of the parking place, with a lantern at the front corners. */
  const parkStones = () => { const c = Math.cos(PARK.yaw), d = Math.sin(PARK.yaw), spot = (a: number, b: number) => [PARK.x + c * a + d * b, PARK.z - d * a + c * b];
    for (const s of [-1, 1]) {
      for (let i = 0; i < 7; i++) { const [x, z] = spot(s * (1.72 + (r() - 0.5) * 0.08), -2.6 + i * 0.86 + (r() - 0.5) * 0.16), k = 0.10 + r() * 0.05, g = stone[i % stone.length].clone(); add(g, () => [0.50, 0.44, 0.36], new THREE.Matrix4().compose(V(x, groundAt(x, z) + k * 0.25, z), new THREE.Quaternion().setFromAxisAngle(UP, r() * 6.283), V(k * 1.2, k * 0.8, k))); }
      const [x, z] = spot(s * 1.78, 3.1); lantern(x, groundAt(x, z), z, 1.15);
    } };
  /** String lights hung from point to point. */
  const lights = (line: THREE.Vector3[]) => {
  for (let k = 0; k + 1 < line.length; k++) {
    const A = line[k], B = line[k + 1], L = A.distanceTo(B), N = Math.max(8, Math.round(L / 0.85)), sag = L * 0.075, pt = (f: number) => { const q = A.clone().lerp(B, f); q.y -= sag * 4 * f * (1 - f); return q; };
    for (let i = 0; i < N; i++) {
      const a = pt(i / N), b = pt((i + 1) / N), W = (f: number) => 0.28 * Math.sin(Math.PI * f), base = W(i / N), end = W((i + 1) / N);
      const g = new THREE.CylinderGeometry(0.013, 0.013, a.distanceTo(b), 4, 1, true); add(g, [0.03, 0.025, 0.02], M.compose(a.clone().lerp(b, 0.5), Q.setFromUnitVectors(UP, b.clone().sub(a).normalize()), ONE), undefined, (_x, y) => (y > 0 ? end : base));
      if (i) { add(new THREE.CylinderGeometry(0.022, 0.026, 0.07, 6), STEEL, at(a.x, a.y - 0.04, a.z), undefined, () => base); add(new THREE.CylinderGeometry(0.007, 0.007, 0.042, 5), [0.10, 0.06, 0.03], at(a.x, a.y - 0.135, a.z), [9, 3.8, 0.8], () => base, LAMP);
        const g = bulb.clone().translate(a.x, a.y - 0.072, a.z); g.setAttribute('sway', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(base), 1)); glass.push(g); }
    }
  }
  };

  /** Fire, embers and smoke. Flames, sparks, smoke and the kettle's steam share one draw; all movement is worked out on the GPU. */
  const flick = { value: 1 };
  const plume = (from: THREE.Vector3, FL: number, SP: number, SM: number, ST: number) => {
  const q = new THREE.PlaneGeometry(1, 1), fg = new THREE.InstancedBufferGeometry(); fg.index = q.index; fg.setAttribute('position', q.attributes.position); fg.instanceCount = FL + SP + SM + ST;
  const flick = { value: 1 };
  const fire = new THREE.Mesh(fg, new THREE.ShaderMaterial({
    uniforms: { uTime: shared.uTime, uNoise: shared.uNoise, uSunCol: shared.uSunCol, uAmb: shared.uAmb, uNight: shared.uNight, uWind: shared.uWind, uFlick: flick, uAt: { value: from } }, transparent: true, depthWrite: false,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: /* glsl */ `uniform vec3 uAt,uWind; uniform float uTime,uFlick; varying vec2 u; varying float vT,vS,vK;
float h1(float n){ return fract(sin(n*12.9898)*43758.5453); }
void main(){
  float n=float(gl_InstanceID)*0.731+1.0, a=h1(n), b=h1(n+31.7), c=h1(n+77.1); u=position.xy*2.0; vS=b;
  float gust=uWind.x+uWind.z; vec3 p=uAt; vec2 s; float rot=0.0;
  if(gl_InstanceID<${FL}){ vK=0.0; vT=fract(uTime*(1.15+0.7*b)+a); float r=0.30*sqrt(c), an=a*40.0;
    float H=(0.50+0.80*b*b)*(1.0-c*0.55)*uFlick; p+=vec3(cos(an)*r*(1.0-0.75*vT),0.05+H*vT*1.15,sin(an)*r*(1.0-0.75*vT));
    p.xz+=vec2(0.8,-0.6)*gust*0.75*vT*vT*H+0.07*vT*vec2(sin(uTime*7.0+n),cos(uTime*6.0+n*2.0)); s=vec2(0.30,0.70)*(1.0-0.60*vT)*(0.70+0.55*b); rot=(gust*0.35+0.12*sin(uTime*9.0+n))*vT; }
  else if(gl_InstanceID<${FL + SP}){ vK=1.0; vT=fract(uTime*(0.28+0.22*b)+a); float an=a*40.0; p+=vec3(cos(an)*0.16,0.3+vT*(1.6+2.6*c),sin(an)*0.16);
    p+=vec3(sin(uTime*2.6+n*3.0),0.0,cos(uTime*2.2+n*5.0))*0.30*vT; p.xz+=vec2(0.8,-0.6)*vT*vT*(0.5+3.2*gust); s=vec2(0.030+0.018*c); }
  else if(gl_InstanceID>=${FL + SP + SM}){ vK=3.0; vT=fract(uTime*(0.30+0.08*b)+a); p+=vec3(${(-0.22).toFixed(2)},1.12+vT*0.75,0.0); p.xz+=vec2(0.8,-0.6)*vT*(0.10+1.6*gust)+vec2(-0.10*vT,0.0)+0.05*vT*vec2(sin(uTime*2.0+n*4.0),cos(uTime*1.7+n*3.0)); s=vec2(0.05+0.26*vT); rot=b*6.283+uTime*0.5*(b-0.5); }
  else { vK=2.0; vT=fract(uTime*(0.085+0.02*b)+float(gl_InstanceID)/${SM}.0); float an=a*40.0, H=0.9+vT*7.5*(1.0-0.35*gust);
    p+=vec3(cos(an)*0.12*(1.0+vT*4.0),H,sin(an)*0.12*(1.0+vT*4.0)); p.xz+=vec2(0.8,-0.6)*vT*(1.0+vT)*(1.1+4.2*gust); p.xz+=0.35*vT*vec2(sin(uTime*0.8+H*0.9),cos(uTime*0.7+H*0.8)); s=vec2(0.45+2.1*vT); rot=b*6.283+uTime*0.25*(b-0.5); }
  mat2 m=mat2(cos(rot),sin(rot),-sin(rot),cos(rot)); vec4 v=viewMatrix*vec4(p,1.0); v.xy+=m*(position.xy*s); if(vK<1.5) v.z+=0.15; gl_Position=projectionMatrix*v;
}`,
    fragmentShader: /* glsl */ `uniform sampler2D uNoise; uniform vec3 uSunCol,uAmb; uniform float uTime,uNight; varying vec2 u; varying float vT,vS,vK;
void main(){
  if(vK<0.5){ // a teardrop, eaten away by rising noise
    float y=u.y*0.5+0.5, x=u.x+0.30*y*sin(y*4.0-uTime*7.0+vS*40.0), w=mix(0.95,0.10,pow(y,0.8)), d=length(vec2(x/w,(y-0.34)*(y<0.34?2.9:1.50)));
    float n=texture2D(uNoise,vec2(x*0.035+vS*3.1,y*0.045-uTime*0.11+vS*7.7)).g*0.65+texture2D(uNoise,vec2(x*0.09+vS*5.7,y*0.10-uTime*0.21+vS*2.3)).g*0.35;
    float a=smoothstep(1.05,0.10,d+(n-0.40)*1.7+vT*0.30)*smoothstep(0.0,0.14,vT)*(1.0-vT*vT); if(a<0.004) discard;
    float heat=a*(1.0-0.75*vT)*(1.15-0.5*y); vec3 c=mix(vec3(2.6,0.42,0.03),vec3(4.6,1.75,0.26),smoothstep(0.08,0.45,heat)); c=mix(c,vec3(5.4,3.1,1.0),smoothstep(0.45,0.95,heat)); gl_FragColor=vec4(c*a*0.62,a*0.42); }
  else if(vK<1.5){ float a=smoothstep(1.0,0.2,length(u))*(1.0-vT); gl_FragColor=vec4(vec3(7.0,2.2,0.25)*a,a*0.5); }
  else if(vK>2.5){ float r=length(u); if(r>1.0) discard; float n=texture2D(uNoise,u*0.07+vS*vec2(5.3,3.7)).g, a=0.22*smoothstep(1.0,0.1,r+(n-0.42)*1.6)*smoothstep(0.0,0.15,vT)*pow(1.0-vT,1.5); gl_FragColor=vec4((vec3(0.75)*uAmb+uSunCol*0.12+vec3(0.55,0.24,0.08)*uNight)*a,a); }
  else { float r=length(u); if(r>1.0) discard; float n=texture2D(uNoise,u*0.06+vS*vec2(5.3,3.7)).g, a=0.30*smoothstep(1.0,0.1,r+(n-0.42)*2.0)*smoothstep(0.0,0.12,vT)*pow(1.0-vT,1.3);
    vec3 c=vec3(0.60,0.57,0.55)*(uSunCol*0.15*(0.7+0.6*n)+vec3(0.20,0.21,0.24)*uAmb+vec3(0.50,0.20,0.06)*uNight*pow(1.0-vT,4.0)); gl_FragColor=vec4(c*a,a); }
}`,
  })); fire.frustumCulled = false; fire.renderOrder = 4; group.add(fire);
  };

  /** Bake it all together and light it. `glow` is where the lamps shine from. */
  const finish = (glow: THREE.Vector3, steam: boolean) => {
  const lit = { value: 0 };
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, side: THREE.DoubleSide });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = shared.uTime; sh.uniforms.uWind = shared.uWind; sh.uniforms.uNoise = shared.uNoise; sh.uniforms.uNight = shared.uNight; sh.uniforms.uLit = lit;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 glow; attribute float sway; varying vec4 vGlow; varying vec3 vP; uniform float uTime; uniform vec3 uWind;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow=glow; vP=position; transformed+=vec3(0.8,0.10,-0.6)*sway*(uWind.x*0.6+(0.25+uWind.x)*sin(uTime*1.9+dot(position.xz,vec2(0.35,0.25))));');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vGlow; varying vec3 vP; uniform sampler2D uNoise; uniform float uNight,uLit,uTime;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb*=0.80+0.42*texture2D(uNoise,(vP.xz+vec2(vP.y,-vP.y)*0.6)*0.21).g;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nfloat gl=vGlow.w<0.5?1.0:vGlow.w<1.5?uLit*(0.65+0.35*uNight):(0.7+0.5*uNight)*smoothstep(0.30,0.72,texture2D(uNoise,vP.xz*0.55+vec2(vP.y*0.4+uTime*0.021,uTime*0.013)).g)*1.7; totalEmissiveRadiance+=vGlow.rgb*gl;');
  };
  const mesh = new THREE.Mesh(mergeGeometries(parts)!, mat); mesh.castShadow = mesh.receiveShadow = true; group.add(mesh);
  // Clear glass round each filament: faint by day, filled with warm light once lit.
  const bulbGlass = new THREE.Mesh(mergeGeometries(glass)!, new THREE.ShaderMaterial({ uniforms: { uTime: shared.uTime, uWind: shared.uWind, uAmb: shared.uAmb, uSunCol: shared.uSunCol, uLit: lit }, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: 'attribute float sway; uniform float uTime; uniform vec3 uWind; varying vec3 n,e; void main(){ vec3 p=position+vec3(0.8,0.10,-0.6)*sway*(uWind.x*0.6+(0.25+uWind.x)*sin(uTime*1.9+dot(position.xz,vec2(0.35,0.25)))); vec4 v=viewMatrix*vec4(p,1.0); n=mat3(viewMatrix)*normal; e=-v.xyz; gl_Position=projectionMatrix*v; }',
    fragmentShader: 'uniform vec3 uAmb,uSunCol; uniform float uLit; varying vec3 n,e; void main(){ vec3 N=normalize(n), E=normalize(e); float f=abs(dot(N,E)), rim=pow(1.0-f,2.5), hot=pow(max(dot(reflect(-E,N),vec3(-0.4,0.75,0.53)),0.0),40.0); vec3 day=vec3(0.80,0.62,0.40)*uAmb*(0.10+0.5*rim)+uSunCol*0.12*hot; gl_FragColor=vec4(day+uLit*vec3(1.7,0.72,0.17)*(0.55+1.5*f*f*f),0.16+0.5*rim+0.25*uLit); }' })); bulbGlass.renderOrder = 3; group.add(bulbGlass);

  // Trodden, ash-stained sand around the pit.
  const disc = new THREE.PlaneGeometry(4, 4, 16, 16).rotateX(-Math.PI / 2), dp = disc.attributes.position; for (let i = 0; i < dp.count; i++) { const x = FIRE.x + dp.getX(i), z = FIRE.z + dp.getZ(i); dp.setXYZ(i, x, groundAt(x, z) + 0.02, z); }
  const ashMesh = new THREE.Mesh(disc, new THREE.ShaderMaterial({ uniforms: { uNoise: shared.uNoise, uAmb: shared.uAmb }, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    vertexShader: 'varying vec2 v,w; void main(){ v=uv*2.0-1.0; w=position.xz; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.0); }',
    fragmentShader: 'varying vec2 v,w; uniform sampler2D uNoise; uniform vec3 uAmb; void main(){ float r=length(v)*2.0, n=texture2D(uNoise,w*0.09).g; float a=0.97*smoothstep(0.80,0.55,r)+0.62*smoothstep(1.75,0.55,r+(n-0.45)*1.8); gl_FragColor=vec4(vec3(0.055,0.045,0.04)*max(uAmb,0.35),min(a,0.97)); }' })); ashMesh.renderOrder = 1; group.add(ashMesh);

  // A soft outline on the sand that shows the way in, and fades once the car is parked.
  const bay = { value: 0 }, mark = new THREE.PlaneGeometry(4.2, 7.2, 12, 20).rotateX(-Math.PI / 2).rotateY(PARK.yaw), mp = mark.attributes.position; for (let i = 0; i < mp.count; i++) { const x = PARK.x + mp.getX(i), z = PARK.z + mp.getZ(i); mp.setXYZ(i, x, groundAt(x, z) + 0.03, z); }
  const markMesh = new THREE.Mesh(mark, new THREE.ShaderMaterial({ uniforms: { uBay: bay, uTime: shared.uTime, uNight: shared.uNight }, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
    vertexShader: 'varying vec2 v; void main(){ v=(uv-0.5)*vec2(4.2,7.2); gl_Position=projectionMatrix*viewMatrix*vec4(position,1.0); }',
    fragmentShader: 'varying vec2 v; uniform float uBay,uTime,uNight; void main(){ vec2 q=abs(v)-vec2(1.05,2.45); float d=length(max(q,0.0))+min(max(q.x,q.y),0.0)-0.35, line=smoothstep(0.045,0.015,abs(d)), glow=exp(-abs(d)*7.0)*0.28, run=0.75+0.25*sin(uTime*2.2+v.y*1.3); float a=(line*0.85+glow)*run*uBay; gl_FragColor=vec4(mix(vec3(1.9,1.35,0.80),vec3(1.0,0.62,0.30),uNight),a); }' })); markMesh.renderOrder = 2; group.add(markMesh);
  const light = new THREE.PointLight(new THREE.Color(1.0, 0.46, 0.15), 0, 13, 1.6); light.position.set(FIRE.x, fy + 0.78, FIRE.z); group.add(light);
  const bulbs = new THREE.PointLight(new THREE.Color(1.0, 0.62, 0.28), 0, 17, 1.3); bulbs.position.copy(glow); group.add(bulbs); // what the string lights give together
  /** `near`: 0 when the car is away or parked, 1 when it should be shown its place. */
  const update = (dt: number, near: number) => {
    bay.value = THREE.MathUtils.damp(bay.value, near, 3, dt); markMesh.visible = bay.value > 0.01;
    const t = shared.uTime.value, n = (k: number, o: number) => Math.sin(t * k + o + 1.7 * Math.sin(t * k * 0.37 + o)), f = 0.86 + 0.08 * n(5.3, 0) + 0.06 * n(9.7, 1.3) + 0.04 * n(17.3, 0.4), night = shared.uNight.value; flick.value = 0.75 + 0.35 * f;
    lit.value = 1 - THREE.MathUtils.smoothstep(shared.uAmb.value.g, 0.64, 0.80); // lamps come on as the sun gets low
    light.intensity = 17 * f * (1 + 0.5 * night); light.distance = 13 + 9 * night; light.position.set(FIRE.x + 0.09 * n(4.1, 2), fy + 0.78 + 0.06 * n(6.3, 5), FIRE.z + 0.09 * n(4.7, 4)); bulbs.intensity = lit.value * (1 + 4 * night);
  };
    plume(V(FIRE.x, fy + 0.08, FIRE.z), 60, 26, 64, steam ? 14 : 0); update(0, 0); return { group, solids, update };
  };
  return { group, solids, fy, add, at, bar, V, mug, lantern, lathe, firePit, seats, chair, table, box, firewood, parkStones, lights, plume, finish };
}
