/**
 * Quiet music, composed as it plays: slow warm chords, and now and then a few plucked notes. It never repeats exactly.
 * At night there are fewer notes, and they sit lower.
 */
const RATE = 44100, BAR = 8, CHORDS = [[38, 53, 57, 64], [34, 53, 57, 60], [41, 53, 55, 60], [36, 52, 55, 62], [38, 53, 57, 60], [43, 53, 58, 62], [34, 50, 57, 65], [33, 52, 57, 60]], SCALE = [57, 60, 62, 65, 67, 69, 72, 74];
const hz = (m: number) => 440 * 2 ** ((m - 69) / 12);

/** A plucked string at 220 Hz (Karplus-Strong). */
function pluck() {
  const N = 200, b = new AudioBuffer({ length: RATE * 3, numberOfChannels: 1, sampleRate: RATE }), d = b.getChannelData(0), line = new Float32Array(N); let l = 0;
  for (let i = 0; i < N; i++) { l += ((Math.random() * 2 - 1) - l) * 0.35; line[i] = l; }
  let mean = 0; for (const v of line) mean += v / N; for (let i = 0; i < N; i++) line[i] -= mean;
  for (let i = 0; i < d.length; i++) { const k = i % N, v = line[k]; d[i] = v * Math.min(1, i / 60) * Math.min(1, (d.length - i) / 4000); line[k] = 0.4985 * (v + line[(k + 1) % N]); }
  let p = 0; for (const v of d) p = Math.max(p, Math.abs(v)); for (let i = 0; i < d.length; i++) d[i] /= p; return b;
}
/** The echo of a wide open place. Unlike other sounds, it has to be made at the device's own sample rate. */
function space(rate: number) {
  const n = Math.round(rate * 3.2), b = new AudioBuffer({ length: n, numberOfChannels: 2, sampleRate: rate });
  for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let l = 0; for (let i = 0; i < n; i++) { const t = i / n; l += ((Math.random() * 2 - 1) - l) * (0.5 - 0.42 * t); d[i] = l * Math.pow(1 - t, 2.6) * Math.min(1, i / 900); } } return b;
}

export class Music {
  private string = pluck(); private ctx: BaseAudioContext | null = null; private bus!: GainNode; private dry!: GainNode; private wet!: GainNode; private next = 0; private bar = 0; private note = 4; private near = 0; /** the plucked strings alone, softened */ private pick!: BiquadFilterNode; private pickGain!: GainNode; on = true;
  start(ctx: BaseAudioContext, out: AudioNode) {
    this.ctx = ctx; this.bus = ctx.createGain(); this.bus.gain.value = 0; this.bus.connect(out); this.dry = ctx.createGain(); this.dry.connect(this.bus); this.wet = ctx.createGain(); this.wet.gain.value = 0.5;
    this.pick = ctx.createBiquadFilter(); this.pick.type = 'lowpass'; this.pick.frequency.value = 1300; this.pick.Q.value = 0.4; this.pickGain = ctx.createGain(); this.pickGain.gain.value = 0.8; this.pick.connect(this.pickGain); this.pickGain.connect(this.dry); this.pickGain.connect(this.wet);
    const c = ctx.createConvolver(); c.buffer = space(ctx.sampleRate); this.wet.connect(c).connect(this.bus); this.next = ctx.currentTime + 2.5; this.set(this.on);
  }
  set(on: boolean) { this.on = on; if (!this.ctx) return; this.bus.gain.setTargetAtTime(on ? 0.62 + 0.3 * this.near : 0, this.ctx.currentTime, on ? 1.5 : 0.25); if (on) this.next = Math.max(this.next, this.ctx.currentTime + 0.3); }
  /** `rest`: 1 while the player rests by the fire, when the music comes a little closer. */
  update(dark: number, rest = 0) { const c = this.ctx; if (!c || !this.on) return; const near = Math.round(rest * 10) / 10; if (near !== this.near) { this.near = near; this.pickGain.gain.setTargetAtTime(near ? 0 : 0.8, c.currentTime, 0.4); this.bus.gain.setTargetAtTime(0.62 + 0.3 * near, c.currentTime, 0.8); } if (this.next < c.currentTime) this.next = c.currentTime + 0.1; while (this.next < c.currentTime + 1) { this.play(this.next, dark, rest > 0); this.next += BAR; } }
  private play(t: number, dark: number, calm: boolean) {
    const c = this.ctx!, chord = CHORDS[this.bar % CHORDS.length], few = dark > 0.5;
    chord.forEach((m, i) => { // each chord swells in as the last one fades
      const g = c.createGain(), f = c.createBiquadFilter(), lvl = i ? 0.017 : 0.030; f.type = 'lowpass'; f.frequency.setValueAtTime(300, t); f.frequency.linearRampToValueAtTime(few ? 620 : 860, t + 4); f.frequency.linearRampToValueAtTime(280, t + BAR + 3.5);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(lvl, t + 3); g.gain.setValueAtTime(lvl, t + BAR - 1.5); g.gain.linearRampToValueAtTime(0, t + BAR + 3.5); f.connect(g); g.connect(this.dry); g.connect(this.wet);
      for (const cents of i ? [-7, 6] : [0]) { const o = c.createOscillator(); o.type = i ? 'sawtooth' : 'triangle'; o.frequency.value = hz(m); o.detune.value = cents; o.connect(f); o.start(t); o.stop(t + BAR + 3.6); }
    });
    if (this.bar++ % 4 === 3 || calm) return; // a bar of rest; by the camp fire, chords alone
    for (let k = 0; k < 16; k++) {
      if (Math.random() > (few ? 0.14 : 0.24) * (k % 4 === 0 ? 1.8 : k % 2 ? 0.6 : 1)) continue;
      this.note = Math.max(0, Math.min(SCALE.length - 1, this.note + Math.round((Math.random() - 0.5) * 4.4))); const s = c.createBufferSource(), g = c.createGain(), p = c.createStereoPanner(), m = SCALE[this.note] - (few ? 12 : 0);
      s.buffer = this.string; s.playbackRate.value = 2 ** ((m - 57) / 12); g.gain.value = 0.040 + 0.035 * Math.random(); p.pan.value = (Math.random() - 0.5) * 0.7; s.connect(g).connect(p); p.connect(this.pick); s.start(t + k * (BAR / 16) + Math.random() * 0.025);
    }
  }
}
