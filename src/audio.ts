import * as THREE from 'three';
import type { Vehicle } from './car/vehicle';
import SMOOTH_SIX, { createEngine, type EngineKind } from './engine';
import type { Birds } from './world/birds';
import { Music } from './music';
import { RATE, type Sounds } from './sounds';
import { FIRE as CAMPFIRE } from './world/camp';
import { HEARTH } from './world/snowland';
import { FOREST, SNOW } from './world/place';
import { EMBERS, FALL, shore } from './world/forestland';
import { shared } from './world/shared';
import { shoreZ, surfSound } from './world/surf';

const FIRE = SNOW ? HEARTH : FOREST ? EMBERS : CAMPFIRE;

/**
 * Every sound is made here, from noise and short synthesised pulses; there are no recordings.
 * sounds.ts makes the samples while the game loads. `start` builds the mixer, which browsers only allow after a key or click.
 */
const clamp = THREE.MathUtils.clamp, damp = THREE.MathUtils.damp, ss = THREE.MathUtils.smoothstep;
/** Quieter out in the bare dunes than by the grass behind the beach. */
const near2 = (inland: number) => 1 - 0.85 * ss(inland, 70, 130);
/** Overall gear ratios, chosen so changes fall at natural speeds for this car. */
const GEARS = [15.5, 9.2, 6.2, 4.7], IDLE = 720;
interface Voice { gain: AudioParam; tone: AudioParam; pan?: AudioParam }

export class GameAudio {
  private buf; music: Music; private ear = { x: 0, z: 0, yaw: 0 }; private breath = 0; private dive = 0; private kiteCall = 8; private settle = 4; private owl = 14; private song = 5;
  ctx: BaseAudioContext | null = null; muted = false;
  private out!: GainNode; private v!: Record<'sand' | 'skid' | 'splash' | 'wind' | 'grit' | 'rumble' | 'surfL' | 'surfR' | 'washL' | 'washR' | 'flame' | 'snap' | 'bugL' | 'bugR', Voice>; private motor: AudioWorkletNode | null = null; private motorGain!: GainNode; /** settles once the engine is running */ ready = Promise.resolve();
  private voice: EngineKind = SMOOTH_SIX;
  /** Another car, another engine. */
  engine(kind: EngineKind) { this.voice = kind; this.motor?.port.postMessage(kind); this.gear = 0; }
  private rpm = IDLE; private gear = 0; private shift = 0; private load = 0; private air = 0; private fall = 0; private cool = 0; private call = 2; private flying = -1; private old = new THREE.Vector3(); private oldP = new THREE.Vector3(); private last = new Map<AudioParam, number>();

