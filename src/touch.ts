/**
 * Touch controls: the left thumb steers, the right thumb has the pedals, and small buttons sit along the top.
 * They stay hidden until the device is a phone or tablet, or someone touches the screen.
 */
export interface TouchActions { reset(): void; storm(): void; time(): void; mute(): boolean }

const CSS = `
#touch{display:none;touch-action:none;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;-webkit-tap-highlight-color:transparent}
.touch #touch{display:block}
#touch>*{position:fixed;touch-action:none}
#steer{left:0;bottom:0;width:46%;height:62%}
#ring{position:absolute;width:128px;height:128px;margin:-64px 0 0 -64px;border-radius:50%;border:2px solid #ffffff80;background:#0000001f;opacity:.55;transition:opacity .2s;box-sizing:border-box}
#ring i{position:absolute;left:50%;top:50%;width:56px;height:56px;margin:-28px 0 0 -28px;border-radius:50%;background:#ffffffb0}
#steer.on #ring{opacity:1}
#touch button{font:600 13px/1.15 system-ui,sans-serif;color:#fff;text-shadow:0 1px 2px #0009;border:2px solid #ffffff80;background:#00000038;border-radius:50%;padding:0}
#touch button.on{background:#ffffff70}
#gas{width:96px;height:96px;right:calc(20px + env(safe-area-inset-right));bottom:calc(30px + env(safe-area-inset-bottom))}
#stop{width:76px;height:76px;right:calc(130px + env(safe-area-inset-right));bottom:calc(20px + env(safe-area-inset-bottom))}
#hand{width:64px;height:64px;right:calc(104px + env(safe-area-inset-right));bottom:calc(114px + env(safe-area-inset-bottom))}
#bar{right:calc(12px + env(safe-area-inset-right));top:calc(12px + env(safe-area-inset-top));display:flex;gap:8px}
#touch #bar button{border-radius:22px;height:44px;min-width:58px;padding:0 10px;border-width:1px}
.touch #hud{left:calc(16px + env(safe-area-inset-left));top:calc(10px + env(safe-area-inset-top));bottom:auto;font-size:11px;max-width:min(46vw,300px)}
.touch #stats{top:200px}
`;

export class Touch {
  throttle = 0; steer = 0; brake = false; active = false;
  private held = { gas: false, stop: false };

  constructor(act: TouchActions, muted: boolean) {
    const style = document.createElement('style'); style.textContent = CSS; document.head.append(style);
    const root = document.createElement('div'); root.id = 'touch';
    root.innerHTML = `<div id="steer"><div id="ring"><i></i></div></div><button id="gas">Gas</button><button id="stop">Brake<br>Reverse</button><button id="hand">Hand<br>brake</button><div id="bar"><button id="btime">Time</button><button id="bstorm">Storm</button><button id="breset">Reset</button><button id="bmute"></button></div>`;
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

    const press = (id: string, f: () => void) => el(id).addEventListener('click', () => { f(); el(id).blur(); });
    press('breset', act.reset); press('bstorm', act.storm); press('btime', act.time); press('bmute', () => this.showSound(act.mute())); this.showSound(muted);
    if (matchMedia('(pointer: coarse)').matches) this.show(true);
    addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') this.show(true); }, true);
    addEventListener('keydown', () => this.show(false));
  }
  showSound(muted: boolean) { document.getElementById('bmute')!.textContent = muted ? 'Sound on' : 'Mute'; }
  private show(on: boolean) { this.active = on; document.body.classList.toggle('touch', on); }
}
