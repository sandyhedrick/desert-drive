import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { X0, Z0, SIZE } from './land';
import type { RGB, Solid } from './makings';
import { shared } from './shared';
import { bearing, LINE, road, roadside, snowParts } from './snowland';
import { groundAt } from './terrain';

const UP = new THREE.Vector3(0, 1, 0), ONE = new THREE.Vector3(1, 1, 1), SNOWY: RGB = [0.82, 0.87, 0.94], WOOD: RGB = [0.150, 0.112, 0.082], STEEL: RGB = [0.300, 0.315, 0.330], GLASS: RGB = [0.055, 0.105, 0.100];
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const part = new Float32Array(5);
/** The ground, also outside the play area. */
const high = (x: number, z: number) => { if (x > X0 + 1 && x < X0 + SIZE - 1 && z > Z0 + 1 && z < Z0 + SIZE - 1) return groundAt(x, z); snowParts(x, z, part, 0); return part[0]; };

/** Collects plain coloured pieces into one mesh. */
class Heap {
  private parts: THREE.BufferGeometry[] = [];
  add(g0: THREE.BufferGeometry, c: RGB, m?: THREE.Matrix4) { const g = g0.index ? g0.toNonIndexed() : g0, n = g.attributes.position.count, C = new Float32Array(n * 3); g.deleteAttribute('uv'); for (let i = 0; i < n; i++) C.set(c, i * 3); g.setAttribute('color', new THREE.BufferAttribute(C, 3)); if (m) g.applyMatrix4(m); this.parts.push(g); }
  bar(a: THREE.Vector3, b: THREE.Vector3, r: number, c: RGB, sides = 4, r1 = r) { const d = b.clone().sub(a), L = d.length(); this.add(new THREE.CylinderGeometry(r1, r, L, sides, 1), c, new THREE.Matrix4().compose(a.clone().lerp(b, 0.5), new THREE.Quaternion().setFromUnitVectors(UP, d.divideScalar(L)), ONE)); }
  box(w: number, h: number, d: number, c: RGB, x: number, y: number, z: number, yaw = 0) { this.add(new THREE.BoxGeometry(w, h, d), c, new THREE.Matrix4().makeRotationY(yaw).setPosition(x, y, z)); }
  build() { return mergeGeometries(this.parts)!; }
}

/** All cables in one mesh: ribbons that always face the eye and are never thinner than a pixel, only fainter. */
class Cables {
  private P: number[] = []; private D: number[] = []; private I: number[] = [];
  /** A cable hanging between two points. */
  hang(a: THREE.Vector3, b: THREE.Vector3, sag: number, r: number) {
    const N = 18, p = (f: number) => { const q = a.clone().lerp(b, f); q.y -= sag * 4 * f * (1 - f); return q; };
    for (let i = 0; i <= N; i++) { const q = p(i / N), t = p(Math.min(1, (i + 0.5) / N)).sub(p(Math.max(0, (i - 0.5) / N))).normalize(), o = this.P.length / 3; for (const s of [-1, 1]) { this.P.push(q.x, q.y, q.z); this.D.push(t.x, t.y, t.z, s * r); } if (i) this.I.push(o - 2, o - 1, o, o, o - 1, o + 1); }
  }
  build() {
    const g = new THREE.BufferGeometry(), px = { value: 0.001 }; g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3)); g.setAttribute('run', new THREE.Float32BufferAttribute(this.D, 4)); g.setIndex(this.I);
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { uPx: px, uAmb: shared.uAmb, uSunCol: shared.uSunCol, uFogCol: shared.uFogCol, uFogDen: shared.uFogDen, uTime: shared.uTime, uWind: shared.uWind }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: 'attribute vec4 run; uniform float uPx; varying float vA,vD,vS; void main(){ vec4 v=viewMatrix*vec4(position,1.0); vec2 d=(viewMatrix*vec4(run.xyz,0.0)).xy; d=normalize(d+1e-6); float r=abs(run.w), w=max(r,-v.z*uPx*0.75); vA=min(1.0,r/w*1.5); vS=sign(run.w); v.xy+=vec2(-d.y,d.x)*w*vS; vD=length(v.xyz); gl_Position=projectionMatrix*v; }',
      fragmentShader: 'uniform vec3 uAmb,uSunCol,uFogCol; uniform float uFogDen; varying float vA,vD,vS; void main(){ float f=exp(-uFogDen*uFogDen*vD*vD), a=vA*(1.0-0.55*vS*vS*step(0.999,vA)*smoothstep(0.7,1.0,abs(vS))); vec3 c=mix(uFogCol,vec3(0.045,0.05,0.058)*uAmb+uSunCol*0.006,f); gl_FragColor=vec4(c*a,a); }' }));
    m.onBeforeRender = (r, _s, cam) => { const t = r.getRenderTarget(), h = t ? t.height : r.domElement.height; px.value = 2 / ((cam as THREE.PerspectiveCamera).projectionMatrix.elements[5] * h); }; m.frustumCulled = false; m.renderOrder = 2; return m;
  }
}

