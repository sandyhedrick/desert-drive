import { fbm, noise2, rng } from './noise';

/** The shape of the forest as plain numbers, so a worker can make it: a loop of muddy track, a river that crosses it twice, a waterfall, a meadow. */
const ss = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** Middle of the loop. */
const CX = 0, CZ = -150;

/* ---- The track ---- */
const bow = (a: number) => 168 - 14 * Math.cos(2 * a) + 9 * Math.sin(3 * a + 1), bend = (a: number) => 28 * Math.sin(2 * a) + 27 * Math.cos(3 * a + 1);
/** Metres from the middle of the track. Positive on the outside of the loop. */
export function trail(x: number, z: number) { const dx = x - CX, dz = z - CZ, a = Math.atan2(dz, dx), R = bow(a), d = bend(a) / R; return (Math.hypot(dx, dz) - R) / Math.sqrt(1 + d * d); }
/** A place beside the track: how far round, as an angle, and how far out. `yaw` looks along it, anticlockwise from above. */
export function beside(a: number, off: number) {
  const at = (q: number) => [CX + Math.cos(q) * bow(q), CZ + Math.sin(q) * bow(q)], [x, z] = at(a), [u, v] = at(a + 0.002), l = Math.hypot(u - x, v - z), tx = (u - x) / l, tz = (v - z) / l;
  return { x: x + tz * off, z: z - tx * off, yaw: Math.atan2(tx, tz) };
}
export const round = (x: number, z: number) => Math.atan2(z - CZ, x - CX);
/** How muddy the track is here, 0 to 1. The shader works out the same. */
export const mudAt = (a: number) => ss(0.35, 1.05, Math.sin(a * 9 + 2) + 0.6 * Math.sin(a * 23 + 1) + 0.25);

/* ---- The river ---- */
const middle = (z: number) => 20 + 112 * Math.exp(-(((z + 150) / 85) ** 2)) + 12 * Math.sin(z * 0.035 + 1);
const slant = (z: number) => -112 * 2 * (z + 150) / 7225 * Math.exp(-(((z + 150) / 85) ** 2)) + 0.42 * Math.cos(z * 0.035 + 1);
export const FALL = { x: middle(-404), z: -404, drop: 12.5, wide: 3.7 };
const crossing = (a: number) => { for (let i = 0; i < 40; i++) { const p = beside(a, 0), q = beside(a + 0.001, 0), f = p.x - middle(p.z), g = q.x - middle(q.z); a -= Math.max(-0.05, Math.min(0.05, f / ((g - f) / 0.001))); } return a; };
/** Where the track meets the river: by bridge in the north, straight through the water in the south. */
export const BRIDGE_A = crossing(-1.4), FORD_A = crossing(1.4), FORD = beside(FORD_A, 0);
const over = beside(BRIDGE_A, 0);
/** Water level, falling gently from north to south. */
export const level = (z: number) => 1.2 - z * 0.006 + (z < FALL.z ? FALL.drop + (FALL.z - z) * 0.05 : 0);
export const half = (z: number) => 4.5 + 0.9 * noise2(z * 0.021, 5.5) + 2.6 * Math.exp(-(((z - FORD.z) / 13) ** 2)) + (z > FALL.z - 1 ? 5.0 * Math.exp(-(((z - FALL.z - 9) / 9) ** 2)) : -1.0);
/** The middle of the river at z, which way it runs, and half its width. */
export const river = (z: number) => ({ x: middle(z), slant: slant(z), half: half(z) });
/** Metres to the water's edge, negative in the river. */
export function shore(x: number, z: number) { const s = slant(z); return Math.abs(x - middle(z)) / Math.sqrt(1 + s * s) - half(z); }
export const BRIDGE = { x: over.x, z: over.z, yaw: over.yaw, y: level(over.z) + 2.15, long: half(over.z) + 4.2, wide: 2.35 };
/** Height of the bridge deck here, or far below everything where there is none. */
export function deck(x: number, z: number) { const dx = x - BRIDGE.x, dz = z - BRIDGE.z, s = Math.sin(BRIDGE.yaw), c = Math.cos(BRIDGE.yaw); return Math.abs(dx * s + dz * c) < BRIDGE.long && Math.abs(dx * c - dz * s) < BRIDGE.wide ? BRIDGE.y : -1e6; }

/* ---- Places ---- */
export const MEADOW = { x: -152, z: -168, r: 47 };
/** The oak that carries the treehouse, the fire below it and the place to park. */
export const OAK = { x: 55, z: -379 }, EMBERS = { x: 47.5, z: -369.5 }, NOOK = { x: 44, z: -360, yaw: -2.75 }, LOOKOUT = { x: 42.5, z: -386.5 };
const GLADE = { x: 49, z: -367, r: 15 }, gate = beside(-1.13, 0), WAY = [NOOK.x, NOOK.z, 50, -350.5, 59, -340, gate.x, gate.z];
const lineTo = (x: number, z: number, W: number[]) => { let s = 1e9; for (let i = 0; i + 3 < W.length; i += 2) { const ax = W[i], az = W[i + 1], bx = W[i + 2] - ax, bz = W[i + 3] - az, u = Math.min(1, Math.max(0, ((x - ax) * bx + (z - az) * bz) / (bx * bx + bz * bz))); s = Math.min(s, Math.hypot(x - ax - bx * u, z - az - bz * u)); } return s; };
/** Metres from the side track to the treehouse and the trodden ground in front of it. */
export function path(x: number, z: number) { if (x < 10 || x > 110 || z < -420 || z > -290) return 60; return Math.min(lineTo(x, z, WAY), Math.max(1.9, Math.hypot(x - EMBERS.x, z - EMBERS.z) - 3.6)); }
/** Where the car waits in the lobby. */
export const HOME = beside(-1.235, 0.2);

