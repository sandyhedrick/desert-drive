import { CAMP } from './world/camp';
import { shoreZ } from './world/surf';
import { groundAt, SIZE, X0, Z0 } from './world/terrain';

/** A small round map in the corner. It turns with the camera, so up on the map is always up on the screen. */
const RANGE = 95, STEP = 3, N = 320, WX = -480, WZ = -630; // metres from centre to rim; the painted ground, 3 m to a dot
const TAU = Math.PI * 2;

export class MiniMap {
  private box = document.createElement('div'); private cv = document.createElement('canvas'); private label = document.createElement('div'); private ground = document.createElement('canvas'); private wait = 0; private said = -1;
  constructor() {
    this.box.id = 'map'; this.cv.setAttribute('role', 'img'); this.cv.setAttribute('aria-label', 'Map showing the car, the shore and the way to the camp'); this.box.append(this.cv, this.label); document.body.append(this.box); this.paint();
  }
  private paint() {
    const g = this.ground; g.width = g.height = N; const c = g.getContext('2d')!, im = c.createImageData(N, N), d = im.data;
    for (let j = 0, k = 0; j < N; j++) for (let i = 0; i < N; i++, k += 4) {
      const x = WX + i * STEP, z = WZ + j * STEP, s = z - shoreZ(x); let r: number, v: number, b: number;
      if (s > 0) { const t = Math.min(1, s / 45), foam = s < 4 ? 1 : 0; r = foam ? 236 : 92 - 62 * t; v = foam ? 240 : 170 - 62 * t; b = foam ? 236 : 166 - 38 * t; }
      else {
        const wet = Math.max(0, 1 + s / 9), dune = Math.min(1, Math.max(0, (-s - 30) / 60)); r = 222 - 14 * dune - 46 * wet; v = 193 - 27 * dune - 48 * wet; b = 148 - 34 * dune - 46 * wet;
        if (x > X0 + 4 && x < X0 + SIZE - 4 && z > Z0 + 4 && z < Z0 + SIZE - 4) { const h = 1 + Math.max(-0.3, Math.min(0.2, ((groundAt(x + 3, z) - groundAt(x - 3, z)) * 0.8 - (groundAt(x, z + 3) - groundAt(x, z - 3)) * 0.5) * -0.13)); r *= h; v *= h; b *= h; }
      }
      d[k] = r; d[k + 1] = v; d[k + 2] = b; d[k + 3] = 255;
    }
    c.putImageData(im, 0, 0);
  }
  /** Turn the map down at night so it does not glare. */
  dim(dark: number) { this.cv.style.filter = `brightness(${(1 - 0.45 * dark).toFixed(2)}) drop-shadow(0 1px 4px #0006)`; }
  update(dt: number, x: number, z: number, heading: number, yaw: number) {
    if ((this.wait -= dt) > 0) return; this.wait = 0.045; const css = this.cv.clientWidth; if (!css) return;
    const dpr = Math.min(devicePixelRatio, 2), px = Math.round(css * dpr); if (this.cv.width !== px) this.cv.width = this.cv.height = px;
    const c = this.cv.getContext('2d')!, C = px / 2, k = C / RANGE, cos = Math.cos(yaw), sin = Math.sin(yaw);
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, px, px); c.save(); c.beginPath(); c.arc(C, C, C - dpr, 0, TAU); c.clip(); c.fillStyle = '#d0a672'; c.fillRect(0, 0, px, px);
    c.setTransform(-cos * k, -sin * k, sin * k, -cos * k, C, C); c.drawImage(this.ground, WX - x - STEP / 2, WZ - z - STEP / 2, N * STEP, N * STEP); c.restore();
    c.lineWidth = 2 * dpr; c.strokeStyle = '#ffffffd0'; c.beginPath(); c.arc(C, C, C - dpr, 0, TAU); c.stroke();
    // The camp: a small tent, held at the rim when it is further away than the map shows.
    const dx = CAMP.x - x, dz = CAMP.z - z, far = Math.hypot(dx, dz), edge = Math.min(1, (RANGE * 0.84) / Math.max(far, 1)), mx = C + (-dx * cos + dz * sin) * k * edge, my = C - (dx * sin + dz * cos) * k * edge, u = 6.5 * dpr;
    c.fillStyle = '#e8501e'; c.beginPath(); c.arc(mx, my, u * 1.55, 0, TAU); c.fill(); c.lineWidth = 1.5 * dpr; c.strokeStyle = '#fff'; c.stroke();
    c.fillStyle = '#fff'; c.beginPath(); c.moveTo(mx, my - u * 0.85); c.lineTo(mx + u * 0.95, my + u * 0.65); c.lineTo(mx + u * 0.28, my + u * 0.65); c.lineTo(mx, my + u * 0.05); c.lineTo(mx - u * 0.28, my + u * 0.65); c.lineTo(mx - u * 0.95, my + u * 0.65); c.closePath(); c.fill();
    // The car: an arrow pointing the way it faces.
    c.translate(C, C); c.rotate(yaw - heading); const a = 8 * dpr; c.beginPath(); c.moveTo(0, -a * 1.25); c.lineTo(a * 0.85, a); c.lineTo(0, a * 0.5); c.lineTo(-a * 0.85, a); c.closePath(); c.fillStyle = '#b3170d'; c.fill(); c.lineWidth = 1.6 * dpr; c.strokeStyle = '#fff'; c.lineJoin = 'round'; c.stroke();
    const m = far < 12 ? 0 : Math.round(far / 5) * 5; if (m !== this.said) { this.said = m; this.label.textContent = m ? `Camp ${m} m` : 'At the camp'; }
  }
}
