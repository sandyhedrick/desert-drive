import * as THREE from 'three';
import { FOREST, SNOW } from './place';
import { shared } from './shared';

type RGB = [number, number, number];
/** What the sky looks like at one hour. `light` is the sun or moon, colour times strength; `amb` is the light from the rest of the sky. */
interface Look { h: number; low: RGB; high: RGB; warm: RGB; glare: RGB; fog: RGB; light: RGB; amb: RGB; night: number }
const NIGHT = { low: [0.052, 0.078, 0.135], high: [0.010, 0.017, 0.045], warm: [0.052, 0.078, 0.135], glare: [0, 0, 0], fog: [0.036, 0.052, 0.090], amb: [0.120, 0.155, 0.240], night: 1 } as const;
const BEACH: Look[] = [
  { ...NIGHT, h: 0, light: [0.80, 0.98, 1.30] } as unknown as Look,
  { ...NIGHT, h: 5.1, light: [0.76, 0.94, 1.25] } as unknown as Look,
  { h: 5.95, low: [0.38, 0.25, 0.29], high: [0.085, 0.105, 0.235], warm: [0.55, 0.25, 0.19], glare: [0.20, 0.07, 0.03], fog: [0.23, 0.18, 0.22], light: [0.55, 0.62, 0.80], amb: [0.40, 0.37, 0.50], night: 0.5 },
  { h: 6.2, low: [0.46, 0.29, 0.32], high: [0.10, 0.125, 0.27], warm: [0.72, 0.31, 0.20], glare: [0.30, 0.10, 0.05], fog: [0.27, 0.205, 0.245], light: [0, 0, 0], amb: [0.46, 0.41, 0.54], night: 0.35 },
  { h: 7.1, low: [0.86, 0.49, 0.36], high: [0.170, 0.215, 0.44], warm: [1.15, 0.52, 0.27], glare: [1.1, 0.45, 0.18], fog: [0.60, 0.42, 0.37], light: [2.6, 1.20, 0.55], amb: [0.88, 0.80, 0.84], night: 0 },
  { h: 8.6, low: [0.90, 0.70, 0.56], high: [0.30, 0.40, 0.68], warm: [1.0, 0.72, 0.47], glare: [0.9, 0.62, 0.38], fog: [0.84, 0.69, 0.56], light: [4.9, 3.35, 2.02], amb: [0.93, 0.93, 0.96], night: 0 },
  { h: 11, low: [0.82, 0.77, 0.72], high: [0.28, 0.42, 0.75], warm: [0.95, 0.84, 0.68], glare: [0.8, 0.72, 0.56], fog: [0.83, 0.75, 0.655], light: [5.6, 4.65, 3.45], amb: [0.98, 1.0, 1.04], night: 0 },
  { h: 14, low: [0.84, 0.76, 0.69], high: [0.30, 0.43, 0.74], warm: [0.97, 0.83, 0.64], glare: [0.8, 0.70, 0.52], fog: [0.85, 0.745, 0.63], light: [5.6, 4.5, 3.2], amb: [1, 1, 1.02], night: 0 },
  { h: 16, low: [0.88, 0.74, 0.63], high: [0.35, 0.45, 0.72], warm: [1.0, 0.80, 0.56], glare: [0.8, 0.64, 0.44], fog: [0.875, 0.73, 0.59], light: [5.5, 4.18, 2.7775], amb: [1, 1, 1], night: 0 },
  { h: 17.7, low: [0.98, 0.63, 0.42], high: [0.28, 0.35, 0.60], warm: [1.12, 0.60, 0.29], glare: [1.25, 0.66, 0.30], fog: [0.86, 0.58, 0.41], light: [5.0, 2.75, 1.25], amb: [0.92, 0.83, 0.82], night: 0 },
  { h: 18.6, low: [0.93, 0.43, 0.27], high: [0.165, 0.195, 0.42], warm: [1.22, 0.43, 0.16], glare: [1.5, 0.52, 0.17], fog: [0.62, 0.37, 0.31], light: [2.7, 1.02, 0.34], amb: [0.66, 0.54, 0.60], night: 0 },
  { h: 19.05, low: [0.68, 0.31, 0.27], high: [0.105, 0.125, 0.30], warm: [1.05, 0.34, 0.15], glare: [0.9, 0.25, 0.08], fog: [0.38, 0.235, 0.255], light: [0, 0, 0], amb: [0.55, 0.45, 0.57], night: 0.1 },
  { h: 19.8, low: [0.27, 0.18, 0.245], high: [0.050, 0.065, 0.155], warm: [0.42, 0.16, 0.14], glare: [0.10, 0.02, 0.01], fog: [0.105, 0.095, 0.145], light: [0.34, 0.42, 0.56], amb: [0.29, 0.29, 0.43], night: 0.6 },
  { ...NIGHT, h: 20.8, light: [0.76, 0.94, 1.25] } as unknown as Look,
  { ...NIGHT, h: 24, light: [0.80, 0.98, 1.30] } as unknown as Look,
];
/** Clear mountain air: a deeper sky, cooler shade, and less light, because snow throws most of it back. */
const DAY: Look[] = [
  { h: 7.1, low: [0.80, 0.54, 0.49], high: [0.150, 0.220, 0.47], warm: [1.05, 0.54, 0.34], glare: [1.0, 0.45, 0.21], fog: [0.55, 0.46, 0.51], light: [4.0, 2.05, 1.15], amb: [0.76, 0.78, 0.92], night: 0 },
  { h: 8.6, low: [0.74, 0.74, 0.79], high: [0.155, 0.300, 0.64], warm: [0.95, 0.77, 0.59], glare: [0.8, 0.60, 0.42], fog: [0.63, 0.68, 0.79], light: [5.9, 4.65, 3.50], amb: [0.80, 0.89, 1.04], night: 0 },
  { h: 11, low: [0.64, 0.75, 0.89], high: [0.100, 0.255, 0.62], warm: [0.83, 0.84, 0.84], glare: [0.7, 0.67, 0.60], fog: [0.60, 0.71, 0.87], light: [4.7, 4.20, 3.45], amb: [0.82, 0.93, 1.08], night: 0 },
  { h: 14, low: [0.66, 0.75, 0.87], high: [0.105, 0.260, 0.62], warm: [0.86, 0.83, 0.79], glare: [0.7, 0.65, 0.55], fog: [0.61, 0.71, 0.86], light: [4.8, 4.15, 3.25], amb: [0.82, 0.92, 1.07], night: 0 },
  { h: 16, low: [0.74, 0.74, 0.79], high: [0.130, 0.275, 0.62], warm: [0.98, 0.79, 0.59], glare: [0.85, 0.65, 0.42], fog: [0.66, 0.70, 0.82], light: [6.6, 5.05, 3.55], amb: [0.78, 0.88, 1.05], night: 0 },
  { h: 17.7, low: [0.88, 0.61, 0.52], high: [0.150, 0.235, 0.52], warm: [1.12, 0.61, 0.34], glare: [1.25, 0.66, 0.30], fog: [0.66, 0.54, 0.59], light: [7.4, 4.05, 2.15], amb: [0.72, 0.76, 0.96], night: 0 },
  { h: 18.6, low: [0.84, 0.44, 0.38], high: [0.105, 0.155, 0.39], warm: [1.18, 0.45, 0.20], glare: [1.4, 0.52, 0.18], fog: [0.48, 0.34, 0.41], light: [4.3, 1.75, 0.85], amb: [0.55, 0.54, 0.73], night: 0 },
];
/** Under the trees: pale green haze, soft light, and a sun that is never harsh. */
const WOOD: Look[] = [
  { h: 7.1, low: [0.72, 0.56, 0.44], high: [0.170, 0.235, 0.36], warm: [1.05, 0.62, 0.36], glare: [1.0, 0.50, 0.24], fog: [0.42, 0.40, 0.34], light: [3.6, 2.10, 1.10], amb: [0.62, 0.68, 0.66], night: 0 },
  { h: 8.6, low: [0.80, 0.78, 0.64], high: [0.270, 0.390, 0.52], warm: [1.05, 0.86, 0.58], glare: [1.0, 0.76, 0.46], fog: [0.56, 0.60, 0.49], light: [6.6, 4.95, 3.00], amb: [0.76, 0.86, 0.80], night: 0 },
  { h: 11, low: [0.74, 0.80, 0.74], high: [0.235, 0.400, 0.62], warm: [0.92, 0.88, 0.74], glare: [0.8, 0.74, 0.58], fog: [0.53, 0.62, 0.55], light: [7.0, 5.90, 4.20], amb: [0.84, 0.96, 0.90], night: 0 },
  { h: 14, low: [0.76, 0.80, 0.74], high: [0.240, 0.400, 0.62], warm: [0.93, 0.86, 0.70], glare: [0.8, 0.72, 0.54], fog: [0.54, 0.62, 0.54], light: [7.0, 5.80, 4.05], amb: [0.84, 0.95, 0.89], night: 0 },
  { h: 16, low: [0.80, 0.78, 0.66], high: [0.255, 0.390, 0.58], warm: [1.0, 0.84, 0.58], glare: [0.85, 0.68, 0.44], fog: [0.56, 0.59, 0.48], light: [7.0, 5.35, 3.35], amb: [0.80, 0.90, 0.84], night: 0 },
  { h: 17.7, low: [0.88, 0.64, 0.42], high: [0.220, 0.300, 0.46], warm: [1.10, 0.62, 0.32], glare: [1.2, 0.66, 0.30], fog: [0.55, 0.45, 0.33], light: [6.6, 3.80, 1.75], amb: [0.68, 0.72, 0.70], night: 0 },
  { h: 18.6, low: [0.76, 0.42, 0.29], high: [0.130, 0.175, 0.32], warm: [1.10, 0.44, 0.18], glare: [1.3, 0.50, 0.17], fog: [0.34, 0.27, 0.23], light: [4.0, 1.75, 0.70], amb: [0.50, 0.50, 0.54], night: 0 },
];
const looks = SNOW || FOREST ? [...BEACH.filter((l) => l.h < 7 || l.h > 19).map((l) => (FOREST && l.night > 0.5 ? { ...l, light: l.light.map((v) => v * 1.9), amb: l.amb.map((v) => v * 2.2), fog: l.fog.map((v) => v * 1.5) } as Look : l)), ...(SNOW ? DAY : WOOD)].sort((a, b) => a.h - b.h) : BEACH;
/** Stops for the time key: afternoon, sunset, night, sunrise. */
const STOPS = [FOREST ? 9.2 : 7.8, 16, 18.3, 21.5];
/** Sunrise 7:00, sunset 19:00. The sun goes down over the sea; the moon hangs on the other side of the bay. */
const RISE = 7, SET = 19, START = new THREE.Vector3(-0.82, 0.45, 0.34).normalize(), DOWN = new THREE.Vector3(-0.5, 0, 0.866).normalize();

