import * as THREE from 'three';
import { makeNoise, makeRipples } from './world/noise';
import { shared } from './world/shared';
import { setSurfNoise } from './world/surf';
import { buildField, buildTerrain, groundAt, WIND } from './world/terrain';
import { buildOcean } from './world/ocean';
import { buildScatter } from './world/scatter';
import { buildCamp } from './world/camp';
import { buildSky } from './world/sky';
import { Daylight } from './world/daylight';
import { Wind } from './world/wind';
import { Birds } from './world/birds';
import { Crabs } from './world/crabs';
import { Dolphins } from './world/dolphins';
import { Tumbleweeds } from './world/tumbleweeds';
import { Devils } from './fx/devils';
import { GameAudio } from './audio';
import { MiniMap } from './map';
import { Touch } from './touch';
import { Pipeline } from './render';
import { Vehicle } from './car/vehicle';
import { CarLights } from './car/lights';
import { Tracks } from './fx/tracks';
import { Spray } from './fx/spray';

const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.info.autoReset = false;
document.body.prepend(renderer.domElement);
const pipe = new Pipeline(renderer), scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(34, 1, 2, 2600);

const mark: string[] = []; let tm = performance.now(); const lap = (n: string) => { const t = performance.now(); mark.push(`${n} ${Math.round(t - tm)}`); tm = t; };
const noise = makeNoise(); setSurfNoise(noise.data);
const tracks = new Tracks(renderer), spray = new Spray(matchMedia('(pointer: coarse)').matches);
shared.uNoise.value = noise.tex; shared.uRipple.value = makeRipples(); lap('textures');
buildField(); lap('heights');
const day = new Daylight(), sky = buildSky(scene, renderer);
scene.add(buildTerrain(), buildOcean()); lap('meshes');
const scatter = buildScatter(); const camp = buildCamp(scatter.pebbles); scene.add(scatter.group, camp.group, spray.mesh);
const car = await Vehicle.create(scatter, camp.solids, 2, 53, 1.3); scene.add(car.group); const lights = new CarLights(car.group, matchMedia('(pointer: coarse)').matches);
const wind = new Wind(scene), birds = new Birds(car.pos), weeds = new Tumbleweeds(), devils = new Devils(); scene.add(birds.mesh, weeds.mesh, devils.mesh); lap('props and physics');
const crabs = new Crabs(car.pos), dolphins = new Dolphins(car.pos), splash = spray.splash.bind(spray); scene.add(crabs.mesh, dolphins.mesh); lap('animals');

const audio = new GameAudio(); lap('sound');

const view = { focus: new THREE.Vector3(8, 0, 34), yaw: 0.62, pitch: 0.86, dist: 42 };
const dom = renderer.domElement; dom.style.touchAction = 'none';
// One finger (or the mouse) turns the camera; two fingers pinch to zoom.
const fingers = new Map<number, { x: number; y: number }>();
const spread = () => { const [a, b] = [...fingers.values()]; return Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)); }, zoom = (k: number) => { view.dist = THREE.MathUtils.clamp(view.dist * k, 14, 110); };
dom.addEventListener('pointerdown', (e) => { fingers.set(e.pointerId, { x: e.clientX, y: e.clientY }); dom.setPointerCapture(e.pointerId); });
for (const n of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) dom.addEventListener(n, (e) => fingers.delete(e.pointerId));
dom.addEventListener('pointermove', (e) => {
  const f = fingers.get(e.pointerId); if (!f) return; const dx = e.clientX - f.x, dy = e.clientY - f.y, was = fingers.size === 2 ? spread() : 0; f.x = e.clientX; f.y = e.clientY;
  if (was) zoom(was / spread()); else if (fingers.size === 1) { view.yaw -= dx * 0.005; view.pitch = THREE.MathUtils.clamp(view.pitch + dy * 0.004, 0.03, 1.45); }
});
dom.addEventListener('wheel', (e) => { e.preventDefault(); zoom(Math.exp(e.deltaY * 0.001)); }, { passive: false });
const keys = new Set<string>();
addEventListener('keydown', (e) => { keys.add(e.code); if (/^(Arrow|Space)/.test(e.code)) e.preventDefault(); if (e.code === 'KeyT') wind.storm(car.pos); if (e.code === 'KeyN' && !e.repeat) day.skip(); if (e.code === 'KeyL' && !e.repeat) lights.toggle(); if (e.code === 'KeyR') car.reset(e.shiftKey); if (e.code === 'KeyP') stats.style.display = stats.style.display === 'block' ? 'none' : 'block'; }); addEventListener('keyup', (e) => keys.delete(e.code)); addEventListener('blur', () => keys.clear());

