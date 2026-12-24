import * as THREE from 'three';
import { Mist } from '../fx/mist';
import { Rain } from '../fx/rain';
import { floorMaterial } from './forestfloor';
import { BRIDGE, EMBERS, HOME, NOOK, OAK } from './forestland';
import { buildRiver } from './river';
import { rockGeometry } from './scatter';
import { shared } from './shared';
import { buildGround } from './terrain';
import { buildTreehouse } from './treehouse';
import { carAt, clearing, Trees } from './trees';
import { buildUnder } from './under';
import { Butterflies, Fireflies, Owl, Songbirds } from './woodlife';
import { Deer } from './wild';
import { path, shore, trail, woods } from './forestland';
import type { World } from './world';

let trees: Trees, house: ReturnType<typeof buildTreehouse>, under: ReturnType<typeof buildUnder>, rain: Rain | null = null, mist: Mist | null = null;
const ss = THREE.MathUtils.smoothstep;
/** A quiet, misty wood with a muddy track, a river and a waterfall. */
export const forest: World = {
  words: ['Letting the river run', 'Growing the forest', 'Waking the birds'],
  home: { x: HOME.x, z: HOME.z, yaw: Math.atan2(BRIDGE.x - HOME.x, BRIDGE.z - HOME.z) - 0.035 /* straight ahead leads over the bridge */ }, yaw: 3.45,
  low: { pitch: 0.12, dist: 15.5, aim: 2.0 },
  // Up the river, past the treehouse to the waterfall.
  scenic: () => 3.42,
  stop: {
    fire: EMBERS, park: NOOK, tip: 'Park by the fire under the treehouse for the best view.', place: { x: OAK.x, z: OAK.z, name: 'treehouse' }, face: Math.PI,
    shots: [{ from: [52.5, 2.1, -347.5], to: [48.5, 2.8, -346.5], look: [43.5, 3.6, -372], fov: 40 }, { from: [51.5, 5.6, -334], to: [49.5, 6.2, -333], look: [42, 4.2, -372], fov: 60 }],
  },
  async plant(scene, work) {
    const shapes = await work.rocks, stones = shapes.pebbles.map(rockGeometry); trees = new Trees(); under = buildUnder(shapes); house = buildTreehouse(stones); scene.add(trees.group, under.group, house.group);
    return { scatter: { group: trees.group, density: (k, shadows) => { trees.density(k, shadows); under.density(k); rain?.quality(k); mist?.quality(k); }, rocks: under.rocks, corners: shapes.rocks.map((r) => r.corners), pebbles: stones, palms: trees.trunks }, solids: [...house.solids, ...under.solids] };
  },
  async land(scene, work) { scene.add(buildGround(await work.chunks, floorMaterial(), (c) => c.pos[0] > -90 && c.pos[0] < 90 && c.z < -380), buildRiver()); },
  live(scene, car) {
    const drops = new Rain(), haze = new Mist(), flies = new Fireflies(house.lights), wings = new Butterflies(), song = new Songbirds(), owl = new Owl(house.perch); rain = drops; mist = haze; let muddy = 0.12;
    const deer = new Deer(trees.trunks, { home: { x: 78, z: -335 }, water: shore, good: (x, z) => shore(x, z) > 6 && Math.abs(trail(x, z)) > 11 && path(x, z) > 9 && Math.hypot(x, z + 150) < 205 && woods(x, z) < 0.85, coat: [0.235, 0.138, 0.076] });
    scene.add(drops.mesh, haze.group, flies.mesh, wings.mesh, song.mesh, owl.mesh, deer.mesh); carAt.value.copy(car.pos);
    return {
      birds: null, parts: { trees, under, house, rain: drops, mist: haze, deer, wings, song, owl, flies },
      before(dt, { car, started, resting }) { house.update(dt, started && !resting ? 1 - ss(Math.hypot(car.pos.x - NOOK.x, car.pos.z - NOOK.z), 22, 34) : 0); },
      after(dt, { car, wind, day, started }) {
        clearing.value = started ? 1 : 0;
        carAt.value.copy(car.pos); trees.update(car.pos.x, car.pos.z); under.update(car.pos.x, car.pos.z); drops.update(dt, wind, started); const m = haze.update(day.hour, drops.now, wind.inStorm);
        const fog = scene.fog as THREE.FogExp2; fog.density += 0.0042 * m + 0.0022 * drops.now; shared.uFogDen.value = fog.density;
        // Mud builds up while driving through it; the river, puddles and rain wash it off.
        const speed = Math.abs(car.speed); let got = 0, wash = 0; for (const w of car.wheels) if (w.contact) { got += w.mud / 4; wash = Math.max(wash, w.water); } muddy = THREE.MathUtils.clamp(muddy + dt * (got * Math.min(1, speed / 9) * 0.045 + 0.0010 * Math.min(1, speed / 9) - (wash > 0.18 ? 0.16 * Math.min(1, wash * 2) * (0.35 + Math.min(1, speed / 6)) : 0) - 0.006 * drops.now), 0.04, 1); shared.uMud.value = muddy;
        flies.update(); wings.update(dt, car.pos, day.dark, drops.now); song.update(dt, car.pos, car.speed, day.dark, drops.now); owl.update(dt, car.pos, day.dark); deer.update(dt, car.pos, car.speed);
      },
    };
  },
};

