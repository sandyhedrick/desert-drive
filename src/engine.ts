/**
 * The engine, simulated sample by sample on the audio thread: six cylinders fire in turn into two exhaust branches, which join
 * into one long pipe and a silencer. Only the firing speeds up with the revs; the pipes keep their own tone, as real ones do.
 */
export interface EngineKind { /** a motor's whine instead of cylinders */ electric?: boolean; /** firing times, as fractions of a cycle */ fire: number[]; /** diesel clatter */ knock: number; /** pipe echo, 0-1 */ ring: number; /** silencer opening in Hz, at rest and added by load */ dull: number; open: number; /** breath through the intake */ breath: number; /** unevenness from one firing to the next */ rough: number; /** length of the tail pipe, metres */ pipe: number; gain: number }
const SMOOTH_SIX: EngineKind = { fire: [0, 1, 2, 3, 4, 5].map((i) => i / 6), knock: 0.05, ring: 0.42, dull: 640, open: 760, breath: 0.30, rough: 0.10, pipe: 2.9, gain: 1.0 };

export default SMOOTH_SIX;
/** Uneven firing into each side of the exhaust gives the V8 its burble. */
export const V8: EngineKind = { fire: [0, 1, 3, 2, 5, 4, 6, 7].map((i) => i / 8), knock: 0.02, ring: 0.50, dull: 420, open: 900, breath: 0.34, rough: 0.16, pipe: 2.3, gain: 1.05 };
/** Busier and brighter than the Patrol's six, with short pipes. */
export const FLAT_SIX: EngineKind = { ...SMOOTH_SIX, ring: 0.36, dull: 560, open: 1050, rough: 0.12, pipe: 1.7 };
export const ELECTRIC: EngineKind = { ...SMOOTH_SIX, electric: true, gain: 0.5 };

