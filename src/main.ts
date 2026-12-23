import * as THREE from 'three';
import { makeNoise, makeRipples } from './world/noise';
import { shared } from './world/shared';
import { setSurfNoise } from './world/surf';
import { buildField, buildTerrain, WIND } from './world/terrain';
import { buildOcean } from './world/ocean';
import { buildScatter } from './world/scatter';
import { buildCamp } from './world/camp';
import { buildSky } from './world/sky';
import { Wind } from './world/wind';
import { Birds } from './world/birds';
import { Tumbleweeds } from './world/tumbleweeds';
import { Devils } from './fx/devils';
import { GameAudio } from './audio';
import { Pipeline } from './render';
import { Vehicle } from './car/vehicle';
import { Tracks } from './fx/tracks';
import { Spray } from './fx/spray';

const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.info.autoReset = false;
document.body.prepend(renderer.domElement);
const pipe = new Pipeline(renderer), scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(34, 1, 2, 2600);

const mark: string[] = []; let tm = performance.now(); const lap = (n: string) => { const t = performance.now(); mark.push(`${n} ${Math.round(t - tm)}`); tm = t; };
const noise = makeNoise(); setSurfNoise(noise.data);
const tracks = new Tracks(renderer), spray = new Spray();
shared.uNoise.value = noise.tex; shared.uRipple.value = makeRipples(); lap('textures');
buildField(); lap('heights');
const sky = buildSky(scene, renderer);
scene.add(buildTerrain(), buildOcean()); lap('meshes');
const scatter = buildScatter(); const camp = buildCamp(scatter.pebbles); scene.add(scatter.group, camp.group, spray.mesh);
const car = await Vehicle.create(scatter, camp.solids, 2, 53, 1.3); scene.add(car.group);
const wind = new Wind(scene), birds = new Birds(car.pos), weeds = new Tumbleweeds(), devils = new Devils(); scene.add(birds.mesh, weeds.mesh, devils.mesh); lap('props and physics');

const audio = new GameAudio(); lap('sound');

const view = { focus: new THREE.Vector3(8, 0, 34), yaw: 0.62, pitch: 0.86, dist: 42 };
let drag = false;
const dom = renderer.domElement;
dom.addEventListener('pointerdown', (e) => { drag = true; dom.setPointerCapture(e.pointerId); });
dom.addEventListener('pointerup', () => { drag = false; });
dom.addEventListener('pointermove', (e) => { if (!drag) return; view.yaw -= e.movementX * 0.005; view.pitch = THREE.MathUtils.clamp(view.pitch + e.movementY * 0.004, 0.2, 1.45); });
dom.addEventListener('wheel', (e) => { e.preventDefault(); view.dist = THREE.MathUtils.clamp(view.dist * Math.exp(e.deltaY * 0.001), 14, 110); }, { passive: false });
const keys = new Set<string>();
addEventListener('keydown', (e) => { keys.add(e.code); if (/^(Arrow|Space)/.test(e.code)) e.preventDefault(); if (e.code === 'KeyT') wind.storm(car.pos); if (e.code === 'KeyR') car.reset(e.shiftKey); if (e.code === 'KeyP') stats.style.display = stats.style.display === 'block' ? 'none' : 'block'; }); addEventListener('keyup', (e) => keys.delete(e.code)); addEventListener('blur', () => keys.clear());

// Browsers only allow sound after the player does something, so it starts on the first key or click.
const quiet = () => { try { return localStorage.getItem('desert-drive-muted') === '1'; } catch { return false; } }; audio.muted = quiet();
const wake = () => { if (!audio.ctx) audio.start(new AudioContext({ latencyHint: 'interactive' })); if (!document.hidden) void (audio.ctx as AudioContext).resume(); };
addEventListener('keydown', wake); addEventListener('pointerdown', wake);
addEventListener('visibilitychange', () => { const c = audio.ctx as AudioContext | null; if (c) void (document.hidden ? c.suspend() : c.resume()); });
addEventListener('keydown', (e) => { if (e.code !== 'KeyM' || e.repeat) return; audio.setMuted(!audio.muted); showSound(); try { localStorage.setItem('desert-drive-muted', audio.muted ? '1' : '0'); } catch { /* private browsing */ } });

