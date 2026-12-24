import * as THREE from 'three';
import { startWork } from './work';
import { noiseTexture, rippleTexture } from './world/textures';
import { shared } from './world/shared';
import { setSurfNoise } from './world/surf';
import { buildTerrain, groundAt, setField, WIND } from './world/terrain';
import { buildOcean } from './world/ocean';
import { buildScatter } from './world/scatter';
import { buildCamp } from './world/camp';
import { buildSky } from './world/sky';
import { Daylight } from './world/daylight';
import { Wind } from './world/wind';
import { Birds } from './world/birds';
import { Crabs } from './world/crabs';
import { Dolphins, type Splash } from './world/dolphins';
import { Tumbleweeds } from './world/tumbleweeds';
import { Devils } from './fx/devils';
import { GameAudio } from './audio';
import { Rig, VIEWS } from './camera';
import { savedCar, Settings, type Options } from './settings';
import { Lobby, progress, Toolbar } from './ui';
import { carById } from './car/cars';
import { loadCar } from './car/model';
import { Rest } from './rest';
import { FIRE, PARK } from './world/camp';
import { NightLife } from './world/nightlife';
import { MiniMap } from './map';
import { Touch } from './touch';
import { Pipeline } from './render';
import { Vehicle } from './car/vehicle';
import { CarLights } from './car/lights';
import { Tracks } from './fx/tracks';
import { Spray } from './fx/spray';

// Everything that can be made or fetched in the background starts first, all at the same time.
const work = startWork(), coming = loadCar(carById(savedCar())).catch(() => loadCar(carById('patrol'))); Vehicle.prepare().catch(() => {});
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.info.autoReset = false;
document.body.prepend(renderer.domElement);
const pipe = new Pipeline(renderer), scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(34, 1, 2, 2600);

const mark: string[] = []; let tm = performance.now(); const lap = (n: string) => { const t = performance.now(); mark.push(`${n} ${Math.round(t - tm)}`); tm = t; };
await progress(0.12, 'Shaping the dunes');
const tracks = new Tracks(renderer), spray = new Spray(), day = new Daylight(), sky = buildSky(scene, renderer); lap('sky');
await progress(0.3, 'Shaping the dunes');
const noise = await work.noise; setSurfNoise(noise.data); shared.uNoise.value = noiseTexture(noise.half); setField(await work.field); lap('heights');
await progress(0.42, 'Planting the grass');
const scatter = buildScatter(await work.rocks); const camp = buildCamp(scatter.pebbles); scene.add(scatter.group, camp.group, spray.mesh);
lap('plants');
await progress(0.55, 'Filling the sea');
scene.add(buildTerrain(await work.chunks), buildOcean()); shared.uRipple.value = rippleTexture(await work.ripples); lap('land and sea');
await progress(0.68, 'Bringing the car');
const car = await Vehicle.create(coming, scatter, camp.solids, 2, 53, 1.3); scene.add(car.group); const lights = new CarLights(car.group, car.spec);
const wind = new Wind(scene), birds = new Birds(car.pos), weeds = new Tumbleweeds(), devils = new Devils(); scene.add(birds.mesh, weeds.mesh, devils.mesh); lap('props and physics');
await progress(0.8, 'Tuning the engine');
const audio = new GameAudio(await work.sounds); lap('sound');
const crabs = new Crabs(car.pos), dolphins = new Dolphins(car.pos), splash: Splash = (x, y, z, vx, vz, size) => { spray.splash(x, y, z, vx, vz, size); audio.water(x, z, size); }, night = new NightLife(scatter.palms); scene.add(night.mesh); scene.add(crabs.mesh, dolphins.mesh); lap('animals');