/** Puddles lying in the ruts: middle, half length along the track, half width. There is at most one in each sixtieth of the loop, its `slot`. */
export const PUDDLES = (() => {
  const r = rng(31), out: { x: number; z: number; s: number; c: number; l: number; w: number; slot: number }[] = [];
  for (let i = 0; i < 60; i++) { const a = -Math.PI + (i + r() * 0.8) / 60 * 6.2832; if (Math.abs(a - BRIDGE_A) < 0.13 || Math.abs(a - FORD_A) < 0.13 || (mudAt(a) < 0.3 && r() < 0.6)) continue; const mid = r() >= 0.72, p = beside(a, mid ? (r() - 0.5) * 0.5 : (r() < 0.5 ? -1 : 1) * (0.85 + r() * 0.25)), k = r(); out.push({ x: p.x, z: p.z, s: Math.sin(p.yaw), c: Math.cos(p.yaw), l: (mid ? 2.0 : 1.7) + 2.9 * k, w: mid ? 1.35 + 0.75 * r() : 0.70 + 0.55 * k * r(), slot: i }); }
  return out;
})();
/** 1 in the middle of a puddle, 0 at its edge, -1 well away from any. */
export function puddle(x: number, z: number) {
  let best = -1; for (const p of PUDDLES) { const dx = x - p.x, dz = z - p.z; if (Math.abs(dx) > 7 || Math.abs(dz) > 7) continue; const u = (dx * p.s + dz * p.c) / p.l, v = (dx * p.c - dz * p.s) / p.w; best = Math.max(best, 1 - u * u - v * v); } return best;
}

/** Same track, mud and water level for the shaders. */
export const LAND_GLSL = /* glsl */ `
vec2 roadAt(vec2 p){ vec2 q=p-vec2(${CX.toFixed(1)},${CZ.toFixed(1)}); float a=atan(q.y,q.x), R=168.0-14.0*cos(2.0*a)+9.0*sin(3.0*a+1.0), d=(28.0*sin(2.0*a)+27.0*cos(3.0*a+1.0))/R; return vec2((length(q)-R)/sqrt(1.0+d*d),a); }
float mudAt(float a){ return smoothstep(0.35,1.05,sin(a*9.0+2.0)+0.6*sin(a*23.0+1.0)+0.25); }
float levelAt(float z){ return 1.2-z*0.006+(z<${FALL.z.toFixed(1)}?${FALL.drop.toFixed(2)}+(${FALL.z.toFixed(1)}-z)*0.05:0.0); }`;

/** How thickly the trees stand, 0 in the open to 1 in deep forest. */
export function woods(x: number, z: number) {
  const t = Math.abs(trail(x, z)), s = shore(x, z), m = Math.hypot(x - MEADOW.x, (z - MEADOW.z) * 1.1) + 9 * noise2(x * 0.03, z * 0.03);
  let k = ss(-0.85, -0.35, noise2(x * 0.017 + 3, z * 0.017) + 0.4 * noise2(x * 0.045, z * 0.045 + 8)); // small glades where the light comes in
  k = Math.max(k, ss(212, 235, Math.hypot(x - CX, z - CZ)));
  k *= ss(4.5, 9.5, t) * ss(2, 8, s) * ss(MEADOW.r - 6, MEADOW.r + 8, m) * ss(3.5, 7, path(x, z)) * ss(GLADE.r - 1, GLADE.r + 7, Math.hypot(x - GLADE.x, z - GLADE.z));
  // The view from the start, past the treehouse to the waterfall, stays open.
  const u = (z - HOME.z) / (FALL.z - HOME.z); if (u > -0.05 && u < 1.0) k *= ss(9, 15, Math.abs(x - mix(HOME.x, FALL.x, u))); return k;
}

/**
 * Ground split the way the terrain shader wants it. The slots that hold dunes on the beach hold other things here:
 * out[1] metres to the water's edge, out[2] puddles, out[3] metres to the side track, out[4] how thick the forest is. Only out[0] is height.
 */