const resize = () => { pipe.setSize(innerWidth, innerHeight, Math.min(devicePixelRatio, 1.5)); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); };
addEventListener('resize', resize); resize();

const hud = document.getElementById('hud')!, stats = document.getElementById('stats')!;
hud.innerHTML = '<b>0</b> km/h<br>WASD or arrows to drive · Space handbrake · R reset · T sandstorm · <span id="snd"></span> · drag to turn the camera · scroll to zoom<br><span style="opacity:.65">Car: <a style="color:inherit;pointer-events:auto" target="_blank" rel="noopener" href="https://sketchfab.com/3d-models/nissan-patrol-y60-2443ad8459e144edb02b063510b1a6be">Nissan Patrol Y60</a> by シRuletăシ, <a style="color:inherit;pointer-events:auto" target="_blank" rel="noopener" href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, repainted</span>';
const snd = document.getElementById('snd')!, showSound = () => { snd.textContent = audio.muted ? 'M sound on' : 'M mute'; }; showSound();
const num = hud.querySelector('b')!, input = { throttle: 0, steer: 0, brake: false }, target = new THREE.Vector3();
const on = (...c: string[]) => (c.some((k) => keys.has(k)) ? 1 : 0);
view.focus.copy(car.pos);
let frames = 0, clock = 0, last = performance.now();
function step(dt: number) {
  shared.uTime.value += dt;
  input.throttle = on('KeyW', 'ArrowUp') - on('KeyS', 'ArrowDown'); input.steer = on('KeyA', 'ArrowLeft') - on('KeyD', 'ArrowRight'); input.brake = !!on('Space');
  camp.update(); wind.update(dt, car.pos); const shove = wind.inStorm * (0.35 + 0.35 * wind.gust); car.air.set(WIND.x * shove, 0, WIND.y * shove);
  devils.update(dt, car.pos, wind.gust, car.air); car.update(dt, input);
  weeds.update(dt, car.pos, car.vel, wind.gust); birds.update(dt, car.pos, car.speed, wind.gust);
  tracks.update(car.pos, car.wheels); spray.update(dt, car.wheels, car.forward, input.throttle, car.speed, wind.gust);
  // Look a little ahead of the car, and ease towards it so bumps never shake the camera.
  target.copy(car.pos).addScaledVector(car.vel, 0.42); target.y = car.pos.y;
  view.focus.x = THREE.MathUtils.damp(view.focus.x, target.x, 3.2, dt); view.focus.z = THREE.MathUtils.damp(view.focus.z, target.z, 3.2, dt); view.focus.y = THREE.MathUtils.damp(view.focus.y, target.y, 2, dt);
  audio.update(dt, car, input.throttle, input.brake, wind.gust, wind.inStorm, birds, view.yaw);
  num.textContent = String(Math.round(Math.abs(car.speed) * 3.6));
  const c = Math.cos(view.pitch) * view.dist;
  camera.position.set(view.focus.x - Math.sin(view.yaw) * c, view.focus.y + Math.sin(view.pitch) * view.dist, view.focus.z - Math.cos(view.yaw) * c);
  camera.lookAt(view.focus);
  sky.follow(view.focus, view.dist * 1.05);
  renderer.info.reset(); pipe.render(scene, camera);
}
// Build every shader now, including the ones not on screen yet, so the first storm does not cause a hitch.
const t0 = performance.now(); renderer.setRenderTarget(pipe.rt); renderer.compile(scene, camera); step(0);
wind.mesh.visible = true; pipe.render(scene, camera); console.info(`first frame ${(performance.now() - t0).toFixed(0)} ms, total ${performance.now().toFixed(0)} ms (${mark.join(', ')})`);
renderer.setAnimationLoop(() => { const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000); last = now; step(dt); frames++; clock += dt; if (clock > 0.5) { stats.textContent = `${Math.round(frames / clock)} fps · ${renderer.info.render.calls} draws`; frames = clock = 0; } });
document.getElementById('load')!.style.opacity = '0';
Object.assign(window, { G: { view, renderer, scene, camera, shared, step, pipe, car, keys, wind, birds, weeds, devils, audio } });
