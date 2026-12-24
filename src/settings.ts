import { VIEWS, type View } from './camera';

export type Quality = 'low' | 'medium' | 'high';
export interface Options { quality: Quality; camera: View; music: boolean; sound: boolean }
const KEY = 'desert-drive-settings', LEVELS: Quality[] = ['low', 'medium', 'high'];

const CSS = `
#gear{position:fixed;z-index:6;right:14px;top:12px;width:44px;height:44px;border-radius:50%;border:1px solid #ffffff80;background:#00000038;color:#fff;padding:0;cursor:pointer;display:grid;place-items:center}
#gear:hover{background:#00000060}#gear:focus-visible,#set :focus-visible{outline:3px solid #ffb35c;outline-offset:2px}
.touch #gear{right:calc(12px + env(safe-area-inset-right));top:calc(12px + env(safe-area-inset-top))}
#set{position:fixed;z-index:7;right:14px;top:66px;width:min(340px,calc(100vw - 28px));max-height:calc(100dvh - 82px);overflow:auto;box-sizing:border-box;padding:18px 20px 20px;border:0;border-radius:16px;margin:0;left:auto;background:#1d140cf0;color:#fff;font:14px/1.4 system-ui,sans-serif}
.touch #set{right:calc(12px + env(safe-area-inset-right));top:calc(64px + env(safe-area-inset-top))}
#set h2{margin:0 0 4px;font-size:20px}#set fieldset{border:0;padding:0;margin:14px 0 0;min-width:0}#set legend{padding:0;font-weight:600;margin-bottom:6px}
#set .row{display:flex;background:#ffffff17;border-radius:12px;padding:3px}
#set label{flex:1;position:relative;text-align:center}#set input{position:absolute;inset:0;width:100%;height:100%;margin:0;opacity:0;cursor:pointer}
#set span{display:block;padding:10px 4px;border-radius:9px}#set input:hover+span{background:#ffffff14}#set input:checked+span{background:#fff;color:#7a1008;font-weight:700}#set input:focus-visible+span{outline:3px solid #ffb35c}
#set p{margin:6px 0 0;font-size:12.5px;color:#e6d8c8}
#set button{margin-top:18px;width:100%;height:44px;border:0;border-radius:22px;background:#fff;color:#7a1008;font:700 15px system-ui,sans-serif;cursor:pointer}
#note{position:fixed;z-index:6;left:50%;top:18px;transform:translateX(-50%);max-width:calc(100vw - 150px);padding:10px 18px;border-radius:20px;background:#1d140ce8;color:#fff;opacity:0;transition:opacity .4s;pointer-events:none;text-align:center}#note.on{opacity:1}
.touch #note{top:calc(130px + env(safe-area-inset-top))}
`;
const HINT: Record<Quality, string> = { low: 'Runs on older laptops and phones. Softer picture, thinner grass, simpler shadows.', medium: 'A good balance for most devices.', high: 'The full picture, for a gaming laptop or desktop.' };