  constructor(s: Sounds) {
    const b = (d: Float32Array<ArrayBuffer>) => { const a = new AudioBuffer({ length: d.length, numberOfChannels: 1, sampleRate: RATE }); a.copyToChannel(d, 0); return a; };
    this.buf = { pink: b(s.pink), brown: b(s.brown), crackle: b(s.crackle), cries: [b(s.cry0), b(s.cry1), b(s.cry2)], thump: b(s.thump), clank: b(s.clank), cricket: b(s.cricket), plunge: b(s.plunge), blow: b(s.blow), whistle: b(s.whistle), groan: b(s.groan), hoot: b(s.hoot), warbles: [b(s.warble0), b(s.warble1), b(s.warble2)] }; this.music = new Music(b(s.string));
  }
  start(ctx: BaseAudioContext) {
    this.ctx = ctx; this.last.clear(); this.flying = -1;
    this.out = ctx.createGain(); this.out.gain.value = this.muted ? 0 : 0.9;
    const lim = ctx.createDynamicsCompressor(); lim.threshold.value = -9; lim.ratio.value = 12; lim.knee.value = 6; lim.attack.value = 0.004; lim.release.value = 0.18; this.out.connect(lim).connect(ctx.destination);
    const loop = (b: AudioBuffer, type: BiquadFilterType, freq: number, q = 0.7, pan?: number, rate = 1) => {
      const s = ctx.createBufferSource(); s.buffer = b; s.loop = true; s.playbackRate.value = rate; const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q; const g = ctx.createGain(); g.gain.value = 0;
      const p = ctx.createStereoPanner(); p.pan.value = pan ?? 0; s.connect(f).connect(g).connect(p).connect(this.out); s.start(0, Math.random() * b.duration);
      return { gain: g.gain, tone: f.frequency, pan: p.pan } as Voice;
    };
    const { pink, brown } = this.buf;
    this.motor = null; this.motorGain = ctx.createGain(); this.motorGain.gain.value = 0; this.motorGain.connect(this.out);
    this.ready = createEngine(ctx, this.voice).then((n) => { if (this.ctx !== ctx) return; n.port.postMessage(this.voice); n.connect(this.motorGain); this.motor = n; }, (e) => console.warn('No engine sound:', e));
    this.v = { sand: loop(pink, 'bandpass', 500, 0.6), skid: loop(pink, 'bandpass', 1900, 0.8), splash: loop(pink, 'highpass', 900, 0.5), wind: loop(pink, 'bandpass', 380, 0.9), grit: loop(pink, 'bandpass', 4300, 0.6), rumble: loop(brown, 'lowpass', 160),
      surfL: loop(brown, 'lowpass', 900, 0.4, -0.6), surfR: loop(brown, 'lowpass', 900, 0.4, 0.6), washL: loop(pink, 'bandpass', 2600, 0.35, -0.6), washR: loop(pink, 'bandpass', 2600, 0.35, 0.6), flame: loop(brown, 'lowpass', 260), snap: loop(this.buf.crackle, 'lowpass', 2400), bugL: loop(this.buf.cricket, 'lowpass', 3000, 0.5, -0.5), bugR: loop(this.buf.cricket, 'lowpass', 3000, 0.5, 0.45, 0.93) };
    this.music.start(ctx, this.out);
  }
  setMuted(m: boolean) { this.muted = m; if (this.ctx) this.out.gain.setTargetAtTime(m ? 0 : 0.9, this.ctx.currentTime, 0.05); }

  private set(p: AudioParam, v: number, tau = 0.06) { const o = this.last.get(p); if (o !== undefined && Math.abs(o - v) < 0.0015 * Math.max(1, Math.abs(v))) return; this.last.set(p, v); p.setTargetAtTime(v, this.ctx!.currentTime, tau); }
  private hit(b: AudioBuffer, gain: number, rate = 1, pan = 0, delay = 0) {
    const c = this.ctx!, s = c.createBufferSource(), g = c.createGain(), p = c.createStereoPanner(); s.buffer = b; s.playbackRate.value = rate; g.gain.value = gain; p.pan.value = clamp(pan, -1, 1);
    s.connect(g).connect(p).connect(this.out); s.start(c.currentTime + delay);
  }

  /** Something broke the surface of the sea: a big splash for a leap, a breath for a dolphin rolling up. */
  water(x: number, z: number, size: number) {
    if (!this.ctx) return; const e = this.ear, dx = x - e.x, dz = z - e.z, d = Math.hypot(dx, dz), inland = Math.max(0, shoreZ(e.x) - e.z), pan = (-dx * Math.cos(e.yaw) + dz * Math.sin(e.yaw)) / (12 + d), far = (1 - ss(inland, 8, 26)) / (1 + Math.pow(d / 30, 1.6)); if (far < 0.05) return;
    if (size > 0.3) { if (this.dive > 0) return; this.dive = 2.5; this.hit(this.buf.plunge, 0.42 * Math.min(1.3, size) * far, 0.85 + Math.random() * 0.3, pan); } else if (this.breath < 0) { this.breath = 4; this.hit(this.buf.blow, 0.24 * far, 0.85 + Math.random() * 0.3, pan); }
  }

