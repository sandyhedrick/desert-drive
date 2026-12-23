/**
 * The surf model. One set of formulas, written twice: GLSL for drawing and TypeScript for the car.
 *
 * `s` is distance from the still waterline: positive out to sea, negative up the beach.
 * Wave crests are numbered. A crest reaches `s` when (time + travelTime(s)) / PERIOD hits its number,
 * so crests slow down and bunch up as the water shallows, exactly as shoaling waves do.
 */
import { NOISE_CELLS, NOISE_SIZE } from './noise';
import { shared } from './shared';

export const PERIOD = 7.5, SWASH = 9.2;

export const shoreZ = (x: number) => 60 + 14 * Math.sin(x * 0.011 + 0.6) + 7 * Math.sin(x * 0.027 + 2.1) + 2.5 * Math.sin(x * 0.071);

export const SURF_GLSL = /* glsl */ `
uniform float uTime; uniform sampler2D uNoise;
const float PERIOD=${PERIOD.toFixed(2)}, SWASH=${SWASH.toFixed(2)};
float shoreZ(float x){ return 60.0+14.0*sin(x*0.011+0.6)+7.0*sin(x*0.027+2.1)+2.5*sin(x*0.071); }
float n1(vec2 p){ return textureLod(uNoise,p/${NOISE_CELLS.toFixed(1)},0.0).r; }
float arrival(float x){ return (n1(vec2(x*0.014,0.37))-0.5)*9.0+x*0.010; }
float travel(float s){ return 2.86*(sqrt(max(s+14.0,0.5))-3.742); }
float waveAmp(float m,float x){ return 0.42+1.0*n1(vec2(m*0.73+0.2,x*0.026+m*3.71)); }
float runup(float m,float x){ float a=waveAmp(m,x); return 1.5+8.0*a*a*(0.8+0.4*n1(vec2(x*0.21,m*1.93)))+1.1*(n1(vec2(x*0.75,m*2.3))-0.5); }
float swash(float a,float R){ if(a<0.0||a>SWASH) return 0.0; float q=pow(a/SWASH,0.72); return 4.0*R*q*(1.0-q); }
/** How far up the beach the water's edge is right now, in metres. */
float waterEdge(float x){
  float p=(uTime+arrival(x))/PERIOD, m=floor(p), a=(p-m)*PERIOD;
  float e1=swash(a,runup(m,x)), e2=swash(a+PERIOD,runup(m-1.0,x));
  return 0.5*(e1+e2+sqrt((e1-e2)*(e1-e2)+0.5));
}
/** x: height, y: foam on the breaking front, z: foam left behind, w: how steep and thin the face is */
vec4 surfAt(float s,float x){
  float p=(uTime+arrival(x)+travel(s))/PERIOD, m=floor(p+0.5), d=p-m;
  float A=waveAmp(m,x), sb=9.0+19.0*A;
  float sh=smoothstep(85.0,sb,s), brk=1.0-smoothstep(sb-5.0,sb+1.0,s);
  float H=A*mix(0.30,1.25,sh)*mix(0.36,1.0,smoothstep(1.0,sb,s))*smoothstep(-5.0,3.0,s);
  float wa=mix(0.24,0.042,sh), wb=mix(0.24,0.15,sh), r=d/(d<0.0?wa:wb);
  float e=exp(-r*r);
  float last=floor(p), tl=(p-last)*PERIOD, Al=waveAmp(last,x), brl=1.0-smoothstep(4.0+19.0*Al,10.0+19.0*Al,s);
  float front=brk*exp(-pow((d+0.012)/0.034,2.0));
  float trail=brl*exp(-tl/2.7);
  float face=sh*(1.0-brk*0.7)*exp(-pow((d+0.022)/0.03,2.0));
  return vec4(H*(e-0.22),front,trail,face*A);
}`;