const WORKLET = /* js */ `
class Line { constructor(n){ this.b=new Float32Array(n); this.i=0; this.n=n; } read(){ return this.b[this.i]; } write(v){ this.b[this.i]=v; if(++this.i>=this.n) this.i=0; } }
registerProcessor('engine', class extends AudioWorkletProcessor {
  static get parameterDescriptors(){ return [{name:'rpm',defaultValue:720,automationRate:'a-rate'},{name:'load',defaultValue:0,automationRate:'a-rate'}]; }
  constructor(o){ super(); this.setup(o.processorOptions); this.port.onmessage=e=>this.setup(e.data); }
  setup(k){
    const m=c=>Math.max(8,Math.round(2*c/500*sampleRate)); // there and back at the speed of sound in hot gas
    this.k=k; this.p=this.p||0; this.n=k.fire.length; this.cyl=k.fire.map(()=>({amp:1,at:0,age:9,trim:1+(Math.random()-0.5)*k.rough*1.4}));
    this.a=new Line(m(0.62)); this.b=new Line(m(0.79)); this.t=new Line(m(k.pipe)); this.la=this.lb=this.lt=0; this.s1=this.s2=this.s3=0; this.dc=this.px=0; this.wob=this.w2=0; this.hiss=0; this.k1=this.k2=this.k3=this.k4=0; this.in1=0; this.body=0; this.bv=0; this.env=0.1;
  }
  process(_,out,par){
    const o=out[0][0], k=this.k, dt=1/sampleRate, R=par.rpm, D=par.load;
    if(k.electric){ const TAU=6.283185307; for(let i=0;i<o.length;i++){ const v=Math.max(0,(R.length>1?R[i]:R[0])-720), load=D.length>1?D[i]:D[0]; // two soft tones that climb with speed, over a low hum
      this.p=(this.p+(38+v*0.075)*dt)%1; this.q=((this.q||0)+(38+v*0.075)*3.02*dt)%1; const a=Math.min(1,v/260)*(0.28+0.72*load), w=Math.random()*2-1; this.hiss+=(w-this.hiss)*0.05;
      o[i]=(Math.sin(TAU*this.p)*0.55+Math.sin(TAU*2*this.p)*0.16+Math.sin(TAU*this.q)*0.13+this.hiss*0.10)*a*k.gain; } return true; }
    for(let i=0;i<o.length;i++){
      const rpm=R.length>1?R[i]:R[0], load=D.length>1?D[i]:D[0];
      // Revs never sit perfectly still, least of all at idle.
      this.wob+=((Math.random()*2-1)-this.wob)*0.0004; this.w2+=(this.wob-this.w2)*0.0006; const rate=rpm*(1+this.w2*(rpm<1100?5.0:2.2)*(0.6+k.rough*2));
      const was=this.p; this.p+=rate/120*dt; const turn=this.p>=1; if(turn) this.p-=1;
      let ga=0, gb=0, suck=0, bang=0;
      for(let c=0;c<this.n;c++){
        const y=this.cyl[c], at=k.fire[c]+y.at;
        if(turn? (at>=was||at<this.p) : (at>=was&&at<this.p)){ y.age=0; y.amp=y.trim*(1+(Math.random()*2-1)*k.rough*(1.5-load)); y.at=(Math.random())*0.004*(1+k.rough*3); }
        y.age+=dt; const deg=y.age*rate*6; // crank degrees since this cylinder fired
        if(deg<230){
          // Exhaust valve opens: a sharp burst of pressure, then the piston pushes out the rest.
          const blow=deg<16?deg/16:Math.exp(-(deg-16)/(26+20*load)), push=0.22*Math.sin(Math.PI*Math.min(1,deg/200));
          const g=y.amp*((0.55+0.45*load)*blow+(0.45+0.15*load)*push); if(c%2) gb+=g; else ga+=g;
          suck+=0.5*Math.sin(Math.PI*Math.min(1,deg/190)); bang+=y.amp*Math.exp(-y.age/0.0016);
        }
      }
      // Branches, then the long pipe; each open end sends back an upside-down, duller echo.
      this.la+=(this.a.read()-this.la)*0.42; const ea=ga-this.la*k.ring; this.a.write(ea);
      this.lb+=(this.b.read()-this.lb)*0.42; const eb=gb-this.lb*k.ring; this.b.write(eb);
      const join=(ea+eb*0.86)*0.6; this.lt+=(this.t.read()-this.lt)*0.24; const e=join-this.lt*k.ring*1.12; this.t.write(e);
      // Gas rushing past: noise that swells with each burst.
      const w=Math.random()*2-1; this.hiss+=(w-this.hiss)*0.30; const rough=e*0.9+this.hiss*Math.abs(ga+gb)*(0.10+0.22*load);
      const drive=Math.tanh(rough*(1.0+0.45*load)), f=Math.min(0.5,6.2832*(k.dull+k.open*load+rpm*0.10)*dt);
      this.s1+=(drive-this.s1)*f; this.s2+=(this.s1-this.s2)*f; this.s3+=(this.s2-this.s3)*Math.min(0.6,f*2.2);
      // Intake breath and the clatter of combustion through the block (two fixed resonances).
      this.in1+=(this.hiss*suck-this.in1)*0.09; const kn=bang*w*k.knock*(1.15-0.35*load);
      const r1=6.2832*1150*dt, r2=6.2832*2350*dt; this.k1+=(kn-this.k2-this.k1*0.35)*r1; this.k2+=this.k1*r1; this.k3+=(kn-this.k4-this.k3*0.30)*r2; this.k4+=this.k3*r2;
      // The body shell hums along at about 95 Hz.
      const rb=6.2832*95*dt; this.bv+=(this.s2-this.body-this.bv*0.55)*rb; this.body+=this.bv*rb;
      const x=this.s3*0.8+this.s1*0.34+(drive-this.s1)*0.035+this.bv*0.30+this.in1*k.breath*(0.35+load)*2.2+(this.k1+this.k3*0.6)*0.55;
      this.dc=x-this.px+0.989*this.dc; this.px=x; // Ride the level gently, as an ear or a microphone would, so idle is heard and full throttle does not shout.
      this.env+=(Math.abs(this.dc)-this.env)*0.00012; o[i]=Math.tanh(this.dc*0.34/Math.pow(this.env+0.012,0.72))*k.gain;
    }
    return true;
  }
});`;

let url = '';
export async function createEngine(ctx: BaseAudioContext, kind: EngineKind) {
  url ||= URL.createObjectURL(new Blob([WORKLET], { type: 'text/javascript' }));
  await ctx.audioWorklet.addModule(url);
  return new AudioWorkletNode(ctx, 'engine', { numberOfInputs: 0, outputChannelCount: [1], processorOptions: kind });
}