/** A lattice tower for high-voltage lines, 31 m tall, its arms along x. */
function pylon(h: Heap, hang: THREE.Vector3[]) {
  const wide = (y: number) => (y < 19 ? 3.2 - 2.15 * Math.pow(y / 19, 0.85) : 1.05 - 0.55 * ((y - 19) / 12)), lv = [0, 4.6, 8.6, 12.2, 15.6, 19, 21.4, 23.8, 26.2, 28.6, 31];
  const c = (i: number, k: number) => { const w = wide(lv[i]) / 1, s = [[1, 1], [-1, 1], [-1, -1], [1, -1]][k % 4]; return V(s[0] * w, lv[i], s[1] * w); };
  for (let k = 0; k < 4; k++) h.box(0.9, 1.0, 0.9, [0.42, 0.43, 0.44], c(0, k).x, 0.1, c(0, k).z);
  for (let i = 0; i + 1 < lv.length; i++) for (let k = 0; k < 4; k++) {
    h.bar(c(i, k), c(i + 1, k), i < 5 ? 0.105 : 0.075, STEEL); h.bar(c(i, k), c(i + 1, k + 1), 0.042, STEEL); h.bar(c(i, k + 1), c(i + 1, k), 0.042, STEEL); h.bar(c(i + 1, k), c(i + 1, k + 1), 0.05, STEEL);
  }
  for (const [y, L] of [[21.4, 5.6], [25.0, 7.2], [28.6, 5.4]]) for (const s of [-1, 1]) {
    const w = wide(y), tip = V(s * L, y + 0.15, 0); for (const z of [-1, 1]) { h.bar(V(s * w, y, z * w), tip, 0.065, STEEL); h.bar(V(s * wide(y + 1.6), y + 1.6, z * wide(y + 1.6)), tip, 0.05, STEEL); for (const f of [0.33, 0.66]) { const a = V(s * w, y, z * w).lerp(tip, f), b = V(s * w, y + 1.6, z * w).lerp(tip, f); h.bar(a, b, 0.035, STEEL); h.bar(a, V(s * w, y + 1.6, z * w).lerp(tip, f - 0.33), 0.035, STEEL); } }
    h.box(L - w, 0.09, 0.30, SNOWY, s * (L + w) / 2, y + 0.16, 0); // snow lying on the arm
    for (let i = 0; i < 9; i++) h.add(new THREE.CylinderGeometry(0.13, 0.15, 0.07, 8), GLASS, new THREE.Matrix4().makeTranslation(tip.x, y - 0.15 - i * 0.17, 0)); h.bar(V(tip.x, y + 0.1, 0), V(tip.x, y - 1.75, 0), 0.025, STEEL); hang.push(V(tip.x, y - 1.75, 0));
  }
  h.bar(V(0, 31, 0), V(0, 32.4, 0), 0.05, STEEL); hang.push(V(0, 31.6, 0));
}

function sign(draw: (c: CanvasRenderingContext2D) => void, w: number, h: number) {
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = Math.round((256 * h) / w); const c = cv.getContext('2d')!; draw(c); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, alphaTest: 0.5, roughness: 0.6 }));
}