let N: Float32Array | null = null;
export const setSurfNoise = (d: Float32Array) => { N = d; };
function n1(x: number, y: number): number {
  const u = (x / NOISE_CELLS) * NOISE_SIZE - 0.5, v = (y / NOISE_CELLS) * NOISE_SIZE - 0.5;
  const xi = Math.floor(u), yi = Math.floor(v), fx = u - xi, fy = v - yi, M = NOISE_SIZE - 1;
  const g = (a: number, b: number) => N![((b & M) * NOISE_SIZE + (a & M)) * 4];
  return (g(xi, yi) * (1 - fx) + g(xi + 1, yi) * fx) * (1 - fy) + (g(xi, yi + 1) * (1 - fx) + g(xi + 1, yi + 1) * fx) * fy;
}
const ss = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const arrival = (x: number) => (n1(x * 0.014, 0.37) - 0.5) * 9 + x * 0.01;
const waveAmp = (m: number, x: number) => 0.42 + n1(m * 0.73 + 0.2, x * 0.026 + m * 3.71);
const runup = (m: number, x: number) => { const a = waveAmp(m, x); return 1.5 + 8 * a * a * (0.8 + 0.4 * n1(x * 0.21, m * 1.93)) + 1.1 * (n1(x * 0.75, m * 2.3) - 0.5); };
const swash = (a: number, R: number) => { if (a < 0 || a > SWASH) return 0; const q = (a / SWASH) ** 0.72; return 4 * R * q * (1 - q); };

export function waterEdge(x: number): number {
  const p = (shared.uTime.value + arrival(x)) / PERIOD, m = Math.floor(p), a = (p - m) * PERIOD;
  const e1 = swash(a, runup(m, x)), e2 = swash(a + PERIOD, runup(m - 1, x));
  return 0.5 * (e1 + e2 + Math.sqrt((e1 - e2) ** 2 + 0.5));
}
/** What the surf at `x` sounds like now: `crash` as a wave breaks and rolls in, `wash` as the sheet of water runs up and drains back. Both 0 to about 1. */
export function surfSound(x: number) {
  let crash = 0; const t = shared.uTime.value + arrival(x);
  for (let k = -1; k < 2; k++) {
    const guess = Math.floor((t + 2.86 * (Math.sqrt(33) - 3.742)) / PERIOD) - k, A = waveAmp(guess, x), a = t + 2.86 * (Math.sqrt(23 + 19 * A) - 3.742) - guess * PERIOD; // seconds since this wave broke
    if (a > 0) crash += A * ss(0, 0.7, a) * Math.exp(-a / 2.3) * 0.95;
  }
  const now = waterEdge(x), T = shared.uTime.value; shared.uTime.value = T - 0.1; const v = (now - waterEdge(x)) / 0.1; shared.uTime.value = T;
  return { crash: Math.min(1.2, crash), wash: Math.min(1, Math.abs(v) / (v > 0 ? 5 : 2.2)) };
}
/** Depth of water above ground of height `ground` at a world position. 0 when dry. */
export function waterDepth(x: number, z: number, ground: number): number {
  const s = z - shoreZ(x);
  if (s < -16) return 0;
  const w = waterEdge(x);
  if (s < -w) return 0;
  const p = (shared.uTime.value + arrival(x) + 2.86 * (Math.sqrt(Math.max(s + 14, 0.5)) - 3.742)) / PERIOD;
  const m = Math.floor(p + 0.5), d = p - m, A = waveAmp(m, x), sb = 9 + 19 * A, sh = ss(85, sb, s);
  const H = A * mix(0.3, 1.25, sh) * mix(0.36, 1, ss(1, sb, s)) * ss(-5, 3, s);
  const r = d / (d < 0 ? mix(0.24, 0.042, sh) : mix(0.24, 0.15, sh));
  return Math.max(H * (Math.exp(-r * r) - 0.22) - ground, 0.015 + 0.1 * ss(0, 5, s + w));
}
