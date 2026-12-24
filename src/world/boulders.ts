import * as THREE from 'three';
import { noise2, rng } from './noise';
import type { Rocks } from './rocks';
import { grassGeometry, plantMaterial, type RockBody, rockGeometry } from './scatter';
import { shared } from './shared';
import { CABIN, fromLine, lake, road, track } from './snowland';
import { groundAt } from './terrain';

/** Boulders wearing caps of snow, and dead grass standing through it by the lake. */
export function snowRocks(shapes: Rocks) {
  const group = new THREE.Group(), r = rng(88), rocks: RockBody[] = [], UP = new THREE.Vector3(0, 1, 0), Q = new THREE.Quaternion(), thin: THREE.InstancedMesh[] = [];
  const free = (x: number, z: number, gap: number) => lake(x, z) > gap - 1 && Math.abs(road(x, z)) > 8.5 + gap && track(x, z) > 5 + gap && fromLine(x, z) > 6 && Math.hypot(x - CABIN.x, z - CABIN.z) > 17 && !(x > -72 && x < -34 && z > 20 && z < 52);
  // Kept in squares of ground, so only those in view are drawn; smaller stones use the simpler shapes.
  const lists = new Map<string, { big: boolean; v: number; l: THREE.Matrix4[] }>();
  const add = (x: number, z: number, s: number) => {
    if (!free(x, z, s)) return; const v = Math.floor(r() * 5), yaw = r() * 6.283, scale = new THREE.Vector3(s * (0.9 + r() * 0.5), s * (0.95 + r() * 0.45), s * (0.9 + r() * 0.5)), y = groundAt(x, z) - scale.y * 0.34;
    const big = s > 0.8, k = `${big ? `b${v}|${Math.floor(x / 160)}|${Math.floor(z / 160)}` : `s${v % shapes.pebbles.length}|${Math.floor(x / 110)}|${Math.floor(z / 110)}`}`, e = lists.get(k) ?? { big, v: big ? v : v % shapes.pebbles.length, l: [] }; lists.set(k, e);
    e.l.push(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), Q.setFromAxisAngle(UP, yaw), scale)); if (s > 0.5) rocks.push({ x, y, z, r: s, yaw, variant: v, scale });
  };
  for (let i = 0; i < 26; i++) { // small groups, one big stone and a few around it
    const a = r() * 6.283, d = 40 + 175 * Math.sqrt(r()), x = Math.cos(a) * d, z = -150 + Math.sin(a) * d, s = 1.1 + 2.3 * r() * r(); add(x, z, s); for (let k = 0; k < 4 + r() * 4; k++) { const b = r() * 6.283, e = s * (1.1 + r() * 1.8); add(x + Math.cos(b) * e, z + Math.sin(b) * e, s * (0.15 + 0.4 * r())); }
  }
  for (let i = 0; i < 260; i++) { const a = r() * 6.283, d = 55 + r() * 30, x = -75 + Math.cos(a) * d, z = -35 + Math.sin(a) * d, l = lake(x, z); if (l < 9 && noise2(x * 0.05, z * 0.05 + 4) > 0) add(x, z, 0.12 + 0.75 * r() ** 3); } // along the shore
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uNoise = shared.uNoise;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vR,vRN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvR=(instanceMatrix*vec4(position,1.0)).xyz; vRN=normalize(mat3(instanceMatrix)*normal);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vR,vRN; uniform sampler2D uNoise;')
      .replace('#include <color_fragment>', `#include <color_fragment>
vec3 w=abs(vRN); w/=w.x+w.y+w.z; vec4 g=texture2D(uNoise,vR.zy*vec2(0.14,0.3))*w.x+texture2D(uNoise,vR.xz*0.16)*w.y+texture2D(uNoise,vR.xy*vec2(0.14,0.3))*w.z; float grey=dot(diffuseColor.rgb,vec3(0.4,0.4,0.2));
float cap=smoothstep(0.42,0.66,vRN.y+(g.g-0.5)*0.75); diffuseColor.rgb=mix(mix(diffuseColor.rgb,vec3(grey),0.8)*vec3(0.62,0.64,0.68)*(0.55+0.9*g.a),vec3(0.84,0.885,0.95),cap);`)
      .replace('#include <normal_fragment_maps>', 'normal=normalize(normal+(viewMatrix*vec4((g.rga-0.5)*vec3(1.1,0.3,1.1)*(1.0-0.75*cap),0.0)).xyz);');
  };
  const large = shapes.rocks.map(rockGeometry), little = shapes.pebbles.map(rockGeometry);
  lists.forEach(({ big, v, l }) => { const m = new THREE.InstancedMesh((big ? large : little)[v], mat, l.length); l.forEach((q, i) => m.setMatrixAt(i, q)); m.castShadow = m.receiveShadow = true; m.computeBoundingSphere(); group.add(m); });
  // Dead grass, thickest near the shore, bleached by the frost.
  const tufts: Map<string, [THREE.Matrix4, THREE.Color][]> = new Map(); let n = 0;
  for (let i = 0; i < 30000 && n < 1700; i++) {
    const a = r() * 6.283, d = 205 * Math.sqrt(r()), x = Math.cos(a) * d, z = -150 + Math.sin(a) * d, l = lake(x, z), k = noise2(x * 0.045 + 2, z * 0.045) + 0.4 * noise2(x * 0.2, z * 0.2); if (l < 0.8 || k < (l < 16 ? 0.12 : 0.52) || Math.abs(road(x, z)) < 8 || track(x, z) < 5 || Math.hypot(x - CABIN.x, z - CABIN.z) < 8) continue;
    const s = 0.55 + r() * 0.6, c = `${Math.floor(x / 80)}|${Math.floor(z / 80)}|${i % 2}`; n++; (tufts.get(c) ?? tufts.set(c, []).get(c)!).push([new THREE.Matrix4().compose(new THREE.Vector3(x, groundAt(x, z) - 0.16, z), Q.setFromAxisAngle(UP, r() * 6.283), new THREE.Vector3(s * 1.2, s, s * 1.2)), new THREE.Color().setScalar(0.85 + r() * 0.45)]);
  }
  const reed = [grassGeometry(21, 1.0), grassGeometry(22, 1.25)], dry = plantMaterial(0.10);
  for (const [k, l] of tufts) { const m = new THREE.InstancedMesh(reed[Number(k.split('|')[2])], dry, l.length); l.forEach(([q, c], i) => { m.setMatrixAt(i, q); m.setColorAt(i, c); }); m.receiveShadow = true; m.userData.all = l.length; m.computeBoundingSphere(); thin.push(m); group.add(m); }
  return { group, rocks, density: (k: number) => { for (const m of thin) m.count = Math.ceil(m.userData.all * k); } };
}