const view = { focus: new THREE.Vector3(8, 0, 34), yaw: 0.62, pitch: 0.86, dist: 42 };
const dom = renderer.domElement; dom.style.touchAction = 'none';
// One finger (or the mouse) turns the camera; two fingers pinch to zoom.
const fingers = new Map<number, { x: number; y: number }>();
const spread = () => { const [a, b] = [...fingers.values()]; return Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)); }, rig = new Rig(), zoom = (k: number) => { rest.leave(10); if (rig.mode !== 'high') rig.zoom(k); else view.dist = THREE.MathUtils.clamp(view.dist * k, 14, 110); };
dom.addEventListener('pointerdown', (e) => { fingers.set(e.pointerId, { x: e.clientX, y: e.clientY }); dom.setPointerCapture(e.pointerId); });
for (const n of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) dom.addEventListener(n, (e) => fingers.delete(e.pointerId));
dom.addEventListener('pointermove', (e) => {
  const f = fingers.get(e.pointerId); if (!f) return; const dx = e.clientX - f.x, dy = e.clientY - f.y, was = fingers.size === 2 ? spread() : 0; f.x = e.clientX; f.y = e.clientY;
  if (was) zoom(was / spread()); else if (fingers.size === 1) { rest.leave(10); if (rig.mode !== 'high') return rig.drag(dx, dy); view.yaw -= dx * 0.005; view.pitch = THREE.MathUtils.clamp(view.pitch + dy * 0.004, 0.03, 1.45); }
});
dom.addEventListener('wheel', (e) => { e.preventDefault(); zoom(Math.exp(e.deltaY * 0.001)); }, { passive: false });
const keys = new Set<string>();
addEventListener('keydown', (e) => { keys.add(e.code); if (/^(Arrow|Space)/.test(e.code)) e.preventDefault(); if (e.code === 'KeyT') wind.storm(car.pos); if (e.code === 'KeyN' && !e.repeat) day.skip(); if (e.code === 'KeyL' && !e.repeat) lights.toggle(); if (e.code === 'KeyC' && !e.repeat) nextView(); if (e.code === 'KeyO' && !e.repeat) settings.toggle(); if (e.code === 'KeyH' && !e.repeat) tools.help(); if (e.code === 'Escape') settings.shut(); if (e.code === 'KeyR') car.reset(e.shiftKey); if (e.code === 'KeyP') stats.style.display = stats.style.display === 'block' ? 'none' : 'block'; }); addEventListener('keyup', (e) => keys.delete(e.code)); addEventListener('blur', () => keys.clear());

// Browsers only allow sound after the player does something, so it starts on the first key or click.
const quiet = () => { try { return localStorage.getItem('desert-drive-muted') === '1'; } catch { return false; } }; audio.muted = quiet();
const wake = () => { if (!audio.ctx) audio.start(new AudioContext({ latencyHint: 'interactive' })); if (!document.hidden) void (audio.ctx as AudioContext).resume(); };
addEventListener('keydown', wake); addEventListener('pointerup', wake); addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse') wake(); }); // phones allow it only as a finger lifts
addEventListener('visibilitychange', () => { const c = audio.ctx as AudioContext | null; if (c) void (document.hidden ? c.suspend() : c.resume()); });
const setSound = (on: boolean) => { audio.setMuted(!on); try { localStorage.setItem('desert-drive-muted', audio.muted ? '1' : '0'); } catch { /* private browsing */ } };
addEventListener('keydown', (e) => { if (e.code === 'KeyM' && !e.repeat) settings.put({ sound: audio.muted }); });