/** Everything that belongs to the road: marker poles, a line of cable poles that crosses from side to side, signs, and the great power line striding over it all. */
export function buildRoad() {
  const group = new THREE.Group(), solids: Solid[] = [], cables = new Cables(), start = bearing(-47.5, 53.5), wood = new Heap(), COUNT = 30;

  // Cable poles. The line changes sides now and then, so the cables cross above the road. None stands in the view from the start.
  const tops: THREE.Vector3[][] = [];
  for (let i = 0; i < COUNT; i++) {
    const side = [8, 9, 10, 11, 12, 13, 19, 20, 21, 22, 23].includes(i) ? -1 : 1, p = roadside(start + ((i + 0.5) / COUNT) * 6.28319, side * 10.5), y = groundAt(p.x, p.z), c = Math.cos(p.yaw), s = Math.sin(p.yaw), at = (a: number, h: number, b = 0) => V(p.x + c * a + s * b, y + h, p.z - s * a + c * b);
    wood.bar(at(0, -0.4), at(0.05, 8.3), 0.155, WOOD, 9, 0.105); wood.add(new THREE.SphereGeometry(0.15, 9, 5, 0, 6.2832, 0, 1.6), SNOWY, new THREE.Matrix4().makeTranslation(at(0.05, 8.27).x, y + 8.27, at(0.05, 8.27).z));
    wood.box(2.2, 0.13, 0.11, WOOD, at(0, 7.65, 0.14).x, y + 7.65, at(0, 7.65, 0.14).z, p.yaw); wood.box(2.14, 0.075, 0.12, SNOWY, at(0, 7.75, 0.14).x, y + 7.75, at(0, 7.75, 0.14).z, p.yaw); for (const q of [-1, 1]) wood.bar(at(q * 0.65, 7.6, 0.14), at(0, 6.95, 0.12), 0.025, STEEL);
    const row: THREE.Vector3[] = []; for (const a of [-0.98, 0.38, 0.98]) { const q = at(a, 7.92, 0.14); wood.bar(at(a, 7.7, 0.14), at(a, 7.98, 0.14), 0.045, GLASS, 8, 0.03); row.push(q.setY(y + 7.97)); } row.push(at(0.13, 6.2)); tops.push(row);
    if (i % 7 === 3) { wood.add(new THREE.CylinderGeometry(0.27, 0.27, 0.85, 14), [0.33, 0.35, 0.36], new THREE.Matrix4().makeTranslation(at(0.42, 6.75).x, y + 6.75, at(0.42, 6.75).z)); wood.add(new THREE.SphereGeometry(0.27, 14, 5, 0, 6.2832, 0, 1.57).scale(1, 0.45, 1), SNOWY, new THREE.Matrix4().makeTranslation(at(0.42, 7.18).x, y + 7.17, at(0.42, 7.18).z)); } // a transformer
    solids.push({ x: p.x, y: y + 2, z: p.z, hx: 0, hy: 2.4, hz: 0, yaw: 0, r: 0.17 });
  }
  tops.forEach((a, i) => { const b = tops[(i + 1) % COUNT]; a.forEach((q, k) => cables.hang(q, b[k], k === 3 ? 0.85 : 0.6 + 0.05 * k, k === 3 ? 0.022 : 0.012)); });

  // The power line, straight across the valley and up over the hills on both sides.
  const tower = new Heap(), hooks: THREE.Vector3[] = []; pylon(tower, hooks); const yaw = Math.atan2(LINE.dx, LINE.dz), spots: THREE.Vector3[] = [];
  for (let i = -2; i < 7; i++) { let t = i * LINE.gap, x = LINE.x + LINE.dx * t, z = LINE.z + LINE.dz * t; for (let k = 0; k < 8 && Math.abs(road(x, z)) < 16; k++) { t += 5; x = LINE.x + LINE.dx * t; z = LINE.z + LINE.dz * t; } spots.push(V(x, high(x, z) - 0.3, z)); }
  const steel = new THREE.InstancedMesh(tower.build(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.35 }), spots.length), turn = new THREE.Quaternion().setFromAxisAngle(UP, yaw), rows: THREE.Vector3[][] = [], red: number[] = [];
  spots.forEach((p, i) => { const m = new THREE.Matrix4().compose(p, turn, ONE); steel.setMatrixAt(i, m); rows.push(hooks.map((h) => h.clone().applyMatrix4(m))); red.push(p.x, p.y + 32.5, p.z); solids.push({ x: p.x, y: p.y + 2, z: p.z, hx: 3.5, hy: 2.5, hz: 3.5, yaw }); });
  steel.castShadow = steel.receiveShadow = true; steel.computeBoundingSphere(); group.add(steel);
  rows.forEach((a, i) => { if (i) a.forEach((q, k) => cables.hang(rows[i - 1][k], q, k === 6 ? 2.4 : 4.2, k === 6 ? 0.014 : 0.026)); }); group.add(cables.build());
  // Red lamps on top, breathing slowly after dark.
  const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(red, 3)); const lamps = new THREE.Points(rg, new THREE.ShaderMaterial({ uniforms: { uNight: shared.uNight, uTime: shared.uTime }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: 'uniform float uNight; varying float a; void main(){ vec4 v=viewMatrix*vec4(position,1.0); a=uNight; gl_PointSize=clamp(900.0/-v.z,5.0,26.0); gl_Position=projectionMatrix*v; }', fragmentShader: 'uniform float uTime; varying float a; void main(){ float r=length(gl_PointCoord-0.5)*2.0, k=0.25+0.75*smoothstep(-0.3,0.8,sin(uTime*1.7)); gl_FragColor=vec4(vec3(3.2,0.22,0.10)*k*a*(exp(-r*r*9.0)*(1.0-r)+smoothstep(0.24,0.12,r)),1.0); }' })); lamps.frustumCulled = false; group.add(lamps);

  // Marker poles, so the road can be found in deep snow. They bend out of the way of a car.
  const mark = new Heap(), H = 1.75; mark.bar(V(0, -0.3, 0), V(0, H, 0), 0.030, [0.62, 0.105, 0.018], 7, 0.024); for (const y of [1.18, 1.50]) mark.bar(V(0, y, 0), V(0, y + 0.13, 0), 0.034, [0.86, 0.88, 0.90], 7); mark.add(new THREE.SphereGeometry(0.036, 7, 4), SNOWY, new THREE.Matrix4().makeTranslation(0, H, 0));
  const mm = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }); mm.onBeforeCompile = (sh) => { sh.uniforms.uCarInv = shared.uCarInv; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform mat4 uCarInv;').replace('#include <begin_vertex>', '#include <begin_vertex>\n{ vec3 q=(uCarInv*vec4(instanceMatrix[3].xyz,1.0)).xyz; float hit=(1.0-smoothstep(0.75,1.35,abs(q.x)))*(1.0-smoothstep(2.2,3.6,abs(q.z))), y=max(position.y,0.0); transformed.y=mix(position.y,position.y*0.12,hit); vec2 away=normalize(instanceMatrix[3].xz-inverse(uCarInv)[3].xz+1e-4); transformed.xz+=(away*mat2(instanceMatrix[0].xz,instanceMatrix[2].xz))*y*hit; }'); };
  const N = 116, poles = new THREE.InstancedMesh(mark.build(), mm, N); for (let i = 0; i < N; i++) { const p = roadside(start + 0.045 + (Math.floor(i / 2) / (N / 2)) * 6.28319, i % 2 ? 4.95 : -4.95); poles.setMatrixAt(i, new THREE.Matrix4().compose(V(p.x, groundAt(p.x, p.z), p.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.sin(i * 7) * 0.035, 0, Math.cos(i * 5) * 0.035)), ONE)); } poles.castShadow = true; poles.computeBoundingSphere(); group.add(poles);

  // Signs: watch out for deer, and the way to the cabin.
  const deer = (c: CanvasRenderingContext2D) => { c.lineJoin = 'round'; c.beginPath(); c.moveTo(128, 18); c.lineTo(240, 206); c.lineTo(16, 206); c.closePath(); c.fillStyle = c.strokeStyle = '#c0281c'; c.lineWidth = 22; c.stroke(); c.fill(); c.beginPath(); c.moveTo(128, 50); c.lineTo(208, 186); c.lineTo(48, 186); c.closePath(); c.fillStyle = '#f4f2ea'; c.fill(); c.fillStyle = '#16161a';
    c.fill(new Path2D('M96 176L103 150L92 138C88 130 92 124 100 124L134 116L144 98L141 90L147 93L150 84L153 94L166 104L163 109L153 108L147 128L158 144L170 146L168 152L153 151L143 137L122 142L112 154L104 177Z')); c.strokeStyle = '#16161a'; c.lineWidth = 3; c.stroke(new Path2D('M148 92L140 74M144 82L134 78M152 92L160 72M156 82L166 78')); };
  const arrow = (c: CanvasRenderingContext2D) => { c.fillStyle = '#5b3a22'; c.beginPath(); c.moveTo(4, 32); c.lineTo(40, 6); c.lineTo(252, 6); c.lineTo(252, 58); c.lineTo(40, 58); c.closePath(); c.fill(); c.strokeStyle = '#3c2413'; c.lineWidth = 2; for (const y of [18, 31, 45]) { c.beginPath(); c.moveTo(30, y); c.bezierCurveTo(90, y - 3, 170, y + 4, 252, y); c.stroke(); } c.fillStyle = '#f3e9d6'; c.font = '600 38px Georgia,serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('Cabin', 146, 34); };
  const put = (m: THREE.Mesh, x: number, z: number, face: number, y: number, tall: number, c: RGB) => { const g = groundAt(x, z); m.position.set(x + Math.sin(face) * 0.05, g + y, z + Math.cos(face) * 0.05); m.rotation.y = face; group.add(m); wood.bar(V(x, g - 0.3, z), V(x, g + tall, z), 0.035, c, 7); wood.add(new THREE.SphereGeometry(0.055, 8, 4), SNOWY, new THREE.Matrix4().makeTranslation(x, g + tall, z)); return m; };
  for (const [off, dir] of [[0.62, 1], [2.9, -1], [4.6, 1]]) { const p = roadside(start - off, dir * 5.7); put(sign(deer, 0.95, 0.83), p.x, p.z, p.yaw + (dir > 0 ? 0 : Math.PI), 2.05, 2.5, STEEL); }
  { const p = roadside(bearing(9, 47), -5.6), m = put(sign(arrow, 1.25, 0.31), p.x, p.z, -1.45, 1.35, 1.7, WOOD); wood.box(1.1, 0.055, 0.10, SNOWY, m.position.x, m.position.y + 0.17, m.position.z, -1.45); }

  const posts = new THREE.Mesh(wood.build(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 })); posts.castShadow = posts.receiveShadow = true; group.add(posts);
  return { group, solids };
}