  /** `yaw` is the camera's, so that things on the right of the picture are heard on the right. */
  update(dt: number, car: Vehicle, throttle: number, brake: boolean, gust: number, storm: number, birds: Birds | null, yaw: number, dark: number, rest = 0) {
    if (!this.ctx || dt <= 0) return; this.ear.x = car.pos.x; this.ear.z = car.pos.z; this.ear.yaw = yaw; this.breath -= dt; this.dive -= dt; this.music.update(dark, rest);
    const v = this.v, rx = -Math.cos(yaw), rz = Math.sin(yaw), side = (x: number, z: number) => { const dx = x - car.pos.x, dz = z - car.pos.z; return clamp((dx * rx + dz * rz) / (12 + Math.hypot(dx, dz)), -0.85, 0.85); };
    const abs = Math.abs(car.speed); let down = 0, wet = 0, ice = 0, soft = 0, water = 0, slide = 0, spin = 0;
    car.wheels.forEach((w, i) => { if (w.contact) { down++; wet += w.wet / 4; ice += w.ice / 4; soft += w.soft / 4; water = Math.max(water, w.water); slide = Math.max(slide, w.side); } if (i > 1) spin = Math.max(spin, w.spin); });

    // Engine: follow the driven wheels through an automatic gearbox, easing off the throttle during each change.
    const wheel = (abs + (throttle ? spin * 0.55 : 0)) / car.spec.wheel.radius * 9.549, forward = car.speed > -0.5; this.shift = Math.max(0, this.shift - dt);
    if (!forward) this.gear = 0; else if (this.shift === 0) { if (this.gear < 3 && wheel * GEARS[this.gear] > (throttle ? 3150 : 2500) && down > 1) { this.gear++; this.shift = 0.28; } else if (this.gear > 0 && wheel * GEARS[this.gear] < 1350) { this.gear--; this.shift = 0.2; } }
    const pull = this.shift > 0 ? 0.1 : Math.abs(throttle), want = clamp(Math.max(IDLE + pull * 620 * (1 - ss(abs, 1, 7)), wheel * GEARS[this.gear]) + (down < 2 && throttle ? 900 : 0), IDLE, 3900) * (this.voice.electric ? 0 : 1) + (this.voice.electric ? IDLE + wheel * 5.2 : 0);
    this.rpm = damp(this.rpm, want, want > this.rpm ? 5 : 3.2, dt); this.load = damp(this.load, pull, 9, dt);
    if (this.motor) {
      const q = this.motor.parameters; this.set(q.get('rpm')!, this.rpm, 0.03); this.set(q.get('load')!, clamp(this.load * (0.55 + 0.45 * ss(this.rpm, 800, 2600)), 0, 1), 0.04);
      this.set(this.motorGain.gain, (0.098 + 0.026 * this.load + 0.015 * ss(this.rpm, 900, 3200)) * (1 - rest)); // resting by the fire, the engine is switched off
    }

    // Tyres: a soft rush on dry sand, duller on damp, and spray in the shallows.
    const roll = Math.pow(clamp(abs / 22, 0, 1.2), 1.25) * (down / 4), dry = 1 - wet * 0.45;
    this.set(v.sand.gain, roll * 0.36 * dry); this.set(v.sand.tone, 330 + abs * 26 - wet * 120);
    this.set(v.skid.gain, down ? clamp((slide - 1.2) * 0.045 + (throttle ? spin * 0.012 : 0) + (brake ? ss(abs, 1, 12) * 0.10 : 0), 0, 0.26) * dry : 0); this.set(v.skid.tone, 1300 + slide * 90);
    this.set(v.splash.gain, ss(water, 0.02, 0.35) * clamp(abs / 9, 0, 1) * 0.42, 0.09); this.set(v.splash.tone, 1300 - 800 * ss(water, 0.1, 0.9));

    if (SNOW) { // a muffled crunch in snow, almost nothing on ice
      this.set(v.sand.gain, roll * (0.17 + 0.24 * soft) * (1 - 0.72 * ice)); this.set(v.sand.tone, 250 + abs * 13 + 210 * ice);
      this.set(v.skid.gain, down ? clamp((slide - 1.2) * 0.030 + (throttle ? spin * 0.006 : 0), 0, 0.13) * (1 - 0.5 * ice) : 0); this.set(v.skid.tone, 720 + slide * 45);
      this.settle -= dt; if (ice > 0.7 && this.settle < 0) { this.settle = 9 + Math.random() * 13; this.hit(this.buf.groan, 0.13, 0.8 + Math.random() * 0.4, (Math.random() - 0.5) * 1.2); }
    }

    if (FOREST) { // a soft rush on earth, a wet hiss in mud, a low rumble over planks
      let mud = 0, wood = 0; for (const w of car.wheels) if (w.contact) { mud += w.mud / 4; wood += w.wood / 4; }
      this.set(v.sand.gain, roll * (0.17 + 0.12 * mud + 0.16 * wood)); this.set(v.sand.tone, (250 + abs * 14 + 260 * mud) * (1 - 0.5 * wood)); this.set(v.skid.gain, down ? clamp((slide - 1.2) * 0.026 + (throttle ? spin * 0.007 : 0), 0, 0.12) * (1 - 0.6 * wood) : 0); this.set(v.skid.tone, 620 + slide * 40);
    }

    // Landings and knocks.
    const jumped = car.pos.distanceTo(this.oldP) > abs * dt * 3 + 0.45, jolt = Math.hypot(car.vel.x - this.old.x, car.vel.z - this.old.z); this.cool -= dt;
    if (!down) { this.air += dt; this.fall = Math.min(this.fall, car.vel.y); } else { if (this.air > 0.16 && !jumped && this.cool <= 0) { const k = clamp(-this.fall / 7, 0.12, 1); this.hit(this.buf.thump, 0.65 * k, 1.1 - 0.25 * k); if (k > 0.4) this.hit(this.buf.clank, 0.10 * k, 0.8); this.cool = 0.2; } this.air = this.fall = 0; }
    if (jolt > 2 && !jumped && this.cool <= 0) { const k = clamp(jolt / 10, 0.2, 1); this.hit(this.buf.thump, 0.8 * k, 1.25); this.hit(this.buf.clank, 0.34 * k, 0.75 + Math.random() * 0.3); this.cool = 0.35; }
    this.old.copy(car.vel); this.oldP.copy(car.pos);

    // Wind, and the sand it carries.
    this.set(v.wind.gain, 0.035 + 0.13 * gust * gust + 0.05 * ss(abs, 8, 26) + 0.34 * storm, 0.25); this.set(v.wind.tone, 260 + 330 * gust + 160 * storm, 0.3); this.set(v.grit.gain, (0.012 * ss(gust, 0.5, 1) + 0.15 * storm) * (SNOW ? 0.3 : FOREST ? 0.12 : 1), 0.3); this.set(v.rumble.gain, 0.05 * gust + 0.62 * storm, 0.3);
    // The fire.
    const fd = Math.hypot(FIRE.x - car.pos.x, FIRE.z - car.pos.z) * (1 - 0.2 * rest), fg = 1 / (1 + Math.pow(fd / 9, 2.2)), fp = side(FIRE.x, FIRE.z); this.set(v.flame.gain, fg * 0.27); this.set(v.snap.gain, fg < 0.004 ? 0 : fg * 0.3); this.set(v.flame.pan!, fp); this.set(v.snap.pan!, fp);
    if (SNOW) { // an owl at night, an eagle now and then by day, both far away
      this.owl -= dt; if (this.owl < 0) { this.owl = 24 + Math.random() * 34; if (storm < 0.2) { if (dark > 0.6) this.hit(this.buf.hoot, 0.060, 0.94 + Math.random() * 0.1, (Math.random() - 0.5) * 1.4); else if (dark < 0.2) this.hit(this.buf.whistle, 0.022, 0.70 + Math.random() * 0.08, (Math.random() - 0.5) * 1.2); } }
    }
    if (FOREST) {
      // The river near by, the fall further up, leaves in the wind and rain on them.
      const rain = shared.uRain.value, by = 1 / (1 + Math.pow(Math.max(0, shore(car.pos.x, car.pos.z)) / 13, 1.7)), fallD = Math.hypot(FALL.x - car.pos.x, FALL.z - car.pos.z), roar = 1 / (1 + Math.pow(fallD / 30, 2)), p = side(FALL.x, FALL.z), t = shared.uTime.value;
      for (const [a, b, s] of [['surfL', 'washL', -1], ['surfR', 'washR', 1]] as const) { const near = roar * (0.65 + 0.35 * s * p), lap = 0.88 + 0.12 * Math.sin(t * 0.9 + s) * Math.sin(t * 0.37 + 2 * s); this.set(v[a].gain, 0.11 * by * lap + 0.36 * near, 0.3); this.set(v[a].tone, 520 + 380 * near, 0.3); this.set(v[b].gain, 0.018 * by * lap + 0.055 * near + 0.052 * rain + 0.006 + 0.02 * gust * gust, 0.3); this.set(v[b].tone, 1150 + 500 * near + 900 * rain, 0.4); }
      const bugs = 0.007 * dark * (1 - rain) * (1 - 0.6 * ss(abs, 4, 14)); this.set(v.bugL.gain, bugs, 0.5); this.set(v.bugR.gain, bugs * 0.7, 0.5);
      this.song -= dt; if (this.song < 0) { this.song = 5 + Math.random() * 13; if (dark < 0.35 && rain < 0.25 && storm < 0.2) this.hit(this.buf.warbles[Math.floor(Math.random() * 3)], 0.010 + 0.016 * Math.random(), 0.88 + Math.random() * 0.2, (Math.random() - 0.5) * 1.6); }
      this.owl -= dt; if (this.owl < 0) { this.owl = 20 + Math.random() * 30; if (dark > 0.6 && rain < 0.4) this.hit(this.buf.hoot, 0.055, 0.94 + Math.random() * 0.1, side(42.5, -386.5) * 0.7 + (Math.random() - 0.5) * 0.5); }
    }
    if (!birds) return; // away from the beach there is only the car and the wind

    // Surf, heard at two points along the shore and timed to the breakers on screen.
    const LOUD = 0.74, inland = Math.max(0, shoreZ(car.pos.x) - car.pos.z), near = 1 / (1 + Math.pow(inland / 26, 1.6)), flip = rx < 0 ? 1 : -1;
    ([['surfL', 'washL', 16], ['surfR', 'washR', -16]] as const).forEach(([roar, wash, off]) => {
      const s = surfSound(car.pos.x + off * flip); this.set(v[roar].gain, near * LOUD * (0.10 + 0.62 * s.crash), 0.12); this.set(v[roar].tone, (320 + 1500 * s.crash) * (0.35 + 0.65 * near), 0.15); this.set(v[wash].gain, near * near * LOUD * (0.02 + 0.13 * s.crash + 0.085 * s.wash), 0.12); this.set(v[wash].tone, 1900 + 1700 * s.wash, 0.2);
    });

    // Crickets sing in the grass around the camp after dark, and fall silent when the car comes tearing past.
    const bugs = 0.016 * dark * (1 - ss(gust, 0.8, 1)) * (0.18 + 0.82 / (1 + Math.pow(fd / 24, 2.4))) * near2(inland) * (1 - 0.6 * ss(abs, 4, 14)); this.set(v.bugL.gain, bugs, 0.5); this.set(v.bugR.gain, bugs * 0.7, 0.5);
    this.kiteCall -= dt; if (this.kiteCall < 0) { this.kiteCall = 14 + Math.random() * 22; const k = birds.list.find((b) => b.kite && Math.random() < 0.5); if (k && dark < 0.3) this.hit(this.buf.whistle, 0.085 / (1 + k.p.distanceTo(car.pos) / 22), 0.92 + Math.random() * 0.14, side(k.p.x, k.p.z)); }

    // Gulls: a cry now and then, and an outburst when the flock is put up.
    let up = 0, who = birds.list[0], best = 1e9; for (const b of birds.list) { if (b.kite || b.away === 1) continue; if (b.state === 'fly') up++; const q = b.p.distanceToSquared(car.pos) * (0.4 + Math.random()); if (q < best) { best = q; who = b; } }
    const gd = who.p.distanceTo(car.pos), say = (n: number, k: number) => { let t = 0; for (let i = 0; i < n; i++) { const b = this.buf.cries[Math.floor(Math.random() * 3)]; this.hit(b, (k * 0.15) / (1 + gd / 16), 0.88 + Math.random() * 0.26, side(who.p.x, who.p.z) + (Math.random() - 0.5) * 0.3, t); t += b.duration * (0.75 + Math.random() * 0.5); } };
    this.call -= dt; if (this.flying >= 0 && up - this.flying >= 2) { say(3, 1.3); this.call = Math.min(this.call, 0.35 + Math.random() * 0.5); } else if (this.call < 0) { this.call = 5 + Math.random() * 11; if (gd < 75 && dark < 0.4) say(2 + Math.floor(Math.random() * 4), 0.9); } this.flying = up;
  }
}