// Browsers only allow sound after the player does something, so it starts on the first key or click.
const quiet = () => { try { return localStorage.getItem('desert-drive-muted') === '1'; } catch { return false; } }; audio.muted = quiet();
const wake = () => { if (!audio.ctx) audio.start(new AudioContext({ latencyHint: 'interactive' })); if (!document.hidden) void (audio.ctx as AudioContext).resume(); };
addEventListener('keydown', wake); addEventListener('pointerup', wake); addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse') wake(); }); // phones allow it only as a finger lifts
addEventListener('visibilitychange', () => { const c = audio.ctx as AudioContext | null; if (c) void (document.hidden ? c.suspend() : c.resume()); });
const mute = () => { audio.setMuted(!audio.muted); showSound(); try { localStorage.setItem('desert-drive-muted', audio.muted ? '1' : '0'); } catch { /* private browsing */ } return audio.muted; };
addEventListener('keydown', (e) => { if (e.code === 'KeyM' && !e.repeat) mute(); });

let sharp = 1, tall = 1; // sharp: picture detail, lowered on phones that struggle. tall: step back on upright screens so the road ahead fits.
const resize = () => { pipe.setSize(innerWidth, innerHeight, Math.min(devicePixelRatio, 1.5) * sharp); camera.aspect = innerWidth / innerHeight; tall = THREE.MathUtils.clamp(Math.pow(camera.aspect, -0.6), 1, 1.6); camera.updateProjectionMatrix(); };
addEventListener('resize', resize); resize();

