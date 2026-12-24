import { fbm, noise2 } from './noise';

/** The shape of the mountain valley as plain numbers, so a worker can make it. The valley opens towards the sunset. */
const ss = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** Middle of the valley, and of the lake. */
const CX = 0, CZ = -150, LX = -75, LZ = -35, LA = Math.atan2(LZ - CZ, LX - CX);

/** The log cabin on the shore, facing the evening sun. Its fire, its parking place and the clearing around them are placed from here: `x` to its left side seen from the door, `z` out of the door. */
export const CABIN = { x: -30, z: 18, yaw: -0.557 };
export const fromCabin = (x: number, z: number) => ({ x: CABIN.x + x * Math.cos(CABIN.yaw) + z * Math.sin(CABIN.yaw), z: CABIN.z - x * Math.sin(CABIN.yaw) + z * Math.cos(CABIN.yaw) });
export const HEARTH = fromCabin(5, 8), BAY = { ...fromCabin(10.2, 7.6), yaw: -1.928 };
const YARD = fromCabin(3.4, 4.6), LEVEL = 2.5, WAY = [BAY.x, BAY.z, -13, 34.6, 1, 40.2, 15, 47];

/** Metres to the edge of the frozen lake, negative on the ice. */
export function lake(x: number, z: number) {
  const dx = x - LX, dz = (z - LZ) * 1.12, a = Math.atan2(dz, dx);
  return Math.hypot(dx, dz) - (62 + 8 * Math.sin(2 * a + 0.5) + 5 * Math.sin(3 * a + 2) + 6 * noise2(x * 0.028, z * 0.028));
}
const bow = (a: number) => 185 + 24 * Math.cos(a - LA) + 12 * Math.sin(3 * a + 1);
/** Metres from the middle of the road, a loop around the valley. Positive on the outside. */
export function road(x: number, z: number) {
  const dx = x - CX, dz = z - CZ, a = Math.atan2(dz, dx), r = Math.hypot(dx, dz), R = bow(a), d = (-24 * Math.sin(a - LA) + 36 * Math.cos(3 * a + 1)) / R;
  return (r - R) / Math.sqrt(1 + d * d);
}
/** A place beside the road: how far round (as an angle) and how far out. `yaw` looks along the road, anticlockwise from above. */
export function roadside(a: number, off: number) {
  const at = (q: number) => [CX + Math.cos(q) * bow(q), CZ + Math.sin(q) * bow(q)], [x, z] = at(a), [u, v] = at(a + 0.002), l = Math.hypot(u - x, v - z), tx = (u - x) / l, tz = (v - z) / l;
  return { x: x + tz * off, z: z - tx * off, yaw: Math.atan2(tx, tz) };
}
export const bearing = (x: number, z: number) => Math.atan2(z - CZ, x - CX);
/** The same road for the ground shader: metres from the middle, and metres along. */
export const ROAD_GLSL = `vec2 roadAt(vec2 p){ vec2 q=p-vec2(${CX.toFixed(1)},${CZ.toFixed(1)}); float a=atan(q.y,q.x), R=185.0+24.0*cos(a-(${LA.toFixed(5)}))+12.0*sin(3.0*a+1.0), d=(-24.0*sin(a-(${LA.toFixed(5)}))+36.0*cos(3.0*a+1.0))/R; return vec2((length(q)-R)/sqrt(1.0+d*d),a*185.0); }`;
/** Metres from the side track to the cabin and the trodden yard in front of it. */
export function track(x: number, z: number) {
  if (x < -58 || x > 32 || z < 0 || z > 66) return 60;
  let s = Math.max(1.9, Math.hypot(x - YARD.x, z - YARD.z) - 4.5);
  for (let i = 0; i < 6; i += 2) { const ax = WAY[i], az = WAY[i + 1], bx = WAY[i + 2] - ax, bz = WAY[i + 3] - az, u = Math.min(1, Math.max(0, ((x - ax) * bx + (z - az) * bz) / (bx * bx + bz * bz))); s = Math.min(s, Math.hypot(x - ax - bx * u, z - az - bz * u)); }
  return s;
}
/** The power line that crosses the valley: a point on it, the way it runs, and the distance between towers. */
export const LINE = { x: 118, z: -40, dx: -0.151, dz: -0.9885, gap: 104 };
export const fromLine = (x: number, z: number) => Math.abs((x - LINE.x) * LINE.dz - (z - LINE.z) * LINE.dx);
/** What a wheel stands on: how icy, and how hard the snow is pressed, both 0 to 1. */
export function surface(x: number, z: number) {
  const ice = 1 - ss(-1.6, -0.2, lake(x, z)); return { ice, packed: ice === 1 ? 0 : 1 - Math.min(ss(4.3, 5.6, Math.abs(road(x, z))), ss(2.3, 4.0, track(x, z))) };
}
/** Sharp-crested mountains: folded noise, each finer layer strongest where the one before it is high. */
function ridges(x: number, z: number) {
  const wx = x + 46 * noise2(x * 0.0035 + 7, z * 0.0035), wz = z + 46 * noise2(x * 0.0035, z * 0.0035 + 13); let s = 0, f = 0.0019, a = 0.60, w = 1;
  for (let i = 0; i < 6; i++) { let n = 1 - Math.min(1, Math.abs(noise2(wx * f + i * 5.3, wz * f + i * 2.9)) * 1.25); n = i < 2 ? n * (0.45 + 0.55 * n) : n * n; s += n * a * w; w = Math.min(1, n * 1.5); f *= 2.13; a *= 0.40; }
  return s;
}
/**
 * Ground split the way the terrain shader wants it. The slots that hold dunes on the beach hold other things here:
 * out[1] is the distance to the lake and out[3] the distance to the side track. Their heights stay 0, so they add nothing.
 */
