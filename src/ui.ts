import { CARS, carById } from './car/cars';
import type { Settings } from './settings';
import { FOREST, SNOW } from './world/place';

const I = (d: string) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const ICONS = {
  view: I('<path d="M3 8.5h3.5L8.3 6h7.4l1.8 2.5H21V19H3z"/><circle cx="12" cy="13.3" r="3.4"/>'), time: I('<path d="M12 3v2.5M4.9 6.9l1.7 1.7M19.1 6.9l-1.7 1.7M2.5 17h19M6.5 17a5.5 5.5 0 0 1 11 0M8 20.5h8"/>'),
  lights: I('<path d="M13 5h-1.5C7.5 5 4.5 8 4.5 12s3 7 7 7H13zM16.5 7l4-1M16.5 12H21M16.5 17l4 1"/>'), storm: I('<path d="M3 9h11.5a2.7 2.7 0 1 0-2.6-3.5M3 13h16a2.5 2.5 0 1 1-2.4 3.2M3 17h8.5a2.2 2.2 0 1 1-2 3"/>'),
  reset: I('<path d="M4.5 12a7.5 7.5 0 1 0 2.4-5.5L4.5 8.7M4.5 4v4.7h4.7"/>'), keys: I('<rect x="2.5" y="6" width="19" height="12.5" rx="2.5"/><path d="M6.5 10h.01M10.2 10h.01M13.9 10h.01M17.5 10h.01M8 14.5h8"/>'), set: I('<path d="M4 7.5h8.5M18.5 7.5H20M4 16.5h1.5M11.5 16.5H20"/><circle cx="15.5" cy="7.5" r="2.7"/><circle cx="8.5" cy="16.5" r="2.7"/>'),
};
export const CLOSE = `<button type="button" class="shut" aria-label="Close">${I('<path d="M6 6l12 12M18 6L6 18"/>')}</button>`;
const k = (...n: string[]) => n.map((x) => `<kbd>${x}</kbd>`).join(''), row = (what: string, how: string) => `<dt>${what}</dt><dd>${how}</dd>`;

export interface Actions { view(): void; time(): void; lights(): void; storm(): void; reset(): void }

const STORM = SNOW ? 'Call a snowstorm' : FOREST ? 'Call a rainstorm' : 'Call a sandstorm';
/** The row of buttons at the top right while driving, and the list of controls. */
export class Toolbar {
  private lamp: HTMLButtonElement; private sheet = document.createElement('dialog');
  constructor(act: Actions, private settings: Settings) {
    const bar = document.createElement('nav'); bar.id = 'tools'; bar.setAttribute('aria-label', 'Game controls'); const touch = 'touch' in window && matchMedia('(pointer: coarse)').matches;
    const add = (id: string, icon: string, name: string, key: string, run: () => void, cls = '') => { const b = document.createElement('button'); b.type = 'button'; b.id = id; b.className = cls; b.innerHTML = icon; b.setAttribute('aria-label', name); b.dataset.tip = touch ? name : `${name} (${key})`; b.addEventListener('click', () => { run(); if (!b.dataset.open) b.blur(); }); bar.append(b); return b; };
    add('bview', ICONS.view, 'Change camera', 'C', act.view); add('btime', ICONS.time, 'Next time of day', 'N', act.time); this.lamp = add('blamp', ICONS.lights, 'Lights', 'L', act.lights); add('bstorm', ICONS.storm, STORM, 'T', act.storm); add('breset', ICONS.reset, 'Reset the car', 'R', act.reset);
    add('bkeys', ICONS.keys, 'Controls', 'H', () => this.help(), 'keys'); add('gear', ICONS.set, 'Settings', 'O', () => settings.toggle());
    this.sheet.id = 'keys'; this.sheet.className = 'panel'; this.sheet.setAttribute('aria-label', 'Controls');
    this.sheet.innerHTML = `<header><h2>Controls</h2>${CLOSE}</header><dl class="keys">${row('Drive', k('W', 'A', 'S', 'D'))}${row('Handbrake', k('Space'))}${row('Look around', 'Drag')}${row('Zoom', 'Scroll')}${row('Change camera', k('C'))}${row('Next time of day', k('N'))}${row('Lights', k('L'))}${row(STORM, k('T'))}${row('Reset the car', k('R'))}${row('Mute', k('M'))}${row('Settings', k('O'))}</dl><dl class="thumbs">${row('Steer', 'Slide your left thumb')}${row('Drive', 'Gas and Brake, right thumb')}${row('Look around', 'Drag the view')}${row('Zoom', 'Pinch')}${row('Camera, time, lights, storm, reset', 'Top row')}</dl>`;
    document.body.append(bar, this.sheet); settings.dialog(this.sheet);
    document.querySelectorAll<HTMLElement>('#links [data-open]').forEach((b) => b.addEventListener('click', () => (b.dataset.open === 'keys' ? this.help() : settings.toggle())));
  }
  help() { this.settings.flip(this.sheet); }
  lit(on: boolean) { const v = String(on); if (this.lamp.getAttribute('aria-pressed') !== v) this.lamp.setAttribute('aria-pressed', v); }
}