export function forestParts(x: number, z: number, out: Float32Array, o: number) {
  const dx = x - CX, dz = z - CZ, r = Math.hypot(dx, dz), rx = middle(z), sl = slant(z), W = half(z), rd = Math.abs(x - rx) / Math.sqrt(1 + sl * sl), sh = rd - W, td = Math.abs(trail(x, z)), pd = path(x, z);
  const wl = 1.2 - z * 0.006; let low = wl + 1.9 + 2.3 * noise2(x * 0.0075 + 5, z * 0.0075) + 0.9 * noise2(x * 0.02 + 2, z * 0.02); low = Math.max(low, wl + 0.95 + (low - wl - 0.95) * 0.2);
  // Wooded hills all round, open where the river leaves.
  const gap = z > 60 ? Math.exp(-(((x - rx) / 75) ** 2)) * ss(60, 160, z) : 0, rise = ss(200, 350, r);
  low += (27 * rise * rise + (r > 260 ? ss(260, 620, r) * (30 + 62 * (0.5 + 0.7 * fbm(x * 0.0042 + 9, z * 0.0042, 3))) : 0)) * (1 - 0.9 * gap);
  // The step the waterfall comes down: a curved wall of rock.
  if (z < FALL.z + 14) { const u = (x - FALL.x) / 30, zc = FALL.z - 1.2 + 9 * u * u + 1.8 * noise2(x * 0.13, 4.2), up = FALL.drop * Math.exp(-(((x - FALL.x) / 44) ** 4)) * ss(zc + 1.3, zc - 2.0, z); low += up; }
  const top = level(z), glade = ss(GLADE.r + 9, GLADE.r - 2, Math.hypot(x - GLADE.x, z - GLADE.z)); low = mix(low, level(GLADE.z) + 1.55, glade);
  const md = ss(MEADOW.r + 14, MEADOW.r - 14, Math.hypot(x - MEADOW.x, z - MEADOW.z)); low = mix(low, wl + 2.4 + 0.5 * noise2(x * 0.03, z * 0.03), md * 0.8);
  // The land leans down to the water.
  const lip = top + 0.22; if (sh < 19) low = mix(lip, low, ss(0.4, 19, sh) * (0.75 + 0.25 * ss(0.4, 5, sh)));
  let h = low + (0.26 * noise2(x * 0.075, z * 0.075) + 0.14 * fbm(x * 0.23, z * 0.23, 2)) * (1 - 0.6 * glade) * ss(0, 6, sh);
  if (td < 7) h += (low - 0.12 - h) * (1 - ss(2.2, 6.0, td));
  if (pd < 6) h += (low - 0.07 - h) * (1 - ss(1.8, 4.6, pd));
  const pool = td < 5 ? puddle(x, z) : -1; if (pool > -0.35) h -= 0.13 * ss(-0.35, 0.7, pool);
  // Ramps of earth up to the bridge.
  if (Math.abs(x - BRIDGE.x) < 45 && Math.abs(z - BRIDGE.z) < 30 && td < 9) { const u = Math.abs((x - BRIDGE.x) * Math.sin(BRIDGE.yaw) + (z - BRIDGE.z) * Math.cos(BRIDGE.yaw)), up = mix(BRIDGE.y - 0.03, low - 0.12, ss(BRIDGE.long, BRIDGE.long + 21, u)); if (up > h) h += (up - h) * (1 - ss(2.7, 7.5, td)) * ss(BRIDGE.long - 1.7, BRIDGE.long - 0.5, u); }
  if (sh < 1.2) { // the bed: gravel, shallow at the ford, deeper under the falls
    const f = Math.exp(-(((z - FORD.z) / 9) ** 2)), fall = z > FALL.z ? Math.exp(-(((z - FALL.z - 8) / 8) ** 2)) : 0, deep = mix(0.62 + 0.30 * noise2(z * 0.03, x * 0.05), 0.34, f) + 0.75 * fall, q = Math.min(1, rd / W), bed = top - deep * Math.pow(1 - q * q, 0.7) + 0.09 * noise2(x * 0.4, z * 0.4) * (1 - 0.6 * f);
    h = mix(bed, h, ss(-0.5, 1.2, sh));
  }
  out[o] = h; out[o + 1] = sh; out[o + 2] = pool; out[o + 3] = pd; out[o + 4] = woods(x, z);
}

/** What a wheel at height y stands on: depth of water, how soft and how muddy, and whether it is on the planks of the bridge. */
export function footing(x: number, z: number, y: number) {
  if (y > deck(x, z) - 0.35 && deck(x, z) > -1e5) return { water: 0, soft: 0, mud: 0, wet: 0, wood: 1 };
  const sh = shore(x, z); if (sh < 0 && z > FALL.z - 1) { const d = level(z) - y; if (d > 0) return { water: d, soft: 0.05, mud: 0, wet: 1, wood: 0 }; }
  const t = Math.abs(trail(x, z)), p = t < 5 ? puddle(x, z) : -1, on = 1 - ss(2.3, 3.6, t), side = 1 - ss(2, 3.4, path(x, z)), m = Math.max(on * mudAt(round(x, z)), p > -0.2 ? 0.8 : 0) * (1 - ss(1.5, 0, sh)); if (p > 0) return { water: 0.03 + 0.11 * p, soft: 0.5, mud: 0.7, wet: 1, wood: 0 };
  return { water: 0, soft: 0.85 * m + 0.16 * (1 - on) * (1 - side), mud: m, wet: Math.max(0.35 * m, ss(1.5, 0, sh)), wood: 0 };
}