const CLOUD = new THREE.Color();
/** The clock. A day lasts about 11 minutes; nights pass twice as fast as days. */
export class Daylight {
  hour = 16; /** 0 by day, 1 when it is dark enough for headlights */ dark = 0; /** light on the sand compared with the afternoon */ sun = 1; private to = -1;
  private axis = new THREE.Vector3().crossVectors(START, DOWN).normalize(); private perHour = START.angleTo(DOWN) / (SET - 16); /** the morning is stretched so the sun comes up at seven */ private morning = (Math.PI - START.angleTo(DOWN)) / (16 - RISE);
  constructor() { this.set(); }
  /** Hurry on to the next part of the day. */
  skip() { const from = this.to >= 0 ? this.to : this.hour; this.to = STOPS.find((s) => s > from + 0.3) ?? STOPS[0]; }
  /** Jump to an hour, or hurry the sky along to it. */
  go(hour: number, now = false) { if (now) { this.hour = hour; this.to = -1; this.set(); } else this.to = Math.abs(hour - this.hour) < 0.05 ? -1 : hour; }
  update(dt: number, running: boolean) {
    if (this.to >= 0) { const left = (this.to - this.hour + 24) % 24, move = Math.min(left, dt * Math.min(4.5, 0.5 + left * 1.9)); this.hour = (this.hour + move) % 24; if (left - move < 0.01) { this.hour = this.to; this.to = -1; } }
    else if (running) this.hour = (this.hour + dt / (this.hour > RISE - 0.8 && this.hour < SET + 0.8 ? 36 : 18)) % 24;
    this.set();
  }
  private set() {
    const h = this.hour, u = shared; let i = 1; while (looks[i].h < h) i++; const a = looks[i - 1], b = looks[i], t = THREE.MathUtils.smootherstep((h - a.h) / (b.h - a.h), 0, 1) * 0.35 + ((h - a.h) / (b.h - a.h)) * 0.65;
    const mix = (c: THREE.Color, k: 'low' | 'high' | 'warm' | 'glare' | 'fog' | 'light' | 'amb') => c.setRGB(a[k][0] + (b[k][0] - a[k][0]) * t, a[k][1] + (b[k][1] - a[k][1]) * t, a[k][2] + (b[k][2] - a[k][2]) * t);
    mix(u.uSkyH.value, 'low'); mix(u.uSkyZ.value, 'high'); mix(u.uSkyW.value, 'warm'); mix(u.uSkyG.value, 'glare'); mix(u.uFogCol.value, 'fog'); mix(u.uSunCol.value, 'light'); mix(u.uAmb.value, 'amb'); u.uNight.value = a.night + (b.night - a.night) * t;
    if (FOREST && u.uRain.value > 0.005) { // rain clouds dim the sun and grey the sky
      const grey = Math.min(1, u.uRain.value * 1.6), H = u.uSkyH.value, l = (H.r + H.g + H.b) / 3, to = (c: THREE.Color, r: number, g: number, b: number, k: number) => c.lerp(CLOUD.setRGB(l * r, l * g, l * b), k * grey);
      u.uSunCol.value.multiplyScalar(1 - 0.84 * grey); to(u.uSkyZ.value, 0.60, 0.67, 0.71, 0.85); to(u.uSkyW.value, 0.78, 0.84, 0.86, 0.9); to(H, 0.80, 0.86, 0.88, 0.85); u.uSkyG.value.multiplyScalar(1 - 0.95 * grey); to(u.uFogCol.value, 0.62, 0.70, 0.70, 0.7);
    }
    // The sun keeps to one circle through its afternoon place and the point on the sea where it sets.
    u.uSolar.value.copy(START).applyAxisAngle(this.axis, (h - 16) * (h < 16 && h > 5 ? this.morning : this.perHour));
    const n = ((h + 24 - SET) % 24) / 12; u.uMoon.value.set(0.95 - 1.35 * n, 0.15 + 0.10 * Math.sin(Math.PI * Math.min(1, n)), 0.92).normalize();
    const day = h > 6.2 && h < 19.05; u.uSunDir.value.copy(day ? u.uSolar.value : u.uMoon.value); const low = day ? (FOREST ? 0.50 : 0.05) : 0.46; if (u.uSunDir.value.y < low) u.uSunDir.value.setY(low).normalize(); // level light would throw endless shadows
    this.dark = 1 - THREE.MathUtils.smoothstep(u.uAmb.value.g, 0.40, 0.66); this.sun = Math.min(1, u.uSunCol.value.g / 4.18);
  }
  get label() { const m = Math.floor(this.hour * 60); return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(Math.floor((m % 60) / 10) * 10).padStart(2, '0')}`; }
}