const hud = document.getElementById('hud')!, stats = document.getElementById('stats')!;
hud.innerHTML = '<b>0</b> km/h · <span id="clock">16:00</span><br><span class="keys">WASD or arrows to drive · Space handbrake · R reset · T sandstorm · N time of day · L lights · <span id="snd"></span> · drag to turn the camera · scroll to zoom</span><span class="thumbs">Left thumb steers · drag the view to look around · pinch to zoom</span><br><span style="opacity:.65">Car: <a style="color:inherit;pointer-events:auto" target="_blank" rel="noopener" href="https://sketchfab.com/3d-models/nissan-patrol-y60-2443ad8459e144edb02b063510b1a6be">Nissan Patrol Y60</a> by シRuletăシ, <a style="color:inherit;pointer-events:auto" target="_blank" rel="noopener" href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, modified</span>';
let touch: Touch | null = null;
const snd = document.getElementById('snd')!, showSound = () => { snd.textContent = audio.muted ? 'M sound on' : 'M mute'; touch?.showSound(audio.muted); }; showSound();
touch = new Touch({ reset: () => car.reset(), storm: () => wind.storm(car.pos), time: () => day.skip(), mute }, audio.muted); const thumbs = touch;
const num = hud.querySelector('b')!, clock_ = document.getElementById('clock')!, input = { throttle: 0, steer: 0, brake: false }, target = new THREE.Vector3();
const on = (...c: string[]) => (c.some((k) => keys.has(k)) ? 1 : 0);
view.focus.copy(car.pos);
const map = new MiniMap();
// Until Start is pressed the camera drifts low around the car; then it rises to the driving view.
let started = false, intro = 1, drift = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 0.05, turned = -0.55; const cam = { yaw: 0, pitch: 0, dist: 0 };
let frames = 0, clock = 0, last = performance.now();
function step(dt: number) {
  shared.uTime.value += dt;
  input.throttle = on('KeyW', 'ArrowUp') - on('KeyS', 'ArrowDown') || thumbs.throttle; input.steer = on('KeyA', 'ArrowLeft') - on('KeyD', 'ArrowRight') || thumbs.steer; input.brake = !!on('Space') || thumbs.brake;
  if (!started) { input.throttle = input.steer = 0; input.brake = false; }
  day.update(dt, started); sky.relight(dt); camp.update(); wind.update(dt, car.pos); const shove = wind.inStorm * (0.35 + 0.35 * wind.gust); car.air.set(WIND.x * shove, 0, WIND.y * shove);
  devils.update(dt, car.pos, wind.gust, car.air); car.update(dt, input); car.group.updateMatrixWorld(); lights.update(dt, day.dark, wind.inStorm, input.brake || (input.throttle !== 0 && Math.sign(input.throttle) !== Math.sign(car.speed) && Math.abs(car.speed) > 1.2), car.group);
  weeds.update(dt, car.pos, car.vel, wind.gust); birds.update(dt, car.pos, car.speed, wind.gust); crabs.update(dt, car.pos, car.speed); dolphins.update(dt, car.pos, splash);
  tracks.update(car.pos, car.wheels); spray.update(dt, car.wheels, car.forward, input.throttle, car.speed, camera, car.group, pipe.rt.height);
  // Look a little ahead of the car, and ease towards it so bumps never shake the camera.
  target.copy(car.pos).addScaledVector(car.vel, 0.42); target.y = car.pos.y;
  view.focus.x = THREE.MathUtils.damp(view.focus.x, target.x, 3.2, dt); view.focus.z = THREE.MathUtils.damp(view.focus.z, target.z, 3.2, dt); view.focus.y = THREE.MathUtils.damp(view.focus.y, target.y, 2, dt);
  audio.update(dt, car, input.throttle, input.brake, wind.gust, wind.inStorm, birds, cam.yaw);
  map.update(dt, car.pos.x, car.pos.z, Math.atan2(car.forward.x, car.forward.z), cam.yaw);
  num.textContent = String(Math.round(Math.abs(car.speed) * 3.6)); if (clock_.textContent !== day.label) clock_.textContent = day.label, map.dim(day.dark);
  if (started) intro = intro < 0.001 ? 0 : THREE.MathUtils.damp(intro, 0, 2.2, dt); else turned += drift * dt;
  cam.yaw = view.yaw + intro * turned; cam.pitch = THREE.MathUtils.lerp(view.pitch, 0.42, intro); cam.dist = THREE.MathUtils.lerp(view.dist, 27, intro);
  const far = cam.dist * tall, c = Math.cos(cam.pitch) * far;
  camera.position.set(view.focus.x - Math.sin(cam.yaw) * c, view.focus.y + Math.sin(cam.pitch) * far, view.focus.z - Math.cos(cam.yaw) * c);
  camera.position.y = Math.max(camera.position.y, Math.max(0, groundAt(camera.position.x, camera.position.z)) + 1.1); // stay above sand and sea
  camera.lookAt(view.focus);
  sky.follow(view.focus, far * 1.05);
  renderer.info.reset(); pipe.render(scene, camera);
}
// Build every shader now, including the ones not on screen yet, so the first storm does not cause a hitch.
const t0 = performance.now(); renderer.setRenderTarget(pipe.rt); renderer.compile(scene, camera); step(0);
wind.mesh.visible = true; pipe.render(scene, camera); console.info(`first frame ${(performance.now() - t0).toFixed(0)} ms, total ${performance.now().toFixed(0)} ms (${mark.join(', ')})`);
let slow = 0, seen = 0; // on touch devices, trade a little sharpness for smoothness when frames run long
const adapt = (ms: number) => { if (!thumbs.active || ms > 250) return; seen++; slow += ms; if (seen < 60) return; if (slow / seen > 24 && sharp > 0.5) { sharp = Math.max(0.5, sharp * 0.84); resize(); } seen = slow = 0; };
renderer.setAnimationLoop(() => { const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000); adapt(now - last); last = now; step(dt); frames++; clock += dt; if (clock > 0.5) { stats.textContent = `${Math.round(frames / clock)} fps · ${renderer.info.render.calls} draws`; frames = clock = 0; } });
const cover = document.getElementById('load')!, go = document.getElementById('go') as HTMLButtonElement;
function begin(now = false) { if (started) return; started = true; if (now) intro = 0; document.body.classList.remove('intro'); cover.classList.add('gone'); go.blur(); setTimeout(() => cover.remove(), now ? 0 : 800); }
cover.classList.add('ready'); go.disabled = false; go.textContent = 'Start'; go.focus({ preventScroll: true }); go.addEventListener('click', () => { wake(); begin(); });
addEventListener('keydown', (e) => { if (/^(Enter|Space|Arrow.*|Key[WASD])$/.test(e.code)) begin(); });
Object.assign(window, { G: { view, renderer, scene, camera, shared, step, pipe, car, keys, wind, birds, day, lights, weeds, crabs, dolphins, devils, audio, thumbs, input, begin } });
