import * as THREE from 'three';

export type P3 = [number, number, number];
type Pick3 = P3 | ((x: number, y: number, z: number) => P3);
type Tag = (x: number, y: number, z: number, along: number) => [number, number, number, number];

/** Collects smooth animal parts into one mesh. Every point carries a colour and four numbers (`limb`) that the shader uses to move it. */
export class Shape {
  private P: number[] = []; private N: number[] = []; private C: number[] = []; private L: number[] = []; private I: number[] = [];
  private point(p: THREE.Vector3, col: Pick3, tag: [number, number, number, number]) { this.P.push(p.x, p.y, p.z); this.C.push(...(typeof col === 'function' ? col(p.x, p.y, p.z) : col)); this.L.push(...tag); return this.P.length / 3 - 1; }

  /** A closed tube through rings of [x, y, z, half width, half height]. `side` is the direction measured by the width. */
  tube(rings: [number, number, number, number, number][], col: Pick3, tag: Tag, seg = 8, side: P3 = [1, 0, 0]) {
    const at = rings.map((r) => new THREE.Vector3(r[0], r[1], r[2])), S = new THREE.Vector3(...side), t = new THREE.Vector3(), u = new THREE.Vector3(), v = new THREE.Vector3(), p = new THREE.Vector3(), first = this.P.length / 3, last = rings.length - 1;
    rings.forEach((r, i) => {
      t.copy(at[Math.min(i + 1, last)]).sub(at[Math.max(i - 1, 0)]).normalize(); u.copy(S).addScaledVector(t, -S.dot(t)).normalize(); v.crossVectors(t, u);
      for (let k = 0; k < seg; k++) { const a = (k / seg) * Math.PI * 2; p.copy(at[i]).addScaledVector(u, Math.cos(a) * r[3]).addScaledVector(v, Math.sin(a) * r[4]); this.point(p, col, tag(p.x, p.y, p.z, i / last)); }
      if (i) for (let k = 0; k < seg; k++) { const a = first + (i - 1) * seg + k, b = first + (i - 1) * seg + ((k + 1) % seg); this.I.push(a, b, a + seg, b, b + seg, a + seg); }
    });
    for (const [i, flip] of [[0, true], [last, false]] as [number, boolean][]) { const c = this.point(at[i], col, tag(at[i].x, at[i].y, at[i].z, i / last)), o = first + i * seg; for (let k = 0; k < seg; k++) { const a = o + k, b = o + ((k + 1) % seg); if (flip) this.I.push(c, b, a); else this.I.push(c, a, b); } }
    this.shade(first);
  }
  /** Smooth normals for the points added since `from`. */
  private shade(from: number) {
    const n = this.P.length / 3 - from, A = new Float32Array(n * 3), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), P = this.P;
    for (let i = this.I.length - 3; i >= 0 && this.I[i] >= from; i -= 3) { const t = [this.I[i], this.I[i + 1], this.I[i + 2]]; a.fromArray(P, t[0] * 3); b.fromArray(P, t[1] * 3).sub(a); c.fromArray(P, t[2] * 3).sub(a); b.cross(c); for (const q of t) { const o = (q - from) * 3; A[o] += b.x; A[o + 1] += b.y; A[o + 2] += b.z; } }
    for (let i = 0; i < n; i++) { a.fromArray(A, i * 3).normalize(); this.N.push(a.x, a.y, a.z); }
  }
  build() {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.C, 3)); g.setAttribute('limb', new THREE.Float32BufferAttribute(this.L, 4)); g.setIndex(this.I); return g;
  }
}

/** One mesh for a whole group of animals. `move` is GLSL that changes `transformed`, using `limb` and each animal's own `pose`. */
export function crowd(g: THREE.BufferGeometry, count: number, look: THREE.MeshStandardMaterialParameters, pars: string, move: string) {
  const pose = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute('pose', pose);
  const patch = <T extends THREE.Material>(m: T) => {
    m.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 limb,pose;\n${pars}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${move}`);
    }; m.customProgramCacheKey = () => pars + move; return m;
  };
  const mesh = new THREE.InstancedMesh(g, patch(new THREE.MeshStandardMaterial({ vertexColors: true, ...look })), count);
  mesh.customDepthMaterial = patch(new THREE.MeshDepthMaterial()); mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); return { mesh, pose };
}