/** The settings panel. Choices are remembered in this browser. */
export class Settings {
  opts: Options; /** true once the player has picked a quality */ chosen = false; private box = document.createElement('dialog'); private gear = document.createElement('button'); private note = document.createElement('div'); private timer = 0;
  constructor(phone: boolean, muted: boolean, private changed: (o: Options, what: keyof Options) => void) {
    this.opts = { quality: phone ? 'medium' : 'high', camera: 'high', music: true, sound: !muted };
    try { const s = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Options>; if (LEVELS.includes(s.quality!)) { this.opts.quality = s.quality!; this.chosen = true; } if (VIEWS.includes(s.camera!)) this.opts.camera = s.camera!; if (typeof s.music === 'boolean') this.opts.music = s.music; } catch { /* private browsing, or a damaged entry */ }
    const style = document.createElement('style'); style.textContent = CSS; document.head.append(style);
    this.gear.id = 'gear'; this.gear.type = 'button'; this.gear.setAttribute('aria-label', 'Settings'); this.gear.title = 'Settings (O)'; this.gear.innerHTML = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="3"/><circle cx="8" cy="17" r="3"/></svg>';
    const group = (name: string, title: string, list: [string, string][], hint = '') => `<fieldset><legend>${title}</legend><div class="row">${list.map(([v, t]) => `<label><input type="radio" name="${name}" value="${v}"><span>${t}</span></label>`).join('')}</div>${hint}</fieldset>`, yes: [string, string][] = [['1', 'On'], ['0', 'Off']];
    this.box.id = 'set'; this.box.setAttribute('aria-label', 'Settings');
    this.box.innerHTML = `<h2>Settings</h2>${group('quality', 'Picture quality', [['low', 'Low'], ['medium', 'Medium'], ['high', 'High']], '<p id="hint"></p>')}${group('camera', 'Camera', [['high', 'Above'], ['chase', 'Chase'], ['bonnet', 'Bonnet']])}${group('music', 'Music', yes)}${group('sound', 'All sound', yes)}<button type="button">Done</button>`;
    this.note.id = 'note'; this.note.setAttribute('role', 'status'); document.body.append(this.gear, this.box, this.note);
    this.gear.addEventListener('click', () => this.toggle()); this.box.querySelector('button')!.addEventListener('click', () => this.toggle(false));
    this.box.addEventListener('change', (e) => { const i = e.target as HTMLInputElement; if (i.name === 'quality') { this.chosen = true; this.put({ quality: i.value as Quality }); } else if (i.name === 'camera') this.put({ camera: i.value as View }); else if (i.name === 'music') this.put({ music: i.value === '1' }); else this.put({ sound: i.value === '1' }); });
    // Keys pressed in the panel choose settings; they must not drive the car or start the game.
    for (const el of [this.box, this.gear] as HTMLElement[]) el.addEventListener('keydown', (e) => { if (el === this.gear && !/^(Enter|Space)$/.test(e.code)) return; e.stopPropagation(); if (el === this.box && (e.code === 'Escape' || e.code === 'KeyO')) { e.preventDefault(); this.toggle(false); } });
    addEventListener('pointerdown', (e) => { if (this.box.open && !this.box.contains(e.target as Node) && !this.gear.contains(e.target as Node)) this.toggle(false); }, true);
    this.show();
  }
  get open() { return this.box.open; }
  toggle(on = !this.box.open) { if (on === this.box.open) return; if (on) { this.show(); this.box.show(); this.box.querySelector<HTMLInputElement>('input:checked')?.focus(); } else { this.box.close(); this.gear.blur(); (document.activeElement as HTMLElement | null)?.blur(); } }
  /** Change something, remember it and tell the game. */
  put(o: Partial<Options>) {
    for (const k of Object.keys(o) as (keyof Options)[]) if (this.opts[k] !== o[k]) { Object.assign(this.opts, { [k]: o[k] }); this.changed(this.opts, k); }
    try { const { quality, camera, music } = this.opts; localStorage.setItem(KEY, JSON.stringify(this.chosen ? { quality, camera, music } : { camera, music })); } catch { /* private browsing */ } this.show();
  }
  /** One step down when the device struggles, unless the player has picked a quality. */
  easier() { const i = LEVELS.indexOf(this.opts.quality); if (this.chosen || i < 1) return; this.put({ quality: LEVELS[i - 1] }); this.say(`Picture quality set to ${LEVELS[i - 1]} for smoother driving. You can change it in Settings.`); }
  say(text: string, ms = 5000) { this.note.textContent = text; this.note.classList.add('on'); clearTimeout(this.timer); this.timer = window.setTimeout(() => this.note.classList.remove('on'), ms); }
  private show() { const o = this.opts; for (const [n, v] of [['quality', o.quality], ['camera', o.camera], ['music', o.music ? '1' : '0'], ['sound', o.sound ? '1' : '0']]) { const i = this.box.querySelector<HTMLInputElement>(`input[name=${n}][value="${v}"]`); if (i) i.checked = true; } this.box.querySelector('#hint')!.textContent = HINT[o.quality]; }
}
