import { VIEWS, type View } from './camera';
import { CARS, carById } from './car/cars';
import { CLOSE } from './ui';
import { FOREST, SNOW } from './world/place';

export type Quality = 'low' | 'medium' | 'high';
export interface Options { car: string; quality: Quality; camera: View; music: boolean; sound: boolean }
/** Goes up when the first car changes, so that everyone meets the new one once. */
const LINEUP = 2;
const KEY = 'desert-drive-settings', LEVELS: Quality[] = ['low', 'medium', 'high'];

const HINT: Record<Quality, string> = { low: `Runs on older laptops and phones. Softer picture, ${SNOW || FOREST ? 'fewer trees' : 'thinner grass'}, simpler shadows.`, medium: 'A good balance for most devices.', high: 'The full picture, for a gaming laptop or desktop.' };

/** The car picked last time, if any. */
export const savedCar = () => { try { const s = JSON.parse(localStorage.getItem(KEY) ?? '{}') as { car?: string; lineup?: number }; return s.lineup === LINEUP ? s.car ?? '' : ''; } catch { return ''; } };

/** The settings panel. Choices are remembered in this browser. */
export class Settings {
  opts: Options; /** true once the player has picked a quality */ chosen = false; private box = document.createElement('dialog'); private sheets: HTMLDialogElement[] = []; private note = document.createElement('div'); private timer = 0;
  constructor(phone: boolean, muted: boolean, private changed: (o: Options, what: keyof Options) => void) {
    this.opts = { car: CARS[0].id, quality: phone ? 'medium' : 'high', camera: 'high', music: true, sound: !muted };
    try { const s = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Options>; if (LEVELS.includes(s.quality!)) { this.opts.quality = s.quality!; this.chosen = true; } if (VIEWS.includes(s.camera!)) this.opts.camera = s.camera!; this.opts.car = carById(savedCar()).id; if (typeof s.music === 'boolean') this.opts.music = s.music; } catch { /* private browsing, or a damaged entry */ }
    const group = (name: string, title: string, list: [string, string][], hint = '') => `<fieldset><legend>${title}</legend><div class="row">${list.map(([v, t]) => `<label><input type="radio" name="${name}" value="${v}"><span>${t}</span></label>`).join('')}</div>${hint}</fieldset>`, yes: [string, string][] = [['1', 'On'], ['0', 'Off']];
    this.box.id = 'set'; this.box.className = 'panel'; this.box.setAttribute('aria-label', 'Settings');
    this.box.innerHTML = `<header><h2>Settings</h2>${CLOSE}</header>${CARS.length > 1 ? group('car', 'Car', CARS.map((c) => [c.id, c.short])) : ''}${group('quality', 'Picture quality', [['low', 'Low'], ['medium', 'Medium'], ['high', 'High']], '<p id="hint"></p>')}${group('camera', 'Camera', [['high', 'Above'], ['chase', 'Chase'], ['bonnet', 'Bonnet']])}${group('music', 'Music', yes)}${group('sound', 'All sound', yes)}<p class="credit">Car ${CARS.length > 1 ? 'models' : 'model'}: ${CARS.map((c) => c.credit).join('. ')}</p>`;
    this.note.id = 'note'; this.note.setAttribute('role', 'status'); document.body.append(this.box, this.note); this.dialog(this.box);
    this.box.addEventListener('change', (e) => { const i = e.target as HTMLInputElement; if (i.name === 'quality') { this.chosen = true; this.put({ quality: i.value as Quality }); } else if (i.name === 'car') this.put({ car: i.value }); else if (i.name === 'camera') this.put({ camera: i.value as View }); else if (i.name === 'music') this.put({ music: i.value === '1' }); else this.put({ sound: i.value === '1' }); });
    // A click anywhere else closes the panel; a click on the button that opened it is left to that button.
    addEventListener('pointerdown', (e) => { const t = e.target as Element; if (this.sheets.some((d) => d.open && !d.contains(t)) && !t.closest?.('#gear,#bkeys,#links')) this.shut(); }, true);
    this.show();
  }
  get open() { return this.box.open; }
  /** Give a panel its close button, and keep its keys from driving the car or starting the game. */
  dialog(d: HTMLDialogElement) {
    this.sheets.push(d); d.querySelector('.shut')!.addEventListener('click', () => this.shut());
    d.addEventListener('keydown', (e) => { e.stopPropagation(); if (/^(Escape|KeyO|KeyH)$/.test(e.code)) { e.preventDefault(); this.shut(); } });
  }
  /** Open one panel, closing any other, or close it if it is open. */
  flip(d: HTMLDialogElement) { const was = d.open; this.shut(); if (was) return; this.note.className = ''; this.show(); d.show(); (d.querySelector<HTMLElement>('input:checked') ?? d.querySelector<HTMLElement>('.shut')!).focus({ preventScroll: true }); this.mark(); }
  shut() { for (const d of this.sheets) if (d.open) { d.close(); (document.activeElement as HTMLElement | null)?.blur(); } this.mark(); }
  toggle(on = !this.box.open) { if (on !== this.box.open) this.flip(this.box); }
  private mark() { for (const [id, d] of [['gear', this.box], ['bkeys', this.sheets.find((q) => q.id === 'keys')]] as const) document.getElementById(id)?.setAttribute('aria-expanded', String(!!d?.open)); }
  /** Change something, remember it and tell the game. */
  put(o: Partial<Options>) {
    for (const k of Object.keys(o) as (keyof Options)[]) if (this.opts[k] !== o[k]) { Object.assign(this.opts, { [k]: o[k] }); this.changed(this.opts, k); }
    try { const { car, quality, camera, music } = this.opts; localStorage.setItem(KEY, JSON.stringify({ lineup: LINEUP, car, camera, music, ...(this.chosen && { quality }) })); } catch { /* private browsing */ } this.show();
  }
  /** One step down when the device struggles, unless the player has picked a quality. */
  easier() { const i = LEVELS.indexOf(this.opts.quality); if (this.chosen || i < 1) return; this.put({ quality: LEVELS[i - 1] }); this.say(`Picture quality set to ${LEVELS[i - 1]} for smoother driving. You can change it in Settings.`); }
  say(text: string, ms = 5000) { this.note.textContent = text; this.note.classList.add('on'); clearTimeout(this.timer); this.timer = window.setTimeout(() => this.note.classList.remove('on'), ms); }
  private show() { const o = this.opts; for (const [n, v] of [['car', o.car], ['quality', o.quality], ['camera', o.camera], ['music', o.music ? '1' : '0'], ['sound', o.sound ? '1' : '0']]) { const i = this.box.querySelector<HTMLInputElement>(`input[name=${n}][value="${v}"]`); if (i) i.checked = true; } this.box.querySelector('#hint')!.textContent = HINT[o.quality]; }
}