/** What each picture quality means. */
const LOOKS = { low: { sharp: 0.6, samples: 0, glow: 0, shadow: 1024, grass: 0.4, spray: 0.4 }, medium: { sharp: 0.8, samples: 4, glow: 10, shadow: 2048, grass: 0.7, spray: 0.65 }, high: { sharp: 1, samples: 4, glow: 16, shadow: 4096, grass: 1, spray: 1 } };
const phone = matchMedia('(pointer: coarse)').matches, apply = (o: Options, what: keyof Options) => {
  if (what === 'quality') { const q = LOOKS[o.quality], full = o.quality === 'high'; pipe.quality(q.samples, q.glow); sky.detail(q.shadow); scatter.density(q.grass, o.quality !== 'low'); spray.quality(q.spray, o.quality !== 'low'); lights.quality(full); sharp = 1; slow = seen = 0; resize(); }
  else if (what === 'car') void swap(o.car);
  else if (what === 'camera') { if (started) rig.switch(o.camera, camera); } else if (what === 'music') audio.music.set(o.music); else setSound(o.sound);
};
/** Fetch another car and put it where this one stands. The old one stays until the new one is ready to be drawn. */
async function swap(id: string) {
  lobby.sync(id);
  try { const look = await loadCar(carById(id)); if (settings.opts.car !== id || car.spec === look.spec) return; look.car.updateMatrixWorld(); renderer.setRenderTarget(pipe.rt); const drawn = renderer.compileAsync(look.car, camera, scene); renderer.setRenderTarget(null); await drawn; if (settings.opts.car !== id) return; car.fit(look); car.reset(!started); lights.fit(look.spec); audio.engine(look.spec.voice); }
  catch (e) { console.warn('That car would not load:', e); settings.say('That car would not load. Please try again.'); if (settings.opts.car === id) settings.put({ car: car.spec.id }); }
}
const settings = new Settings(phone, audio.muted, apply), nextView = () => { rest.leave(6); settings.put({ camera: VIEWS[(VIEWS.indexOf(settings.opts.camera) + 1) % VIEWS.length] }); }; audio.music.on = settings.opts.music; audio.engine(car.spec.voice); if (settings.opts.car !== car.spec.id) settings.opts.car = car.spec.id;
let slow = 0, seen = 0, sharp = 1, tall = 1; // sharp: picture detail, lowered on phones that struggle. tall: step back on upright screens so the road ahead fits.
const resize = () => { pipe.setSize(innerWidth, innerHeight, Math.min(devicePixelRatio, 1.5) * LOOKS[settings.opts.quality].sharp * sharp); camera.aspect = innerWidth / innerHeight; tall = THREE.MathUtils.clamp(Math.pow(camera.aspect, -0.6), 1, 1.6); camera.updateProjectionMatrix(); };
addEventListener('resize', resize);

