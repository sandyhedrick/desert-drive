import * as THREE from 'three';
import type { WheelState } from '../car/vehicle';
import { shared } from '../world/shared';

const SIZE = 128, RES = 4096, CELL = 8, MAX = 256;
/**
 * Tyre tracks live in a height map that wraps around: world position modulo SIZE picks the texel, so nothing
 * scrolls and old tracks stay put. Each texel holds depth and the time it was pressed; the sand shader does the fading.
 */
export class Tracks {
  private rt = new THREE.WebGLRenderTarget(RES, RES, { type: THREE.HalfFloatType, format: THREE.RGFormat, depthBuffer: false, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping });
  private scene = new THREE.Scene(); private cam = new THREE.OrthographicCamera(0, 1, 1, 0, -1, 1);
  private pos = new Float32Array(MAX * 6 * 3); private dat = new Float32Array(MAX * 6 * 4); private geo = new THREE.BufferGeometry(); private n = 0;
  private prev: ({ x: number; z: number; px: number; pz: number; run: number; dep: number } | null)[] = [null, null, null, null]; private cx = NaN; private cz = NaN;
  constructor(private renderer: THREE.WebGLRenderer) {
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); this.geo.setAttribute('dat', new THREE.BufferAttribute(this.dat, 4));
    const m = new THREE.Mesh(this.geo, new THREE.ShaderMaterial({
      uniforms: { uTime: shared.uTime }, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: 'attribute vec4 dat; varying vec4 d; void main(){ d=dat; gl_Position=projectionMatrix*vec4(position,1.0); }',
      fragmentShader: /* glsl */ `varying vec4 d; uniform float uTime;
void main(){
  float u=abs(d.x), groove=1.0-smoothstep(0.46,0.58,u);
  float lug=smoothstep(0.30,0.70,abs(fract(d.y/0.24+(d.x>0.0?0.5:0.0)+u*0.35)-0.5)*2.0);
  float berm=smoothstep(0.46,0.66,u)*(1.0-smoothstep(0.70,1.0,u));
  float h=-groove*(0.72+0.34*lug*(1.0-d.w))+berm*(0.42+0.5*d.w);
  gl_FragColor=vec4(h*d.z,uTime,0.0,max(groove,berm*0.75));
}`,
    }));
    m.frustumCulled = false; this.scene.add(m); shared.uTracks.value = this.rt.texture; shared.uTrackWin.value.set(0, 0, SIZE, SIZE / RES);
  }
  private quad(ax: number, az: number, apx: number, apz: number, bx: number, bz: number, bpx: number, bpz: number, w: number, r0: number, r1: number, q0: number, q1: number, slip: number) {
    const mx = Math.floor(ax / SIZE), mz = Math.floor(az / SIZE);
    const v: [number, number, number, number][] = [[ax - apx * w, az - apz * w, -1, r0], [ax + apx * w, az + apz * w, 1, r0], [bx - bpx * w, bz - bpz * w, -1, r1], [bx - bpx * w, bz - bpz * w, -1, r1], [ax + apx * w, az + apz * w, 1, r0], [bx + bpx * w, bz + bpz * w, 1, r1]];
    for (let ox = -1; ox <= 1; ox++) for (let oz = -1; oz <= 1; oz++) {
      const X = (mx + ox) * SIZE, Z = (mz + oz) * SIZE;
      if (this.n >= MAX || v.every((p) => p[0] < X) || v.every((p) => p[0] > X + SIZE) || v.every((p) => p[1] < Z) || v.every((p) => p[1] > Z + SIZE)) continue;
      v.forEach((p, i) => { const k = this.n * 6 + i; this.pos.set([(p[0] - X) / SIZE, (p[1] - Z) / SIZE, 0], k * 3); this.dat.set([p[2], p[3], i === 0 || i === 1 || i === 4 ? q0 : q1, slip], k * 4); }); this.n++;
    }
  }
  private clear(x: number, z: number, w: number, h: number) {
    const f = (v: number) => (((v % SIZE) + SIZE) % SIZE) * (RES / SIZE), s = RES / SIZE;
    this.rt.scissorTest = true; this.rt.scissor.set(f(x), f(z), w * s, h * s); this.renderer.setRenderTarget(this.rt); this.renderer.clear(true, false, false); this.rt.scissorTest = false;
  }
  update(focus: THREE.Vector3, wheels: WheelState[]) {
    const r = this.renderer, H = SIZE / 2, nx = Math.round(focus.x / CELL) * CELL, nz = Math.round(focus.z / CELL) * CELL;
    const col = r.getClearColor(new THREE.Color()).clone(), al = r.getClearAlpha(), auto = r.autoClear; r.setClearColor(0x000000, 0);
    if (!(Math.abs(nx - this.cx) < SIZE && Math.abs(nz - this.cz) < SIZE)) { this.rt.scissorTest = false; r.setRenderTarget(this.rt); r.clear(true, false, false); this.cx = nx; this.cz = nz; this.prev.fill(null); }
    // Wipe only the strips of ground that have just come into range.
    while (this.cx < nx) { this.clear(this.cx + H, 0, CELL, SIZE); this.cx += CELL; } while (this.cx > nx) { this.cx -= CELL; this.clear(this.cx - H, 0, CELL, SIZE); }
    while (this.cz < nz) { this.clear(0, this.cz + H, SIZE, CELL); this.cz += CELL; } while (this.cz > nz) { this.cz -= CELL; this.clear(0, this.cz - H, SIZE, CELL); }
    shared.uTrackWin.value.x = nx; shared.uTrackWin.value.y = nz; this.n = 0;
    wheels.forEach((w, i) => {
      if (!w.contact) { this.prev[i] = null; return; }
      const p = this.prev[i], x = w.pos.x, z = w.pos.z; if (!p) { this.prev[i] = { x, z, px: 0, pz: 0, run: 0, dep: 0 }; return; }
      const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz); if (d < 0.07) return; if (d > 4) { this.prev[i] = null; return; }
      const px = -dz / d, pz = dx / d, fresh = p.px === 0 && p.pz === 0, slip = Math.min(1, w.side / 5 + w.spin / 9);
      const depth = Math.min(1.4, 0.45 + 0.5 * slip + w.load / 26000 + 5 * w.sink) * (1 - 0.25 * w.wet);
      // Sideways sliding scrapes a wider path than rolling.
      this.quad(p.x, p.z, fresh ? px : p.px, fresh ? pz : p.pz, x, z, px, pz, 0.30 + Math.min(0.16, w.side * 0.03), p.run, p.run + d, p.dep, depth, slip);
      this.prev[i] = { x, z, px, pz, run: (p.run + d) % 48, dep: depth };
    });
    if (this.n) {
      this.geo.attributes.position.needsUpdate = this.geo.attributes.dat.needsUpdate = true; this.geo.setDrawRange(0, this.n * 6);
      r.autoClear = false; r.setRenderTarget(this.rt); r.render(this.scene, this.cam);
    }
    r.autoClear = auto; r.setClearColor(col, al); r.setRenderTarget(null);
  }
}
