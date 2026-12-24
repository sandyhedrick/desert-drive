/**
 * Touch controls: the left thumb steers, and the right thumb has the pedals.
 * They stay hidden until the device is a phone or tablet, or someone touches the screen.
 */
export class Touch {
  throttle = 0; steer = 0; brake = false; active = false;
  private held = { gas: false, stop: false };

  constructor() {
    const root = document.createElement('div'); root.id = 'touch';
    root.innerHTML = `<div id="steer"><div id="ring"><i></i></div></div><button id="gas">Gas</button><button id="stop">Brake</button><button id="hand">Hand<br>brake</button>`;
    document.body.append(root); const el = (id: string) => root.querySelector<HTMLElement>('#' + id)!;
    root.addEventListener('contextmenu', (e) => e.preventDefault());

    // Pedals: each follows its own finger, so gas and handbrake can be held together.
    const pedal = (id: string, set: (down: boolean) => void) => {
      const b = el(id); let finger = -1; const up = (e: PointerEvent) => { if (e.pointerId !== finger) return; finger = -1; b.classList.remove('on'); set(false); };
      b.addEventListener('pointerdown', (e) => { if (finger !== -1) return; finger = e.pointerId; b.setPointerCapture(finger); b.classList.add('on'); set(true); });
      b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('lostpointercapture', up);
    };
    const drive = () => { this.throttle = Number(this.held.gas) - Number(this.held.stop); };
    pedal('gas', (d) => { this.held.gas = d; drive(); }); pedal('stop', (d) => { this.held.stop = d; drive(); }); pedal('hand', (d) => { this.brake = d; });

    // Steering: the ring jumps to wherever the thumb lands, then sideways movement turns the wheels.
    const zone = el('steer'), ring = el('ring'), knob = ring.querySelector('i')!, REACH = 52; let finger = -1, x0 = 0;
    const home = () => { ring.style.left = 'calc(92px + env(safe-area-inset-left))'; ring.style.top = 'calc(100% - 92px - env(safe-area-inset-bottom))'; knob.style.transform = ''; }; home();
    zone.addEventListener('pointerdown', (e) => { if (finger !== -1) return; finger = e.pointerId; zone.setPointerCapture(finger); x0 = e.clientX; ring.style.left = `${x0}px`; ring.style.top = `${e.clientY - zone.getBoundingClientRect().top}px`; zone.classList.add('on'); });
    zone.addEventListener('pointermove', (e) => {
      if (e.pointerId !== finger) return; const x = Math.max(-1, Math.min(1, (e.clientX - x0) / REACH)), a = Math.max(0, Math.abs(x) - 0.06) / 0.94;
      this.steer = -Math.sign(x) * Math.pow(a, 1.3); knob.style.transform = `translateX(${x * REACH}px)`; // gentle near the middle
    });
    const let_go = (e: PointerEvent) => { if (e.pointerId !== finger) return; finger = -1; this.steer = 0; zone.classList.remove('on'); home(); };
    zone.addEventListener('pointerup', let_go); zone.addEventListener('pointercancel', let_go); zone.addEventListener('lostpointercapture', let_go);

    if (matchMedia('(pointer: coarse)').matches) this.show(true);
    addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') this.show(true); }, true);
    addEventListener('keydown', () => this.show(false));
  }
  private show(on: boolean) { this.active = on; document.body.classList.toggle('touch', on); }
}