const hud = document.getElementById('hud')!, stats = document.getElementById('stats')!;
const thumbs = new Touch(), tools = new Toolbar({ view: nextView, time: () => day.skip(), lights: () => lights.toggle(), storm: () => wind.storm(car.pos), reset: () => car.reset() }, settings);
const num = hud.querySelector('b')!, clock_ = document.getElementById('clock')!, input = { throttle: 0, steer: 0, brake: false }, target = new THREE.Vector3();
const on = (...c: string[]) => (c.some((k) => keys.has(k)) ? 1 : 0);
view.focus.copy(car.pos);
const map = new MiniMap();
// In the lobby the camera stays low beside the car, facing the light; then it rises to the driving view.
const rest = new Rest(camp.solids, scatter.palms, !matchMedia('(prefers-reduced-motion: reduce)').matches); let told = false;
let started = false, intro = 1, still = matchMedia('(prefers-reduced-motion: reduce)').matches, swing = 0, facing = 0, arrive = still ? 0 : 1, shown = false; /* arrive: 1 when the loading picture opens, 0 once the lobby camera has glided in */ const cam = { yaw: 0, pitch: 0, dist: 0 };
/** Which way the lobby camera faces: towards the sun or the moon. */
const scenic = () => (lobby.hour < 12 ? 0.42 : lobby.hour < 17 ? 0.12 : lobby.hour < 20 ? -0.37 : 0.2);
const SOFT_DAY = new THREE.Color(0.95, 0.72, 0.52), SOFT_NIGHT = new THREE.Color(0.36, 0.4, 0.5);
const ahead = new THREE.Vector3(), look = () => (started && rig.mode !== 'high' ? rig.yaw : cam.yaw);
apply(settings.opts, 'quality');
let frames = 0, clock = 0, last = performance.now();
function step(dt: number) {
  shared.uTime.value += dt;
  input.throttle = on('KeyW', 'ArrowUp') - on('KeyS', 'ArrowDown') || thumbs.throttle; input.steer = on('KeyA', 'ArrowLeft') - on('KeyD', 'ArrowRight') || thumbs.steer; input.brake = !!on('Space') || thumbs.brake;
  if (!started) { input.throttle = input.steer = 0; input.brake = false; }
  rest.update(dt, car, !started || input.throttle !== 0 || input.steer !== 0 || input.brake || wind.inStorm > 0.3, camera.aspect); document.body.classList.toggle('calm', rest.on); document.body.classList.toggle('film', rest.on && rest.film);
  if (started && !told && intro === 0 && Math.hypot(car.pos.x - FIRE.x, car.pos.z - FIRE.z) < 26) { told = true; settings.say('Park between the stones by the camp for the best view.'); }
  lights.glare = THREE.MathUtils.damp(lights.glare, rest.on ? 0.22 : !started || rig.mode === 'high' ? 1 : rig.mode === 'chase' ? 0.6 : 0.3, 4, dt); day.update(dt, started); sky.relight(dt); camp.update(dt, started && !rest.on ? 1 - THREE.MathUtils.smoothstep(Math.hypot(car.pos.x - PARK.x, car.pos.z - PARK.z), 22, 34) : 0); wind.update(dt, car.pos); const shove = wind.inStorm * (0.35 + 0.35 * wind.gust); car.air.set(WIND.x * shove, 0, WIND.y * shove);
  car.hold = started && Math.hypot(car.pos.x - PARK.x, car.pos.z - PARK.z) < 2.6;
  devils.update(dt, car.pos, wind.gust, car.air); car.update(dt, input); car.group.updateMatrixWorld(); lights.update(dt, day.dark, wind.inStorm, input.brake || (input.throttle !== 0 && Math.sign(input.throttle) !== Math.sign(car.speed) && Math.abs(car.speed) > 1.2), car.group);
  weeds.update(dt, car.pos, car.vel, wind.gust); birds.update(dt, car.pos, car.speed, wind.gust, day.dark); night.update(dt, look()); crabs.update(dt, car.pos, car.speed); dolphins.update(dt, car.pos, splash);
  tracks.update(car.pos, car.wheels); spray.update(dt, car.wheels, car.forward, input.throttle, car.speed, camera, car.group, pipe.rt.height);
  // Look a little ahead of the car, and ease towards it so bumps never shake the camera.
  target.copy(car.pos).addScaledVector(car.vel, 0.42); target.y = car.pos.y;
  view.focus.x = THREE.MathUtils.damp(view.focus.x, target.x, 3.2, dt); view.focus.z = THREE.MathUtils.damp(view.focus.z, target.z, 3.2, dt); view.focus.y = THREE.MathUtils.damp(view.focus.y, target.y, 2, dt);
  audio.update(dt, car, input.throttle, input.brake, wind.gust, wind.inStorm, birds, look(), day.dark, rest.k);
  map.update(dt, car.pos.x, car.pos.z, Math.atan2(car.forward.x, car.forward.z), look());
  tools.lit(lights.on); num.textContent = String(Math.round(Math.abs(car.speed) * 3.6)); if (clock_.textContent !== day.label) clock_.textContent = day.label, map.dim(day.dark);
  if (started) intro = intro < 0.001 ? 0 : THREE.MathUtils.damp(intro, 0, 2.2, dt); else { swing += dt; if (shown) arrive = Math.max(0, arrive - dt / 3.4); facing = THREE.MathUtils.damp(facing, scenic(), 1.1, dt); }
  shared.uShow.value.lerpColors(SOFT_DAY, SOFT_NIGHT, day.dark).multiplyScalar(intro * (0.3 + 0.7 * Math.min(1, Math.max(0, day.hour - 16) / 2)));
  const glide = arrive * arrive * arrive;
  cam.yaw = THREE.MathUtils.lerp(view.yaw, facing - 0.38 * glide + (still ? 0 : 0.05 * Math.sin(swing * 0.2)), intro); cam.pitch = THREE.MathUtils.lerp(view.pitch, 0.075 + 0.10 * glide, intro); cam.dist = THREE.MathUtils.lerp(view.dist, 15.5 + 17 * glide, intro);
  if (started && rig.mode !== 'high') {
    const fov = rig.place(dt, camera, car, tall); rig.finish(dt, camera, fov, rig.mode === 'bonnet' ? 0.15 : 0.6); rest.apply(camera, tall);
    sky.follow(ahead.copy(car.pos).addScaledVector(car.forward, 50), 110); renderer.info.reset(); pipe.render(scene, camera); return;
  }
  const far = cam.dist * THREE.MathUtils.lerp(tall, 1, intro), c = Math.cos(cam.pitch) * far;
  camera.position.set(view.focus.x - Math.sin(cam.yaw) * c, view.focus.y + Math.sin(cam.pitch) * far, view.focus.z - Math.cos(cam.yaw) * c);
  camera.position.y = Math.max(camera.position.y, Math.max(0, groundAt(camera.position.x, camera.position.z)) + 1.1); // stay above sand and sea
  camera.up.set(0, 1, 0); camera.lookAt(ahead.copy(view.focus).setY(view.focus.y + 1.1 * intro)); rig.finish(dt, camera, 34 * THREE.MathUtils.lerp(1, tall, intro), cam.pitch < 0.35 ? 0.5 : 2); rest.apply(camera, tall);
  sky.follow(view.focus, far * 1.05);
  renderer.info.reset(); pipe.render(scene, camera);
}
const lobby = new Lobby((h) => day.go(h), () => { wake(); begin(); }, car.spec.id, (id) => settings.put({ car: id })); facing = scenic(); day.go(lobby.hour, true);
await progress(0.92, 'Almost there');
// Build every shader now, including the ones not on screen yet, so the first storm does not cause a hitch.
const t0 = performance.now(); renderer.setRenderTarget(pipe.rt); renderer.compile(scene, camera); step(0);
// Draw everything once, also what lies behind the camera, so that nothing has to be sent to the graphics card while the view opens.
const culled: THREE.Object3D[] = []; scene.traverse((o) => { if (o.frustumCulled) { o.frustumCulled = false; culled.push(o); } });
wind.mesh.visible = true; pipe.render(scene, camera); for (const o of culled) o.frustumCulled = true; console.info(`first frame ${(performance.now() - t0).toFixed(0)} ms, total ${performance.now().toFixed(0)} ms (${mark.join(', ')})`);
// When frames run long, first try a simpler picture, unless the player chose one; phones then give up some sharpness too.
let hard = 0; const adapt = (ms: number) => { if (!started || ms > 250 || document.hidden) return; seen++; slow += ms; if (seen < 60) return; const slowly = slow / seen; seen = slow = 0; hard = slowly > 30 ? hard + 1 : 0; if (hard > 2) { hard = 0; settings.easier(); } else if (thumbs.active && slowly > 24 && sharp > 0.6) { sharp = Math.max(0.6, sharp * 0.84); resize(); } };
renderer.setAnimationLoop(() => { const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000); adapt(now - last); last = now; step(dt); frames++; clock += dt; if (clock > 0.5) { stats.textContent = `${Math.round(frames / clock)} fps · ${renderer.info.render.calls} draws`; frames = clock = 0; } });
function begin(now = false) {
  if (started) return; started = true; if (now) intro = 0; if (settings.opts.camera !== 'high') rig.switch(settings.opts.camera, camera); settings.shut(); lobby.leave(now);
  if (!now) setTimeout(() => settings.say(thumbs.active ? 'Slide your left thumb to steer. Gas and brake are on the right.' : 'Drive with W A S D. Press H to see all controls.', 6000), 1800);
}
// The graphics card still has pictures and shaders to take in; open only once frames come steadily, or after two seconds.
await new Promise<void>((go) => { let last = 0, good = 0; const end = setTimeout(go, 2000), f = (t: number) => { good = last && t - last < 40 ? good + 1 : 0; last = t; if (good > 5) { clearTimeout(end); go(); } else requestAnimationFrame(f); }; requestAnimationFrame(f); });
await progress(1, 'Ready'); await new Promise((go) => setTimeout(go, still ? 0 : 400)); shown = true; lobby.ready();
addEventListener('keydown', (e) => { if (/^(Enter|Space|Arrow.*|Key[WASD])$/.test(e.code)) begin(); });
Object.assign(window, { G: { view, renderer, scene, camera, shared, step, pipe, car, keys, wind, birds, day, lights, rig, settings, rest, night, sky, weeds, crabs, dolphins, devils, audio, thumbs, input, begin } });
