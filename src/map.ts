import { FOREST, SNOW } from './world/place';
import { deck, path, puddle, shore, trail, woods } from './world/forestland';
import { lake, road, track } from './world/snowland';
import { shoreZ } from './world/surf';
import { groundAt, SIZE, X0, Z0 } from './world/terrain';
import type { Stop } from './world/world';

/** A small round map in the corner. It turns with the camera, so up on the map is always up on the screen. */
const RANGE = 95, STEP = 3, N = 320, WX = -480, WZ = -630; // metres from centre to rim; the painted ground, 3 m to a dot
const TAU = Math.PI * 2;

export class MiniMap {
  private box = document.createElement('div'); private cv = document.createElement('canvas'); private label = document.createElement('div'); private ground = document.createElement('canvas'); private wait = 0; private said = -1;
  constructor(private stop: Stop | null) {
    this.box.id = 'map'; this.cv.setAttribute('role', 'img'); this.cv.setAttribute('aria-label', 'Map showing the car, the land around it and the way to the ' + (stop?.place.name ?? 'trail')); this.box.append(this.cv, this.label); document.body.append(this.box); this.paint();
  }
  private paint() {
    const g = this.ground; g.width = g.height = N; const c = g.getContext('2d')!, im = c.createImageData(N, N), d = im.data;
    for (let j = 0, k = 0; j < N; j++) for (let i = 0; i < N; i++, k += 4) {
      const x = WX + i * STEP, z = WZ + j * STEP, s = z - shoreZ(x); let r: number, v: number, b: number;
      if (SNOW) {
        const inside = x > X0 + 4 && x < X0 + SIZE - 4 && z > Z0 + 4 && z < Z0 + SIZE - 4, h = !inside ? 0 : Math.max(-0.45, Math.min(0.16, ((groundAt(x + 3, z) - groundAt(x - 3, z)) * 0.8 - (groundAt(x, z + 3) - groundAt(x, z - 3)) * 0.5) * -0.05)), t = track(x, z) < 4; [r, v, b] = lake(x, z) < 0 ? [122, 168, 186] : Math.abs(road(x, z)) < 4.6 ? [112, 121, 136] : t ? [184, 192, 205] : [226 * (1 + h), 233 * (1 + h * 0.9), 241 * (1 + h * 0.75)];
      }
      else if (FOREST) { const t = Math.abs(trail(x, z)); if (deck(x, z) > -1e5) [r, v, b] = [196, 160, 112]; else if (shore(x, z) < 0.8) [r, v, b] = [104, 156, 166]; else if (t < 3.6 || path(x, z) < 2.4) [r, v, b] = puddle(x, z) > 0 ? [128, 108, 84] : [170, 138, 98]; else { const w = woods(x, z), q = 1 + 0.10 * Math.sin(i * 1.7 + 2.1 * Math.sin(j * 1.3)); r = (140 - 68 * w) * q; v = (166 - 58 * w) * q; b = (98 - 30 * w) * q; } }
      else if (s > 0) { const t = Math.min(1, s / 45), foam = s < 4 ? 1 : 0; r = foam ? 236 : 92 - 62 * t; v = foam ? 240 : 170 - 62 * t; b = foam ? 236 : 166 - 38 * t; }
      else {
        const wet = Math.max(0, 1 + s / 9), dune = Math.min(1, Math.max(0, (-s - 30) / 60)); r = 222 - 14 * dune - 46 * wet; v = 193 - 27 * dune - 48 * wet; b = 148 - 34 * dune - 46 * wet;
        if (x > X0 + 4 && x < X0 + SIZE - 4 && z > Z0 + 4 && z < Z0 + SIZE - 4) { const h = 1 + Math.max(-0.3, Math.min(0.2, ((groundAt(x + 3, z) - groundAt(x - 3, z)) * 0.8 - (groundAt(x, z + 3) - groundAt(x, z - 3)) * 0.5) * -0.13)); r *= h; v *= h; b *= h; }
      }
      d[k] = r; d[k + 1] = v; d[k + 2] = b; d[k + 3] = 255;
    }
    c.putImageData(im, 0, 0);
  }
  /** Turn the map down at night so it does not glare. */
  dim(dark: number) { this.cv.style.filter = `brightness(${(1 - 0.45 * dark).toFixed(2)})`; }
  update(dt: number, x: number, z: number, heading: number, yaw: number) {
    if ((this.wait -= dt) > 0) return; this.wait = 0.045; const css = this.cv.clientWidth; if (!css) return;
    const dpr = Math.min(devicePixelRatio, 2), px = Math.round(css * dpr); if (this.cv.width !== px) this.cv.width = this.cv.height = px;
    const c = this.cv.getContext('2d')!, C = px / 2, k = C / RANGE, cos = Math.cos(yaw), sin = Math.sin(yaw);
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, px, px); c.save(); c.beginPath(); c.arc(C, C, C - dpr, 0, TAU); c.clip(); c.fillStyle = SNOW ? '#e2e9f1' : FOREST ? '#4a6c44' : '#d0a672'; c.fillRect(0, 0, px, px);
    c.setTransform(-cos * k, -sin * k, sin * k, -cos * k, C, C); c.drawImage(this.ground, WX - x - STEP / 2, WZ - z - STEP / 2, N * STEP, N * STEP); c.restore();
    c.lineWidth = 1.5 * dpr; c.strokeStyle = '#fbf3e6cc'; c.beginPath(); c.arc(C, C, C - dpr, 0, TAU); c.stroke();
    // The camp or cabin, held at the rim when it is further away than the map shows.
    const at = this.stop?.place ?? { x, z, name: '' }, dx = at.x - x, dz = at.z - z, far = Math.hypot(dx, dz), edge = Math.min(1, (RANGE * 0.84) / Math.max(far, 1)), mx = C + (-dx * cos + dz * sin) * k * edge, my = C - (dx * sin + dz * cos) * k * edge, u = 6.5 * dpr;
    if (this.stop) {
      c.fillStyle = '#c42f1b'; c.beginPath(); c.arc(mx, my, u * 1.55, 0, TAU); c.fill(); c.lineWidth = 1.5 * dpr; c.strokeStyle = '#fff'; c.stroke();
      c.fillStyle = '#fff'; c.beginPath(); if (SNOW || FOREST) { for (const [i, j] of [[0, -0.95], [1, -0.05], [0.72, -0.05], [0.72, 0.75], [0.22, 0.75], [0.22, 0.2], [-0.22, 0.2], [-0.22, 0.75], [-0.72, 0.75], [-0.72, -0.05], [-1, -0.05]]) c.lineTo(mx + i * u, my + j * u); c.closePath(); c.fill(); } else { c.moveTo(mx, my - u * 0.85); c.lineTo(mx + u * 0.95, my + u * 0.65); c.lineTo(mx + u * 0.28, my + u * 0.65); c.lineTo(mx, my + u * 0.05); c.lineTo(mx - u * 0.28, my + u * 0.65); c.lineTo(mx - u * 0.95, my + u * 0.65); c.closePath(); c.fill(); }
    }
    // The car: an arrow pointing the way it faces.
    c.translate(C, C); c.rotate(yaw - heading); const a = 8 * dpr; c.beginPath(); c.moveTo(0, -a * 1.25); c.lineTo(a * 0.85, a); c.lineTo(0, a * 0.5); c.lineTo(-a * 0.85, a); c.closePath(); c.fillStyle = '#fffaf0'; c.fill(); c.lineWidth = 1.6 * dpr; c.strokeStyle = '#1a120d'; c.lineJoin = 'round'; c.stroke();
    const m = !this.stop ? -1 : far < 12 ? 0 : Math.round(far / 5) * 5; if (m !== this.said && this.stop) { this.said = m; this.label.textContent = m ? `${at.name[0].toUpperCase()}${at.name.slice(1)} ${m} m` : `At the ${at.name}`; }
  }
}