export function snowParts(x: number, z: number, out: Float32Array, o: number) {
  const dx = x - CX, dz = z - CZ, r = Math.hypot(dx, dz), ld = lake(x, z), td = track(x, z), rd = Math.abs(road(x, z));
  let low = 3.6 + 4.6 * noise2(x * 0.0065 + 5, z * 0.0065) + 1.7 * noise2(x * 0.017 + 2, z * 0.017); low = low < 1.2 ? 1.2 + (low - 1.2) * 0.25 : low;
  const rise = ss(205, 345, r), gap = r > 200 ? ss(0.62, 0.95, (dx * -0.5 + dz * 0.866) / r) : 0; low += 30 * rise * rise * (1 - 0.88 * gap);
  let h = low + 0.42 * noise2(x * 0.055, z * 0.055) + 0.13 * fbm(x * 0.15, z * 0.15, 2);
  // Drifts: long low backs of blown snow lying across the wind.
  h += 0.55 * Math.max(0, noise2((x * 0.8 - z * 0.6) * 0.045 + 3, (x * 0.6 + z * 0.8) * 0.018)) * ss(8, 40, ld);
  if (td < 9) h += (low - 0.16 - h) * (1 - ss(2.4, 5.2, td)) + 0.24 * Math.exp(-(((td - 5.3) / 1.2) ** 2)) * ss(4, 7, rd);
  // The road is ploughed flat, with the snow thrown up along both sides, except where the track turns off.
  if (rd < 12) h += (low - 0.30 - h) * (1 - ss(4.4, 7.4, rd)) + 0.66 * Math.exp(-(((rd - 6.0) / 1.0) ** 2)) * (0.8 + 0.5 * noise2(x * 0.19, z * 0.19)) * ss(2.6, 5.5, td);
  const yd = Math.hypot(x - YARD.x, z - YARD.z); if (yd < 25) h += (LEVEL + (h - low) * 0.35 - h) * (1 - ss(11.5, 25, yd));
  if (r > 225) {
    const far = ss(230, 860, r);
    h += (ss(225, 420, r) * 16 + far * (20 + 350 * ridges(x, z))) * (1 - 0.80 * gap);
  }
  h = ld <= 0 ? 0 : h * ss(0, 36, ld) + 0.30 * ss(0, 2.2, ld);
  out[o] = h; out[o + 1] = ld; out[o + 2] = 0; out[o + 3] = td; out[o + 4] = 0;
}