const HOUR = SNOW ? 'desert-drive-hour-snow' : FOREST ? 'desert-drive-hour-forest' : 'desert-drive-hour', POOL = SNOW ? ['#46527a', '#34557e', '#4a4070', '#0a1424'] : FOREST ? ['#4d6660', '#3f6060', '#5e4a34', '#0b1614'] : ['#54465f', '#3c5b73', '#6b3436', '#0c1220'];
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
/** Loading progress, 0 to 1: the sun goes down behind the horizon. Waits for the picture to be drawn before the next heavy step. */
export async function progress(done: number, doing: string) {
  document.getElementById('sun')!.style.transform = `translate(-50%, calc(-50% + var(--drop) * ${(done * 1.42).toFixed(3)}))`; document.getElementById('stage')!.textContent = doing;
  await new Promise<void>((go) => { const t = setTimeout(go, 80); requestAnimationFrame(() => setTimeout(() => { clearTimeout(t); go(); }, 0)); });
}

/** The lobby: pick the light, then drive. `light` is told the chosen hour. */
export class Lobby {
  hour = 18.3; private root = document.getElementById('load')!; private go = document.getElementById('go') as HTMLButtonElement;
  private title: HTMLElement | null = null; private about: HTMLElement | null = null;
  constructor(private light: (hour: number) => void, start: () => void, car: string, choose: (id: string) => void) {
    if (CARS.length > 1) this.garage(car, choose);
    // The mountains open in late afternoon, when the low sun is still on the snow.
    const noon = SNOW ? 16.8 : 16; if (SNOW) { document.querySelector<HTMLInputElement>('#times input[value="16"]')!.value = '16.8'; this.hour = noon; }
    // The forest opens in the morning mist.
    const dawn = FOREST ? 9.2 : 7.8; if (FOREST) { const o = document.querySelector<HTMLInputElement>('#times input[value="7.8"]')!; o.value = '9.2'; o.parentElement!.querySelector('b')!.textContent = 'Morning'; this.hour = dawn; }
    document.querySelectorAll('#places a')[SNOW ? 1 : FOREST ? 2 : 0].setAttribute('aria-current', 'page');
    try { const h = Number(localStorage.getItem(HOUR)); if ([dawn, noon, 18.3, 21.5].includes(h)) this.hour = h; } catch { /* private browsing */ }
    const box = document.getElementById('times')!; box.querySelector<HTMLInputElement>(`input[value="${this.hour}"]`)!.checked = true; this.tint();
    box.addEventListener('change', (e) => { this.hour = Number((e.target as HTMLInputElement).value); this.tint(); this.light(this.hour); try { localStorage.setItem(HOUR, String(this.hour)); } catch { /* private browsing */ } });
    // Keys used to move around the lobby must not start the game; letters still do.
    document.getElementById('dock')!.addEventListener('keydown', (e) => { if (/^(Arrow|Space|Enter|Tab)/.test(e.code)) e.stopPropagation(); }); this.go.addEventListener('click', start);
  }
  /** The car's name between two arrows, above the Drive button. Shown only when there is more than one car. */
  private garage(id: string, choose: (id: string) => void) {
    const mid = document.createElement('div'), arrow = (d: string) => I(`<path d="${d}"/>`); mid.id = 'mid'; this.go.replaceWith(mid);
    mid.innerHTML = `<div id="pick" role="group" aria-label="Car"><button type="button" aria-label="Previous car">${arrow('M14.5 5.5L8 12l6.5 6.5')}</button><div aria-live="polite"><b></b><span></span></div><button type="button" aria-label="Next car">${arrow('M9.5 5.5L16 12l-6.5 6.5')}</button></div>`; mid.append(this.go);
    this.title = mid.querySelector('b'); this.about = mid.querySelector('span'); this.car(id);
    const step = (n: number) => { const i = CARS.findIndex((c) => c.id === id); id = CARS[(i + n + CARS.length) % CARS.length].id; this.car(id); choose(id); };
    mid.querySelectorAll<HTMLElement>('#pick button').forEach((b, k) => b.addEventListener('click', () => step(k ? 1 : -1)));
    mid.addEventListener('keydown', (e) => { if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') { e.preventDefault(); step(e.code === 'ArrowRight' ? 1 : -1); } });
    this.sync = (now) => { if (now !== id) { id = now; this.car(id); } };
  }
  /** Follow a choice made in Settings. */
  sync: (id: string) => void = () => {};
  private car(id: string) { const c = carById(id); this.title!.textContent = c.name; this.about!.textContent = SNOW ? c.snow : FOREST ? c.forest : c.about; }
  /** The title sits in a pool of deeper sky colour, a different one for each time of day. */
  private tint() { this.root.style.setProperty('--sky', POOL[this.hour < 12 ? 0 : this.hour < 17 ? 1 : this.hour < 20 ? 2 : 3]); this.root.classList.toggle('pool', this.hour > 17); }
  ready() { document.getElementById('dock')!.inert = false; this.root.classList.add('ready'); this.go.focus({ preventScroll: true }); }
  leave(now: boolean) { document.getElementById('dock')!.inert = true; document.body.classList.remove('intro'); this.root.classList.add('gone'); this.go.blur(); setTimeout(() => this.root.remove(), now || still ? 0 : 900); }
}
